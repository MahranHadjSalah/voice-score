"""
marketplace.py — Public client-facing marketplace portal.

Public endpoints (no auth):
  GET  /api/public/teleoperateurs              — list available téléopérateurs
  GET  /api/public/teleoperateurs/{id}         — single téléopérateur profile

Client auth:
  POST /api/public/auth/register               — create client account
  POST /api/public/auth/login                  — get client JWT

Client AI-agent chat (requires client JWT or anonymous session_key):
  POST /api/public/agent/chat                  — chat with AI agent (optional knowledge paste)
  GET  /api/public/agent/sessions/{key}        — fetch one session's messages

Client DM (requires client JWT):
  POST /api/public/messages/{teleop_id}        — send message to a téléopérateur
  GET  /api/public/messages/{teleop_id}        — conversation thread with one téléopérateur
  GET  /api/public/messages                    — all DM threads for this client

Staff — availability management (requires staff JWT):
  PUT  /api/staff/marketplace/availability/{user_id}  — set listing (available, rate, bio…)
  GET  /api/staff/marketplace/listings                — all listings (staff view)
  POST /api/staff/marketplace/rate-session            — trigger AI-coach rating of a session
"""
from __future__ import annotations

import asyncio
import uuid
from datetime import datetime, timezone
import aiofiles
from pathlib import Path
from typing import Optional

from app.services.live_coaching import transcribe_agent_audio, synthesize_agent_tts
from app.services.media import UPLOAD_DIR, ALLOWED_AUDIO_EXTENSIONS, MAX_AUDIO_BYTES

import bcrypt
from fastapi import APIRouter, Depends, HTTPException, Header, Query, File, UploadFile, Form, Response
from pydantic import BaseModel, EmailStr
from sqlalchemy import asc, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import create_access_token, get_current_staff, verify_password
from database import (
    Admin,
    AgentPromptSetting,
    AgentInteractionRating,
    ClientAgentSession,
    ClientDirectMessage,
    ClientProfile,
    KnowledgeChunk,
    KnowledgeTicket,
    TeleopServiceListing,
    UsageHistory,
    User,
    VoiceAnalysis,
    get_db,
)
from app.services.agent_service import get_agent_reply
from app.services.openai_usage import chat_completion_options, usage_from_chat_response
from app.services.rag import retrieve_top_k_for_agent

public_router = APIRouter(prefix="/api/public", tags=["marketplace-public"])
staff_marketplace_router = APIRouter(prefix="/api/staff/marketplace", tags=["marketplace-staff"])
PUBLIC_USER_AGENT_PROMPT_KEY = "public_user_agent"

# ─── Client auth helpers ───────────────────────────────────────────────────────

def _hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode(), bcrypt.gensalt()).decode()


async def _get_current_client(token: str, db: AsyncSession) -> ClientProfile:
    """Validate a client JWT and return the ClientProfile (used optionally)."""
    from jose import JWTError, jwt
    from config import get_settings
    settings = get_settings()
    exc = HTTPException(401, "Invalid client credentials")
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        email: str = payload.get("sub")
        role: str  = payload.get("role")
        if not email or role != "client":
            raise exc
    except JWTError:
        raise exc
    client = await db.scalar(select(ClientProfile).where(ClientProfile.email == email))
    if not client:
        raise exc
    return client


# Optional client auth — returns ClientProfile if Authorization header is present, else None
async def maybe_client(
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
) -> Optional[ClientProfile]:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    try:
        return await _get_current_client(authorization[7:], db)
    except HTTPException:
        return None


async def _get_public_user_agent_prompt(db: AsyncSession) -> str:
    setting = await db.scalar(
        select(AgentPromptSetting).where(AgentPromptSetting.key == PUBLIC_USER_AGENT_PROMPT_KEY)
    )
    return (setting.prompt if setting else "").strip()


_BROWSE_REQUIRES_CLIENT = (
    "Sign in with a business (client) account to browse operator profiles and availability. "
    "The public AI agent does not require an account."
)


# ─── Schemas ──────────────────────────────────────────────────────────────────

