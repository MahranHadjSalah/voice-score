"""
rag.py — Router for the RAG knowledge base (admin) and AI agent chat (user).

Admin endpoints  (/api/admin/rag/…):
  GET    /documents                  — list all knowledge documents
  POST   /upload                     — upload an Excel file (problem/solution columns)
  POST   /manual                     — add entries manually
  DELETE /documents/{id}             — delete a document and all its chunks
  GET    /chunks                     — paginated list of all chunks
  DELETE /chunks/{id}                — delete a single chunk

User endpoints  (/api/user/agent/…):
  POST   /chat                       — send a message, get an AI reply
  GET    /history                    — fetch this user's chat history
"""

from __future__ import annotations

import asyncio
import json
import re
import uuid
from pathlib import Path
from typing import Optional

import aiofiles
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import get_current_admin, get_current_staff, get_current_user
from database import (
    Admin,
    AgentChatSession,
    AsyncSessionLocal,
    KnowledgeChunk,
    KnowledgeDocument,
    KnowledgeTicket,
    UsageHistory,
    User,
    UserFeedback,
    get_db,
)
from app.schemas import FeedbackCreate
from app.services.agent_service import get_agent_reply
from app.services.live_coaching import synthesize_agent_tts, transcribe_agent_audio
from app.services.media import ALLOWED_AUDIO_EXTENSIONS, MAX_AUDIO_BYTES, UPLOAD_DIR
from app.services.rag import embed_text, keyword_match_details, retrieve_top_k_for_agent
from app.services.rag_ingest import (
    coerce_manual_entries,
    extract_pdf_text,
    general_rows_from_plain_text,
    parse_json_knowledge,
    parse_tabular_general,
    parse_tabular_qa,
)

# ── Routers ────────────────────────────────────────────────────────────────────

admin_rag_router = APIRouter(prefix="/api/admin/rag", tags=["admin-rag"])
user_agent_router = APIRouter(prefix="/api/user/agent", tags=["user-agent"])

_GREETING_RE = re.compile(
    r"^\s*(hi|hello|hey|salam|salut|bonjour|good\s+(morning|afternoon|evening)|"
    r"how\s+are\s+you|thanks?|thank\s+you)\s*[!.?]*\s*$",
    re.IGNORECASE,
)

_PROBLEM_TERMS = {
    "broken",
    "bug",
    "crash",
    "damaged",
    "down",
    "error",
    "fail",
    "failed",
    "failure",
    "issue",
    "not",
    "problem",
    "stuck",
    "unable",
    "won't",
    "wont",
    "work",
    "working",
}

_FAILED_SOLUTION_PHRASES = (
    "already tried",
    "did not work",
    "didn't work",
    "does not work",
    "doesn't work",
    "i tried",
    "not solved",
    "same problem",
    "still broken",
    "still doesn't",
    "still does not",
    "still not",
    "tried all",
    "your solution",
)


# ── Helpers ────────────────────────────────────────────────────────────────────

def _doc_dict(doc: KnowledgeDocument) -> dict:
    return {
        "id": str(doc.id),
        "title": doc.title,
        "source_type": doc.source_type,
        "filename": doc.filename,
        "knowledge_kind": getattr(doc, "knowledge_kind", None) or "qa",
        "entry_count": doc.entry_count,
        "created_at": doc.created_at.isoformat(),
    }


def _chunk_dict(chunk: KnowledgeChunk) -> dict:
    return {
        "id": str(chunk.id),
        "document_id": str(chunk.document_id),
        "chunk_kind": getattr(chunk, "chunk_kind", None) or "qa",
        "problem": chunk.problem,
        "solution": chunk.solution,
        "has_embedding": chunk.embedding is not None,
        "created_at": chunk.created_at.isoformat(),
    }