class ClientRegisterRequest(BaseModel):
    name:    str
    email:   EmailStr
    password: str
    company: Optional[str] = None
    phone:   Optional[str] = None

class ClientLoginRequest(BaseModel):
    email:    EmailStr
    password: str

class PublicAgentChatRequest(BaseModel):
    message:        str
    history:        list[dict] = []
    session_key:    Optional[str] = None   # resume existing session; auto-created if absent
    extra_knowledge: Optional[str] = None  # client-supplied plain-text context

class DMRequest(BaseModel):
    content: str

class AvailabilityRequest(BaseModel):
    is_available:    bool
    hourly_rate:     Optional[float] = None
    currency:        Optional[str]   = None
    bio:             Optional[str]   = None
    specializations: Optional[list]  = None
    languages:       Optional[list]  = None

class RateSessionRequest(BaseModel):
    session_key:  str
    session_type: str = "client"   # "client" | "teleop"
    user_id:      Optional[str] = None
    client_id:    Optional[str] = None

class AgentTicketCreate(BaseModel):
    title:            Optional[str] = None
    problem:          str
    details:          Optional[str] = None
    history:          list[dict] = []
    last_agent_reply: Optional[str] = None
    last_sources:     list[dict] = []


# ─── Serialisers ──────────────────────────────────────────────────────────────

def _analysis_public(analysis: Optional[VoiceAnalysis]) -> dict:
    if not analysis:
        return {
            "overall_score": None,
            "clarity_score": None,
            "pace_score": None,
            "emotion_score": None,
            "neutrality_score": None,
            "call_center_score": None,
            "analyzed_at": None,
        }
    return {
        "overall_score": analysis.overall_score,
        "clarity_score": analysis.clarity_score,
        "pace_score": analysis.pace_score,
        "emotion_score": analysis.emotion_score,
        "neutrality_score": analysis.neutrality_score,
        "call_center_score": analysis.call_center_score,
        "analyzed_at": analysis.analyzed_at.isoformat() if analysis.analyzed_at else None,
    }


def _score_public(
    *,
    total_analyses: int = 0,
    overall_score: Optional[float] = None,
    clarity_score: Optional[float] = None,
    pace_score: Optional[float] = None,
    emotion_score: Optional[float] = None,
    neutrality_score: Optional[float] = None,
    call_center_score: Optional[float] = None,
    analyzed_at=None,
) -> dict:
    def rounded(value):
        return round(float(value), 1) if value is not None else None

    return {
        "total_analyses": int(total_analyses or 0),
        "overall_score": rounded(overall_score),
        "clarity_score": rounded(clarity_score),
        "pace_score": rounded(pace_score),
        "emotion_score": rounded(emotion_score),
        "neutrality_score": rounded(neutrality_score),
        "call_center_score": rounded(call_center_score),
        "analyzed_at": analyzed_at.isoformat() if analyzed_at else None,
    }


def _listing_public(
    u: User,
    listing: Optional[TeleopServiceListing],
    latest_analysis: Optional[VoiceAnalysis] = None,
    voice_scores: Optional[dict] = None,
) -> dict:
    return {
        "id":              str(u.id),
        "first_name":      u.first_name,
        "last_name":       u.last_name,
        "job_title":       u.job_title or "",
        "image_url":       u.image_url,
        "is_available":    listing.is_available    if listing else False,
        "hourly_rate":     listing.hourly_rate      if listing else None,
        "currency":        listing.currency         if listing else "MAD",
        "bio":             listing.bio              if listing else "",
        "specializations": listing.specializations  if listing else [],
        "languages":       listing.languages        if listing else [],
        "rating":          listing.rating           if listing else None,
        "total_sessions":  listing.total_sessions   if listing else 0,
        "voice_scores":    voice_scores or _analysis_public(latest_analysis),
    }


def _listing_staff(u: User, listing: Optional[TeleopServiceListing]) -> dict:
    d = _listing_public(u, listing)
    d["listing_id"] = str(listing.id) if listing else None
    return d


def _client_dict(c: ClientProfile) -> dict:
    return {
        "id":      str(c.id),
        "name":    c.name,
        "email":   c.email,
        "company": c.company,
        "phone":   c.phone,
    }


def _session_msg_dict(m: ClientAgentSession) -> dict:
    return {
        "id":              str(m.id),
        "role":            m.role,
        "content":         m.content,
        "sources":         m.sources or [],
        "coaching_rating": m.coaching_rating,
        "created_at":      m.created_at.isoformat() if m.created_at else None,
    }

def _to_llm_role(role: str) -> str:
    return "user" if role in ("client", "user") else "assistant"

def _ticket_dict(t: KnowledgeTicket, client: Optional[ClientProfile] = None) -> dict:
    return {
        "id":                   str(t.id),
        "title":                t.title,
        "problem":              t.problem,
        "details":              t.details,
        "status":               t.status,
        "priority":             t.priority,
        "created_at":           t.created_at.isoformat() if t.created_at else None,
        "requester": {
            "id":    str(client.id),
            "name":  client.name,
            "email": client.email,
        } if client else None,
    }


# ─── Public: browse téléopérateurs ───────────────────────────────────────────

@public_router.get("/teleoperateurs")
async def list_public_teleoperateurs(
    available_only: bool = Query(True),
    db: AsyncSession = Depends(get_db),
    client: Optional[ClientProfile] = Depends(maybe_client),
):
    if client is None:
        raise HTTPException(403, detail=_BROWSE_REQUIRES_CLIENT)
    stmt = (
        select(User, TeleopServiceListing)
        .outerjoin(TeleopServiceListing, TeleopServiceListing.user_id == User.id)
        .where(User.role == "teleoperateur")
    )
    if available_only:
        stmt = stmt.where(TeleopServiceListing.is_available == True)
    stmt = stmt.order_by(desc(TeleopServiceListing.rating))

    result = await db.execute(stmt)
    listings = []
    for u, listing in result.all():
        score_row = (
            await db.execute(
                select(
                    func.count(VoiceAnalysis.id),
                    func.avg(VoiceAnalysis.overall_score),
                    func.avg(VoiceAnalysis.clarity_score),
                    func.avg(VoiceAnalysis.pace_score),
                    func.avg(VoiceAnalysis.emotion_score),
                    func.avg(VoiceAnalysis.neutrality_score),
                    func.avg(VoiceAnalysis.call_center_score),
                    func.max(VoiceAnalysis.analyzed_at),
                ).where(VoiceAnalysis.user_id == u.id)
            )
        ).one()
        voice_scores = _score_public(
            total_analyses=score_row[0],
            overall_score=score_row[1],
            clarity_score=score_row[2],
            pace_score=score_row[3],
            emotion_score=score_row[4],
            neutrality_score=score_row[5],
            call_center_score=score_row[6],
            analyzed_at=score_row[7],
        )
        listings.append(_listing_public(u, listing, voice_scores=voice_scores))
    return listings


@public_router.get("/teleoperateurs/{user_id}")
async def get_public_teleoperateur(
    user_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    client: Optional[ClientProfile] = Depends(maybe_client),
):
    if client is None:
        raise HTTPException(403, detail=_BROWSE_REQUIRES_CLIENT)
    result = await db.execute(
        select(User, TeleopServiceListing)
        .outerjoin(TeleopServiceListing, TeleopServiceListing.user_id == User.id)
        .where(User.id == user_id, User.role == "teleoperateur")
    )
    row = result.one_or_none()
    if not row:
        raise HTTPException(404, "Téléopérateur not found")
    u, listing = row
    score_row = (
        await db.execute(
            select(
                func.count(VoiceAnalysis.id),
                func.avg(VoiceAnalysis.overall_score),
                func.avg(VoiceAnalysis.clarity_score),
                func.avg(VoiceAnalysis.pace_score),
                func.avg(VoiceAnalysis.emotion_score),
                func.avg(VoiceAnalysis.neutrality_score),
                func.avg(VoiceAnalysis.call_center_score),
                func.max(VoiceAnalysis.analyzed_at),
            ).where(VoiceAnalysis.user_id == u.id)
        )
    ).one()
    voice_scores = _score_public(
        total_analyses=score_row[0],
        overall_score=score_row[1],
        clarity_score=score_row[2],
        pace_score=score_row[3],
        emotion_score=score_row[4],
        neutrality_score=score_row[5],
        call_center_score=score_row[6],
        analyzed_at=score_row[7],
    )
    return _listing_public(u, listing, voice_scores=voice_scores)