def _ticket_dict(
    ticket: KnowledgeTicket,
    *,
    user: Optional[User] = None,
    manager: Optional[Admin] = None,
) -> dict:
    return {
        "id": str(ticket.id),
        "status": ticket.status,
        "title": ticket.title,
        "problem": ticket.problem,
        "details": ticket.details,
        "conversation_excerpt": ticket.conversation_excerpt or [],
        "last_agent_reply": ticket.last_agent_reply,
        "last_sources": ticket.last_sources or [],
        "resolution_solution": ticket.resolution_solution,
        "resolution_notes": ticket.resolution_notes,
        "knowledge_document_id": str(ticket.knowledge_document_id) if ticket.knowledge_document_id else None,
        "created_at": ticket.created_at.isoformat() if ticket.created_at else None,
        "updated_at": ticket.updated_at.isoformat() if ticket.updated_at else None,
        "resolved_at": ticket.resolved_at.isoformat() if ticket.resolved_at else None,
        "requester": {
            "id": str(user.id),
            "name": f"{user.first_name} {user.last_name}",
            "email": user.email,
        } if user else None,
        "manager": {
            "id": str(manager.id),
            "name": f"{manager.first_name} {manager.last_name}",
            "email": manager.email,
        } if manager else None,
    }


def _looks_like_problem(message: str) -> bool:
    normalized = (message or "").strip().lower()
    if not normalized or _GREETING_RE.match(normalized):
        return False
    tokens = set(re.findall(r"\w+|won't", normalized))
    if tokens & _PROBLEM_TERMS:
        return True
    return any(phrase in normalized for phrase in _FAILED_SOLUTION_PHRASES)


def _says_solution_failed(message: str) -> bool:
    normalized = (message or "").strip().lower()
    return any(phrase in normalized for phrase in _FAILED_SOLUTION_PHRASES)


def _derive_match_quality(message: str, context_chunks: list[KnowledgeChunk]) -> dict[str, object]:
    is_problem = _looks_like_problem(message)
    tried_solution = _says_solution_failed(message)

    if not context_chunks:
        return {
            "quality": "none",
            "ticket_recommended": is_problem,
            "top_score": 0.0,
            "top_problem": None,
        }

    ranked = [
        (chunk, keyword_match_details(message, chunk))
        for chunk in context_chunks
    ]
    ranked.sort(key=lambda item: float(item[1]["score"]), reverse=True)
    top_chunk, top_meta = ranked[0]
    top_score = float(top_meta["score"])
    exact_problem_match = bool(top_meta["exact_problem_match"])
    meaningful_overlap_count = int(top_meta["meaningful_overlap_count"])
    problem_overlap_count = int(top_meta["problem_overlap_count"])

    if exact_problem_match:
        quality = "exact"
        ticket_recommended = tried_solution and is_problem
    elif meaningful_overlap_count >= 2 or top_score >= 0.45:
        quality = "strong"
        ticket_recommended = tried_solution and is_problem
    elif meaningful_overlap_count >= 1 or problem_overlap_count >= 1 or top_score >= 0.16:
        quality = "weak"
        ticket_recommended = is_problem
    else:
        quality = "none"
        ticket_recommended = is_problem

    return {
        "quality": quality,
        "ticket_recommended": ticket_recommended,
        "top_score": round(top_score, 4),
        "top_problem": top_chunk.problem,
    }


async def _embed_chunks_async(chunks: list[KnowledgeChunk]) -> None:
    """Embed all chunks in a thread so we don't block the event loop."""
    def _do():
        for chunk in chunks:
            if chunk.embedding is None:
                chunk.embedding = embed_text(f"{chunk.problem} {chunk.solution}")

    await asyncio.to_thread(_do)


# ═══════════════════════════════════════════════════════════════════════════════
# ADMIN  —  Knowledge Management
# ═══════════════════════════════════════════════════════════════════════════════

@admin_rag_router.get("/documents")
async def list_documents(
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_staff),
):
    result = await db.execute(
        select(KnowledgeDocument).order_by(desc(KnowledgeDocument.created_at))
    )
    return [_doc_dict(doc) for doc in result.scalars().all()]