# ─── Public: client auth ──────────────────────────────────────────────────────

@public_router.post("/auth/register")
async def client_register(data: ClientRegisterRequest, db: AsyncSession = Depends(get_db)):
    existing = await db.scalar(select(ClientProfile).where(ClientProfile.email == data.email))
    if existing:
        raise HTTPException(409, "Email already registered")

    client = ClientProfile(
        name=data.name,
        email=data.email,
        password_hash=_hash_password(data.password),
        company=data.company,
        phone=data.phone,
    )
    db.add(client)
    await db.commit()
    await db.refresh(client)

    token = create_access_token({"sub": client.email, "role": "client"})
    return {"access_token": token, "token_type": "bearer", "client": _client_dict(client)}


@public_router.post("/auth/login")
async def client_login(data: ClientLoginRequest, db: AsyncSession = Depends(get_db)):
    client = await db.scalar(select(ClientProfile).where(ClientProfile.email == data.email))
    if not client or not verify_password(data.password, client.password_hash):
        raise HTTPException(401, "Invalid credentials")
    token = create_access_token({"sub": client.email, "role": "client"})
    return {"access_token": token, "token_type": "bearer", "client": _client_dict(client)}


# ─── Public: AI agent chat ────────────────────────────────────────────────────

@public_router.post("/agent/chat")
async def public_agent_chat(
    body: PublicAgentChatRequest,
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    # Resolve client (optional JWT)
    client: Optional[ClientProfile] = None
    if authorization and authorization.startswith("Bearer "):
        try:
            client = await _get_current_client(authorization[7:], db)
        except HTTPException:
            pass

    # Session key (auto-create for new sessions)
    session_key = body.session_key or str(uuid.uuid4())

    # Build history from DB if resuming
    history = list(body.history)
    if body.session_key and not body.history:
        prev = await db.execute(
            select(ClientAgentSession)
            .where(ClientAgentSession.session_key == session_key)
            .order_by(asc(ClientAgentSession.created_at))
        )
        history = [{"role": m.role, "content": m.content} for m in prev.scalars().all()]

    public_prompt = await _get_public_user_agent_prompt(db)

    all_chunks_result = await db.execute(select(KnowledgeChunk))
    all_chunks = all_chunks_result.scalars().all()
    context_chunks = retrieve_top_k_for_agent(body.message, all_chunks)

    # Inject client-supplied knowledge as an extra chunk (no DB write)
    if body.extra_knowledge and body.extra_knowledge.strip():
        class _FakeChunk:
            problem   = "Additional context provided by the client"
            solution  = body.extra_knowledge.strip()
            embedding = None
            chunk_kind = "general"
        context_chunks = [_FakeChunk()] + context_chunks[:3]  # type: ignore

    sources = [
        {"problem": c.problem, "solution": c.solution[:120]}
        for c in context_chunks
        if hasattr(c, "problem")
    ]

    # Get AI reply
    history_with_user = history + [{"role": "client", "content": body.message}]
    llm_history = [
        {"role": _to_llm_role(m.get("role", "")), "content": m["content"]}
        for m in history_with_user
    ]
    reply_text, should_esc, openai_usage = await asyncio.to_thread(
        get_agent_reply,
        body.message,
        llm_history,
        context_chunks,
        public_prompt,
    )

    # Persist both turns
    client_msg = ClientAgentSession(
        client_id=client.id if client else None,
        session_key=session_key,
        role="client",
        content=body.message,
    )
    assistant_msg = ClientAgentSession(
        client_id=client.id if client else None,
        session_key=session_key,
        role="assistant",
        content=reply_text,
        sources=sources,
    )
    db.add(client_msg)
    db.add(assistant_msg)
    await db.commit()
    await db.refresh(assistant_msg)

    # Trigger async AI-coach rating for this assistant turn
    asyncio.create_task(_rate_assistant_turn(assistant_msg.id, reply_text, history_with_user, db))

    return {
        "reply":           reply_text,
        "session_key":     session_key,
        "message_id":      str(assistant_msg.id),
        "sources":         sources,
        "should_escalate": should_esc,
        "openai_usage":    openai_usage,
    }


@public_router.get("/agent/sessions/{session_key}")
async def get_session_messages(
    session_key: str,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(ClientAgentSession)
        .where(ClientAgentSession.session_key == session_key)
        .order_by(asc(ClientAgentSession.created_at))
    )
    messages = result.scalars().all()
    if not messages:
        raise HTTPException(404, "Session not found")
    return [_session_msg_dict(m) for m in messages]


@public_router.post("/agent/tickets")
async def create_public_agent_ticket(
    body: AgentTicketCreate,
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    # Optional client auth
    client: Optional[ClientProfile] = None
    if authorization and authorization.startswith("Bearer "):
        try:
            client = await _get_current_client(authorization[7:], db)
        except HTTPException:
            pass

    problem = body.problem.strip()
    if not problem:
        raise HTTPException(400, "Problem description is required")

    title = body.title.strip() if body.title else problem[:120]
    
    ticket = KnowledgeTicket(
        client_id=client.id if client else None,
        title=title,
        problem=problem,
        details=body.details.strip() if body.details else None,
        conversation_excerpt=body.history,
        last_agent_reply=body.last_agent_reply,
        last_sources=body.last_sources,
        status="open",
        priority="medium",
    )
    db.add(ticket)
    
    if client:
        db.add(UsageHistory(
            user_id=None,
            action="marketplace_ticket_created",
            details={"client_id": str(client.id), "title": title}
        ))
    
    await db.commit()
    await db.refresh(ticket)
    return _ticket_dict(ticket, client)



@public_router.post("/agent/voice-chat")
async def public_agent_voice_chat(
    session_key: Optional[str] = Form(None),
    extra_knowledge: Optional[str] = Form(None),
    file: UploadFile = File(...),
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    from pathlib import Path
    print(f"--- Processing Voice Chat turn (Path: {Path}) ---")
    # 1. Validate file
    ext = Path(file.filename or "recording.webm").suffix.lower() or ".webm"
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(400, f"Unsupported format '{ext}'. Allowed: {ALLOWED_AUDIO_EXTENSIONS}")

    content = await file.read()
    if len(content) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "File too large")

    # 2. Save temporarily
    temp_dir = UPLOAD_DIR / "agent-voice"
    temp_dir.mkdir(parents=True, exist_ok=True)
    temp_path = temp_dir / f"{uuid.uuid4()}{ext}"

    async with aiofiles.open(temp_path, "wb") as f:
        await f.write(content)

    try:
        # 3. STT
        stt_result = await asyncio.to_thread(transcribe_agent_audio, str(temp_path))
        user_text = stt_result.get("transcription") or ""
        if not user_text.strip():
            return {"reply": "I couldn't hear anything. Could you please repeat?", "session_key": session_key or str(uuid.uuid4()), "transcription": ""}

        # 4. Existing agent logic (DRY: call the same logic as /agent/chat)
        # For simplicity, we'll repeat the core logic here or we could have refactored
        client: Optional[ClientProfile] = None
        if authorization and authorization.startswith("Bearer "):
            try: client = await _get_current_client(authorization[7:], db)
            except: pass

        actual_session_key = session_key or str(uuid.uuid4())
        
        # Build history
        prev = await db.execute(
            select(ClientAgentSession)
            .where(ClientAgentSession.session_key == actual_session_key)
            .order_by(asc(ClientAgentSession.created_at))
        )
        history = [{"role": m.role, "content": m.content} for m in prev.scalars().all()]

        public_prompt = await _get_public_user_agent_prompt(db)

        all_chunks_result = await db.execute(select(KnowledgeChunk))
        all_chunks = all_chunks_result.scalars().all()
        context_chunks = retrieve_top_k_for_agent(user_text, all_chunks)

        if extra_knowledge and extra_knowledge.strip():
            class _FakeChunk:
                problem = "Context"
                solution = extra_knowledge.strip()
                embedding = None
                chunk_kind = "general"
            context_chunks = [_FakeChunk()] + context_chunks[:3]

        sources = [{"problem": c.problem, "solution": c.solution[:120]} for c in context_chunks if hasattr(c, "problem")]

        # LLM
        llm_history = [{"role": _to_llm_role(m.get("role", "")), "content": m["content"]} for m in history]
        llm_history.append({"role": "user", "content": user_text})
        reply_text, should_esc, openai_usage = await asyncio.to_thread(
            get_agent_reply,
            user_text,
            llm_history,
            context_chunks,
            public_prompt,
        )

        # Persist
        db.add(ClientAgentSession(client_id=client.id if client else None, session_key=actual_session_key, role="client", content=user_text))
        assistant_msg = ClientAgentSession(client_id=client.id if client else None, session_key=actual_session_key, role="assistant", content=reply_text, sources=sources)
        db.add(assistant_msg)
        await db.commit()
        await db.refresh(assistant_msg)

        asyncio.create_task(_rate_assistant_turn(assistant_msg.id, reply_text, history + [{"role": "client", "content": user_text}], db))

        return {
            "reply": reply_text,
            "session_key": actual_session_key,
            "message_id": str(assistant_msg.id),
            "sources": sources,
            "transcription": user_text,
            "should_escalate": should_esc,
            "openai_usage": openai_usage,
        }
    finally:
        if temp_path.exists(): temp_path.unlink()

class TTSBody(BaseModel):
    text: str

@public_router.post("/agent/tts")
async def public_agent_tts(body: TTSBody):
    if not body.text.strip(): raise HTTPException(400, "Empty text")
    try:
        wav_bytes = await asyncio.to_thread(synthesize_agent_tts, body.text)
        return Response(content=wav_bytes, media_type="audio/wav")
    except Exception as e:
        raise HTTPException(500, str(e))


# ─── Public: Direct messages ──────────────────────────────────────────────────

@public_router.post("/messages/{teleop_id}")
async def send_dm(
    teleop_id:     uuid.UUID,
    body:          DMRequest,
    authorization: Optional[str] = Header(None),
    db:            AsyncSession  = Depends(get_db),
):
    # Client must be authenticated to DM
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Client authentication required to send messages")
    client = await _get_current_client(authorization[7:], db)

    teleop = await db.scalar(
        select(User).where(User.id == teleop_id, User.role == "teleoperateur")
    )
    if not teleop:
        raise HTTPException(404, "Téléopérateur not found")

    msg = ClientDirectMessage(
        client_id=client.id,
        teleop_id=teleop_id,
        role="client",
        content=body.content,
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)
    return {"id": str(msg.id), "content": msg.content, "created_at": msg.created_at.isoformat()}


@public_router.get("/messages/{teleop_id}")
async def get_dm_thread(
    teleop_id:     uuid.UUID,
    authorization: Optional[str] = Header(None),
    db:            AsyncSession  = Depends(get_db),
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Authentication required")
    client = await _get_current_client(authorization[7:], db)

    result = await db.execute(
        select(ClientDirectMessage)
        .where(
            ClientDirectMessage.client_id == client.id,
            ClientDirectMessage.teleop_id == teleop_id,
        )
        .order_by(asc(ClientDirectMessage.created_at))
    )
    return [
        {"id": str(m.id), "role": m.role, "content": m.content,
         "created_at": m.created_at.isoformat()}
        for m in result.scalars().all()
    ]


@public_router.get("/messages")
async def list_dm_threads(
    authorization: Optional[str] = Header(None),
    db:            AsyncSession  = Depends(get_db),
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Authentication required")
    client = await _get_current_client(authorization[7:], db)

    result = await db.execute(
        select(ClientDirectMessage)
        .where(ClientDirectMessage.client_id == client.id)
        .order_by(desc(ClientDirectMessage.created_at))
    )
    messages = result.scalars().all()

    # Group by teleop_id
    threads: dict[str, dict] = {}
    for m in messages:
        tid = str(m.teleop_id)
        if tid not in threads:
            threads[tid] = {
                "teleop_id": tid,
                "messages": [],
                "last_message": m.content[:80],
                "last_at": m.created_at.isoformat() if m.created_at else None,
            }
        threads[tid]["messages"].append(
            {"id": str(m.id), "role": m.role, "content": m.content,
             "created_at": m.created_at.isoformat() if m.created_at else None}
        )
    return list(threads.values())


# ─── Staff: availability management ──────────────────────────────────────────

@staff_marketplace_router.put("/availability/{user_id}")
async def set_availability(
    user_id: uuid.UUID,
    body:    AvailabilityRequest,
    db:      AsyncSession = Depends(get_db),
    staff:   Admin        = Depends(get_current_staff),
):
    # Must be a téléopérateur
    user = await db.scalar(
        select(User).where(User.id == user_id, User.role == "teleoperateur")
    )
    if not user:
        raise HTTPException(404, "Téléopérateur not found")

    listing = await db.scalar(
        select(TeleopServiceListing).where(TeleopServiceListing.user_id == user_id)
    )
    if not listing:
        listing = TeleopServiceListing(user_id=user_id, set_by_admin_id=staff.id)
        db.add(listing)

    listing.is_available    = body.is_available
    listing.set_by_admin_id = staff.id
    if body.hourly_rate     is not None: listing.hourly_rate     = body.hourly_rate
    if body.currency        is not None: listing.currency        = body.currency
    if body.bio             is not None: listing.bio             = body.bio
    if body.specializations is not None: listing.specializations = body.specializations
    if body.languages       is not None: listing.languages       = body.languages

    await db.commit()
    await db.refresh(listing)
    return _listing_staff(user, listing)


@staff_marketplace_router.get("/listings")
async def list_all_listings(
    db:    AsyncSession = Depends(get_db),
    staff: Admin        = Depends(get_current_staff),
):
    result = await db.execute(
        select(User, TeleopServiceListing)
        .outerjoin(TeleopServiceListing, TeleopServiceListing.user_id == User.id)
        .where(User.role == "teleoperateur")
        .order_by(User.last_name)
    )
    return [_listing_staff(u, listing) for u, listing in result.all()]


@staff_marketplace_router.delete("/availability/{user_id}")
async def delete_listing(
    user_id: uuid.UUID,
    db:      AsyncSession = Depends(get_db),
    staff:   Admin        = Depends(get_current_staff),
):
    listing = await db.scalar(
        select(TeleopServiceListing).where(TeleopServiceListing.user_id == user_id)
    )
    if not listing:
        raise HTTPException(404, "Listing not found")
    await db.delete(listing)
    await db.commit()
    return {"message": "Listing removed"}


@staff_marketplace_router.post("/rate-session")
async def trigger_rating(
    body:  RateSessionRequest,
    db:    AsyncSession = Depends(get_db),
    staff: Admin        = Depends(get_current_staff),
):
    """Manually trigger AI-coach rating of a session (async)."""
    existing = await db.scalar(
        select(AgentInteractionRating)
        .where(AgentInteractionRating.session_key == body.session_key)
    )
    if existing:
        return {"status": "already_rated", "rating": existing.evaluation}

    # Fetch session messages
    result = await db.execute(
        select(ClientAgentSession)
        .where(ClientAgentSession.session_key == body.session_key)
        .order_by(asc(ClientAgentSession.created_at))
    )
    messages = result.scalars().all()
    if not messages:
        raise HTTPException(404, "Session not found")

    transcript = [{"role": m.role, "content": m.content} for m in messages]
    evaluation = await asyncio.to_thread(_coach_evaluate, transcript)

    uid = uuid.UUID(body.user_id) if body.user_id else None
    cid = uuid.UUID(body.client_id) if body.client_id else None
    rating = AgentInteractionRating(
        session_key=body.session_key,
        session_type=body.session_type,
        user_id=uid,
        client_id=cid,
        overall_score=evaluation.get("scores", {}).get("overall"),
        clarity_score=evaluation.get("scores", {}).get("clarity"),
        empathy_score=evaluation.get("scores", {}).get("empathy"),
        resolution_score=evaluation.get("scores", {}).get("resolution"),
        professionalism=evaluation.get("scores", {}).get("professionalism"),
        evaluation=evaluation,
        transcript=transcript,
    )
    db.add(rating)
    await db.commit()
    await db.refresh(rating)
    return {"status": "rated", "rating": evaluation}


# ─── AI-coach rating (internal) ───────────────────────────────────────────────

_COACH_SYSTEM = """\
You are an expert AI call-center quality analyst.
Evaluate the following customer-support conversation and return a JSON object ONLY:
{
  "scores": {
    "overall": <0-100>,
    "clarity": <0-100>,
    "empathy": <0-100>,
    "resolution": <0-100>,
    "professionalism": <0-100>
  },
  "strengths": ["...", "..."],
  "improvements": ["...", "..."],
  "summary": "2-sentence coaching summary"
}
Score 0-100. Be strict. Return valid JSON only."""


def _coach_evaluate(transcript: list[dict]) -> dict:
    """Call LLM to evaluate a conversation. Returns dict with scores + commentary."""
    from config import get_settings
    settings = get_settings()

    conv_text = "\n".join(
        f"{m['role'].upper()}: {m['content']}" for m in transcript
    )
    messages = [
        {"role": "system", "content": _COACH_SYSTEM},
        {"role": "user", "content": f"Conversation to evaluate:\n\n{conv_text}"},
    ]

    try:
        from openai import OpenAI
        import json as _json

        api_key = (settings.OPENAI_API_KEY or "").strip()
        if api_key == "your-openai-api-key-here":
            api_key = ""
        if not settings.LLM_BASE_URL and not api_key:
            raise RuntimeError("OPENAI_API_KEY is required for OpenAI evaluation.")

        kwargs: dict = {"api_key": api_key or "local"}
        if settings.LLM_BASE_URL:
            kwargs["base_url"] = settings.LLM_BASE_URL

        client = OpenAI(**kwargs)
        resp = client.chat.completions.create(
            model=settings.LLM_MODEL,
            messages=messages,
            **chat_completion_options(settings.LLM_MODEL, 1000, temperature=0.2),
        )
        usage = usage_from_chat_response(resp, settings.LLM_MODEL)
        import re
        raw = resp.choices[0].message.content.strip()
        if not raw:
            return {
                "scores": {
                    "overall": None, "clarity": None,
                    "empathy": None, "resolution": None, "professionalism": None,
                },
                "strengths": [],
                "improvements": [],
                "summary": "Evaluation unavailable.",
                "openai_usage": usage,
            }
        # Find JSON block
        match = re.search(r'(\{.*\})', raw, re.DOTALL)
        if match:
            raw = match.group(1)
        result = _json.loads(raw)
        result["openai_usage"] = usage
        return result
    except Exception as exc:
        print(f"[Coach] Evaluation error: {exc}")
        return {
            "scores": {
                "overall": None, "clarity": None,
                "empathy": None, "resolution": None, "professionalism": None,
            },
            "strengths": [],
            "improvements": [],
            "summary": "Evaluation unavailable.",
        }


async def _rate_assistant_turn(
    msg_id: uuid.UUID,
    reply: str,
    history: list[dict],
    db: AsyncSession,
):
    """Background task: rate just the latest assistant turn."""
    try:
        import json as _json
        evaluation = await asyncio.to_thread(_coach_evaluate, history + [{"role": "assistant", "content": reply}])
        async with db.begin():
            msg = await db.scalar(select(ClientAgentSession).where(ClientAgentSession.id == msg_id))
            if msg:
                msg.coaching_rating = evaluation
                await db.commit()
    except Exception as exc:
        print(f"[Coach async] Error rating turn {msg_id}: {exc}")