async def _persist_document_chunks(
    db: AsyncSession,
    admin: Admin,
    *,
    title: str,
    filename: Optional[str],
    source_type: str,
    knowledge_kind: str,
    rows: list[tuple[str, str, str]],
) -> KnowledgeDocument:
    """rows: list of (problem, solution, chunk_kind)."""
    if not rows:
        raise HTTPException(422, "No extractable knowledge rows from input.")

    doc = KnowledgeDocument(
        admin_id=admin.id,
        title=title,
        source_type=source_type,
        filename=filename,
        entry_count=len(rows),
        knowledge_kind=knowledge_kind,
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)

    chunks: list[KnowledgeChunk] = []
    for prob, sol, ck in rows:
        chunks.append(
            KnowledgeChunk(
                document_id=doc.id,
                chunk_kind=ck,
                problem=prob,
                solution=sol,
            )
        )
        db.add(chunks[-1])
    await db.commit()

    asyncio.create_task(_embed_and_save([chunk.id for chunk in chunks]))
    return doc


@admin_rag_router.post("/upload")
async def upload_knowledge_file(
    title: str = Form(...),
    knowledge_kind: str = Form("qa"),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_staff),
):
    """
    Upload Excel / CSV / PDF / JSON.

    * knowledge_kind=qa  → problem/solution columns (tabular), or JSON Q&A pairs.
    * knowledge_kind=general → prose: PDF full extract, JSON text/sections, or tabular text column.
    """
    if knowledge_kind not in ("qa", "general"):
        raise HTTPException(400, "knowledge_kind must be 'qa' or 'general'")

    if not file.filename:
        raise HTTPException(400, "No file provided")

    ext = file.filename.rsplit(".", 1)[-1].lower()
    if ext not in {"xlsx", "xls", "csv", "pdf", "json"}:
        raise HTTPException(
            400,
            "Unsupported file type. Allowed: .xlsx, .xls, .csv, .pdf, .json",
        )

    content = await file.read()
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(413, "File too large (max 10 MB)")

    rows: list[tuple[str, str, str]] = []
    source_type = ext if ext in ("csv", "pdf", "json") else "excel"

    try:
        if ext == "json":
            kk = "general" if knowledge_kind == "general" else "qa"
            rows = parse_json_knowledge(content, kk)  # type: ignore[arg-type]
        elif ext == "pdf":
            if knowledge_kind != "general":
                raise HTTPException(
                    422,
                    "PDF ingestion is for **general knowledge** only. Switch type to General or upload Q&A as Excel/JSON.",
                )
            text = extract_pdf_text(content)
            rows = general_rows_from_plain_text(text)
        elif ext in {"xlsx", "xls", "csv"}:
            if knowledge_kind == "qa":
                pairs = parse_tabular_qa(content, ext)
                rows = [(p, s, "qa") for p, s in pairs]
            else:
                rows = parse_tabular_general(content, ext)
        else:
            raise HTTPException(400, "Unsupported extension")
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(422, f"Could not parse file: {exc}") from exc

    doc = await _persist_document_chunks(
        db,
        admin,
        title=title or file.filename,
        filename=file.filename,
        source_type=source_type,
        knowledge_kind=knowledge_kind,
        rows=rows,
    )
    return {**_doc_dict(doc), "message": f"Imported {len(rows)} chunk(s)"}


async def _embed_and_save(chunk_ids: list[uuid.UUID]) -> None:
    """Background task: embed chunks and persist embeddings in a fresh session."""
    if not chunk_ids:
        return

    try:
        async with AsyncSessionLocal() as db:
            result = await db.execute(
                select(KnowledgeChunk).where(KnowledgeChunk.id.in_(chunk_ids))
            )
            chunks = result.scalars().all()
            await _embed_chunks_async(chunks)
            await db.commit()
    except Exception as exc:
        print(f"[RAG] Background embedding failed: {exc}")


class ManualEntry(BaseModel):
    problem: Optional[str] = None
    solution: Optional[str] = None
    question: Optional[str] = None
    answer: Optional[str] = None
    content: Optional[str] = None
    text: Optional[str] = None


class ManualBatch(BaseModel):
    title: str
    knowledge_kind: str = "qa"
    entries: list[ManualEntry]


class PasteBody(BaseModel):
    """Free-form text → general knowledge chunks."""

    title: str
    text: str
    knowledge_kind: str = "general"


@admin_rag_router.post("/paste")
async def paste_knowledge(
    payload: PasteBody,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_staff),
):
    if payload.knowledge_kind != "general":
        raise HTTPException(
            400,
            "Paste is for **general knowledge** prose. Use Manual or file upload for Q&A.",
        )
    if not payload.text.strip():
        raise HTTPException(400, "text is empty")

    rows = general_rows_from_plain_text(payload.text)
    doc = await _persist_document_chunks(
        db,
        admin,
        title=payload.title.strip() or "Pasted knowledge",
        filename=None,
        source_type="paste",
        knowledge_kind="general",
        rows=rows,
    )
    return {**_doc_dict(doc), "message": f"Added {len(rows)} chunk(s) from pasted text"}


@admin_rag_router.post("/manual")
async def add_manual_entries(
    payload: ManualBatch,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_staff),
):
    if payload.knowledge_kind not in ("qa", "general"):
        raise HTTPException(400, "knowledge_kind must be 'qa' or 'general'")
    if not payload.entries:
        raise HTTPException(400, "No entries provided")

    raw_list = [e.model_dump(exclude_none=True) for e in payload.entries]
    rows = coerce_manual_entries(raw_list, payload.knowledge_kind)  # type: ignore[arg-type]
    if not rows:
        raise HTTPException(
            422,
            "No valid entries. Q&A rows need problem+solution (or question+answer). "
            "General rows need content (or text).",
        )

    doc = await _persist_document_chunks(
        db,
        admin,
        title=payload.title or "Manual entries",
        filename=None,
        source_type="manual",
        knowledge_kind=payload.knowledge_kind,
        rows=rows,
    )
    return {**_doc_dict(doc), "message": f"Added {len(rows)} chunk(s)"}


@admin_rag_router.delete("/documents/{doc_id}")
async def delete_document(
    doc_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    doc = await db.scalar(select(KnowledgeDocument).where(KnowledgeDocument.id == doc_id))
    if not doc:
        raise HTTPException(404, "Document not found")
    await db.delete(doc)
    await db.commit()
    return {"message": "Document and all its entries deleted"}


@admin_rag_router.get("/chunks")
async def list_chunks(
    document_id: Optional[str] = None,
    offset: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_staff),
):
    q = select(KnowledgeChunk).order_by(desc(KnowledgeChunk.created_at))
    if document_id:
        q = q.where(KnowledgeChunk.document_id == uuid.UUID(document_id))
    q = q.offset(offset).limit(limit)
    result = await db.execute(q)
    return [_chunk_dict(c) for c in result.scalars().all()]


@admin_rag_router.delete("/chunks/{chunk_id}")
async def delete_chunk(
    chunk_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    chunk = await db.scalar(select(KnowledgeChunk).where(KnowledgeChunk.id == chunk_id))
    if not chunk:
        raise HTTPException(404, "Entry not found")

    # Update entry_count on parent document
    doc = await db.scalar(
        select(KnowledgeDocument).where(KnowledgeDocument.id == chunk.document_id)
    )
    if doc and doc.entry_count > 0:
        doc.entry_count -= 1

    await db.delete(chunk)
    await db.commit()
    return {"message": "Entry deleted"}


@admin_rag_router.get("/tickets")
async def list_knowledge_tickets(
    status: str = "open",
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_staff),
):
    q = (
        select(KnowledgeTicket, User, Admin)
        .join(User, KnowledgeTicket.user_id == User.id)
        .outerjoin(Admin, KnowledgeTicket.manager_id == Admin.id)
        .order_by(desc(KnowledgeTicket.created_at))
    )
    if status in {"open", "resolved"}:
        q = q.where(KnowledgeTicket.status == status)

    result = await db.execute(q)
    return [_ticket_dict(ticket, user=user, manager=manager) for ticket, user, manager in result.all()]


@admin_rag_router.post("/tickets/{ticket_id}/resolve")
async def resolve_knowledge_ticket(
    ticket_id: uuid.UUID,
    payload: AgentTicketResolve,
    db: AsyncSession = Depends(get_db),
    staff: Admin = Depends(get_current_staff),
):
    ticket = await db.scalar(select(KnowledgeTicket).where(KnowledgeTicket.id == ticket_id))
    if not ticket:
        raise HTTPException(404, "Ticket not found")
    if ticket.status == "resolved":
        raise HTTPException(400, "Ticket is already resolved")

    problem = (payload.problem or "").strip()
    solution = (payload.solution or "").strip()
    if not problem or not solution:
        raise HTTPException(400, "problem and solution are required")

    doc = await _persist_document_chunks(
        db,
        staff,
        title=(payload.title or ticket.title or problem[:120]).strip() or problem[:120],
        filename=None,
        source_type="ticket",
        knowledge_kind="qa",
        rows=[(problem, solution, "qa")],
    )

    ticket.status = "resolved"
    ticket.manager_id = staff.id
    ticket.problem = problem
    ticket.title = (payload.title or ticket.title or problem[:120]).strip() or problem[:120]
    ticket.resolution_solution = solution
    ticket.resolution_notes = (payload.notes or "").strip() or None
    ticket.knowledge_document_id = doc.id
    ticket.resolved_at = doc.created_at

    db.add(
        UsageHistory(
            admin_id=staff.id,
            user_id=ticket.user_id,
            action="knowledge_ticket_resolved",
            details={"ticket_id": str(ticket.id), "knowledge_document_id": str(doc.id)},
        )
    )
    await db.commit()

    requester = await db.scalar(select(User).where(User.id == ticket.user_id))
    return {
        "ticket": _ticket_dict(ticket, user=requester, manager=staff),
        "knowledge_document": _doc_dict(doc),
    }


# ═══════════════════════════════════════════════════════════════════════════════
# USER  —  Agent Chat
# ═══════════════════════════════════════════════════════════════════════════════

class ChatRequest(BaseModel):
    message: str
    history: list[dict] = []   # [{"role": "user"|"assistant", "content": "..."}]


class AgentTtsBody(BaseModel):
    text: str


class AgentTicketCreate(BaseModel):
    title: Optional[str] = None
    problem: str
    details: Optional[str] = None
    history: list[dict] = []
    last_agent_reply: Optional[str] = None
    last_sources: list[dict] = []


class AgentTicketResolve(BaseModel):
    problem: str
    solution: str
    notes: Optional[str] = None
    title: Optional[str] = None


def _normalize_history(history: list[dict] | None) -> list[dict[str, str]]:
    normalized: list[dict[str, str]] = []
    for item in history or []:
        role = item.get("role")
        content = (item.get("content") or "").strip()
        if role in {"user", "assistant"} and content:
            normalized.append({"role": role, "content": content})
    return normalized


async def _run_agent_chat_turn(
    *,
    db: AsyncSession,
    user_id: uuid.UUID,
    message: str,
    history: list[dict] | None,
    persist: bool = True,
) -> dict[str, object]:
    clean_message = (message or "").strip()
    if not clean_message:
        raise HTTPException(400, "Message cannot be empty")

    result = await db.execute(select(KnowledgeChunk))
    all_chunks = result.scalars().all()

    context_chunks = await asyncio.to_thread(retrieve_top_k_for_agent, clean_message, all_chunks)
    match_meta = _derive_match_quality(clean_message, context_chunks)
    full_history = _normalize_history(history) + [{"role": "user", "content": clean_message}]
    raw_reply = await asyncio.to_thread(get_agent_reply, clean_message, full_history, context_chunks)
    if isinstance(raw_reply, tuple) and len(raw_reply) >= 2:
        reply_text, suggest_escalation = raw_reply[0], bool(raw_reply[1])
        openai_usage = raw_reply[2] if len(raw_reply) >= 3 else None
    else:
        reply_text, suggest_escalation = str(raw_reply), False
        openai_usage = None

    sources_data = [{"problem": c.problem, "solution": c.solution} for c in context_chunks]
    message_id: str | None = None

    if persist:
        user_msg = AgentChatSession(
            user_id=user_id,
            role="user",
            content=clean_message,
            sources=None,
        )
        bot_msg = AgentChatSession(
            user_id=user_id,
            role="assistant",
            content=reply_text,
            sources=sources_data,
        )
        db.add(user_msg)
        db.add(bot_msg)
        await db.commit()
        await db.refresh(bot_msg)
        message_id = str(bot_msg.id)

    return {
        "reply": reply_text,
        "message_id": message_id,
        "sources": sources_data,
        "match_quality": match_meta["quality"],
        "ticket_recommended": match_meta["ticket_recommended"],
        "top_match_score": match_meta["top_score"],
        "top_match_problem": match_meta["top_problem"],
        "suggest_escalation": suggest_escalation,
        "openai_usage": openai_usage,
    }


@user_agent_router.post("/chat")
async def agent_chat(
    payload: ChatRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return await _run_agent_chat_turn(
        db=db,
        user_id=current_user.id,
        message=payload.message,
        history=payload.history,
        persist=True,
    )


@user_agent_router.get("/history")
async def get_chat_history(
    limit: int = 40,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(AgentChatSession)
        .where(AgentChatSession.user_id == current_user.id)
        .order_by(AgentChatSession.created_at)
        .limit(limit)
    )
    return [
        {
            "id": str(msg.id),
            "role": msg.role,
            "content": msg.content,
            "sources": msg.sources,
            "created_at": msg.created_at.isoformat(),
        }
        for msg in result.scalars().all()
    ]


@user_agent_router.post("/voice-turn")
async def agent_voice_turn(
    history_json: str = Form("[]"),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        history = json.loads(history_json or "[]")
        if not isinstance(history, list):
            raise ValueError("history must be a list")
    except Exception as exc:
        raise HTTPException(400, f"Invalid history_json: {exc}") from exc

    ext = Path(file.filename or "agent-turn.webm").suffix.lower() or ".webm"
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(400, f"Unsupported format '{ext}'. Allowed: {ALLOWED_AUDIO_EXTENSIONS}")

    content = await file.read()
    if len(content) > MAX_AUDIO_BYTES:
        raise HTTPException(
            413,
            f"File too large ({len(content)//1024//1024} MB). Max is {MAX_AUDIO_BYTES // 1024 // 1024} MB.",
        )

    sample_dir = UPLOAD_DIR / "agent-live" / str(current_user.id)
    sample_dir.mkdir(parents=True, exist_ok=True)
    file_path = (sample_dir / f"{uuid.uuid4()}{ext}").resolve()

    try:
        async with aiofiles.open(file_path, "wb") as handle:
            await handle.write(content)
        stt_result = await asyncio.to_thread(transcribe_agent_audio, str(file_path))
    finally:
        try:
            file_path.unlink(missing_ok=True)
        except Exception:
            pass

    transcript = (stt_result.get("transcription") or "").strip()
    if not transcript:
        raise HTTPException(400, "No speech detected. Please try again with a clearer recording.")

    turn_result = await _run_agent_chat_turn(
        db=db,
        user_id=current_user.id,
        message=transcript,
        history=history,
        persist=True,
    )

    return {
        "user_transcript": transcript,
        "speech_rate": stt_result.get("speech_rate"),
        "hesitation_count": stt_result.get("hesitation_count"),
        **turn_result,
    }


@user_agent_router.post("/tts")
async def agent_tts(
    payload: AgentTtsBody,
    current_user: User = Depends(get_current_user),
):
    text = (payload.text or "").strip()
    if not text:
        raise HTTPException(400, "text cannot be empty")
    if len(text) > 500:
        raise HTTPException(400, "text is too long for one TTS turn")

    try:
        wav_bytes = await asyncio.to_thread(synthesize_agent_tts, text)
    except Exception as exc:
        raise HTTPException(500, f"Local TTS failed: {exc}") from exc

    return Response(content=wav_bytes, media_type="audio/wav")


@user_agent_router.post("/tickets")
async def create_agent_ticket(
    payload: AgentTicketCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    problem = (payload.problem or "").strip()
    if not problem:
        raise HTTPException(400, "problem cannot be empty")

    title = (payload.title or "").strip() or problem[:120]
    ticket = KnowledgeTicket(
        user_id=current_user.id,
        title=title,
        problem=problem,
        details=(payload.details or "").strip() or None,
        conversation_excerpt=_normalize_history(payload.history),
        last_agent_reply=(payload.last_agent_reply or "").strip() or None,
        last_sources=payload.last_sources or [],
    )
    db.add(ticket)
    db.add(
        UsageHistory(
            user_id=current_user.id,
            action="knowledge_ticket_created",
            details={"title": title},
        )
    )
    await db.commit()
    await db.refresh(ticket)
    return _ticket_dict(ticket, user=current_user)


@user_agent_router.post("/feedback")
async def submit_feedback(
    payload: FeedbackCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not (1 <= payload.rating <= 5):
        raise HTTPException(400, "Rating must be between 1 and 5")

    fb = UserFeedback(
        user_id=current_user.id,
        chat_msg_id=payload.chat_msg_id,
        rating=payload.rating,
        comment=payload.comment,
    )
    db.add(fb)
    await db.commit()
    await db.refresh(fb)
    return {
        "id": str(fb.id),
        "rating": fb.rating,
        "comment": fb.comment,
        "created_at": fb.created_at.isoformat(),
    }


# ═══════════════════════════════════════════════════════════════════════════════
# STAFF  —  Feedback Management (admin + manager)
# ═══════════════════════════════════════════════════════════════════════════════

staff_feedback_router = APIRouter(prefix="/api/staff/feedback", tags=["staff-feedback"])


@staff_feedback_router.get("")
async def list_feedback(
    limit: int = 100,
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_staff),
):
    from sqlalchemy.orm import selectinload
    result = await db.execute(
        select(UserFeedback, User)
        .join(User, UserFeedback.user_id == User.id)
        .order_by(desc(UserFeedback.created_at))
        .offset(offset)
        .limit(limit)
    )
    rows = result.all()

    # Also fetch linked chat messages
    fb_list = []
    for fb, user in rows:
        chat_content = None
        if fb.chat_msg_id:
            msg = await db.scalar(
                select(AgentChatSession).where(AgentChatSession.id == fb.chat_msg_id)
            )
            if msg:
                chat_content = msg.content

        fb_list.append({
            "id": str(fb.id),
            "rating": fb.rating,
            "comment": fb.comment,
            "chat_message": chat_content,
            "user_name": f"{user.first_name} {user.last_name}",
            "user_email": user.email,
            "created_at": fb.created_at.isoformat(),
        })

    return fb_list


@staff_feedback_router.get("/stats")
async def feedback_stats(
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_staff),
):
    from sqlalchemy import func
    total = await db.scalar(select(func.count(UserFeedback.id)))
    avg = await db.scalar(select(func.avg(UserFeedback.rating)))
    dist_result = await db.execute(
        select(UserFeedback.rating, func.count(UserFeedback.id))
        .group_by(UserFeedback.rating)
        .order_by(UserFeedback.rating)
    )
    distribution = {str(r): c for r, c in dist_result.all()}
    return {
        "total": total or 0,
        "average_rating": round(float(avg), 2) if avg else None,
        "distribution": distribution,
    }


# ═══════════════════════════════════════════════════════════════════════════════
# MANAGER  —  Chat with agent (same as user but uses staff auth)
# ═══════════════════════════════════════════════════════════════════════════════

manager_agent_router = APIRouter(prefix="/api/manager/agent", tags=["manager-agent"])


@manager_agent_router.post("/chat")
async def manager_agent_chat(
    payload: ChatRequest,
    db: AsyncSession = Depends(get_db),
    staff: Admin = Depends(get_current_staff),
):
    return await _run_agent_chat_turn(
        db=db,
        user_id=staff.id,
        message=payload.message,
        history=payload.history,
        persist=False,
    )
