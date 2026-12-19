"""
desktop.py — Voice Mixer Desktop App integration.

Anonymous (machine-level) endpoints — no auth needed:
  GET  /api/desktop/ping
  POST /api/desktop/session/start
  POST /api/desktop/session/end
  POST /api/desktop/heartbeat

Authenticated (requires user JWT) — user account linked:
  POST /api/desktop/session/auth        link a user account to an active machine session
  POST /api/desktop/status              update TA status (online/in_call/analyzing/away)
  POST /api/desktop/call/transcript-chunk  stream live transcript chunk
  POST /api/desktop/call/end            mark call finished

Admin endpoints (requires admin JWT):
  GET  /api/desktop/sessions
  GET  /api/desktop/active-machines
  GET  /api/desktop/live-agents         active TAs with user info
  WS   /api/desktop/ws/monitor          real-time TA activity feed
"""
from __future__ import annotations

import asyncio
import json
import re
from datetime import datetime, timedelta, timezone
from typing import Dict, Optional, Set
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, WebSocket, WebSocketDisconnect
from pydantic import AliasChoices, BaseModel, Field
from sqlalchemy import asc, desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import get_current_admin, get_current_user
from database import (
    Admin,
    AsyncSessionLocal,
    DesktopFraudDetection,
    DesktopFraudRule,
    DesktopHeartbeat,
    DesktopSession,
    LiveCallTranscript,
    User,
    get_db,
)

router = APIRouter(prefix="/api/desktop", tags=["desktop"])
LIVE_SESSION_GRACE_SECONDS = 120

# ─── WebSocket connection manager ─────────────────────────────────────────────

class _MonitorManager:
    """Keeps track of admin WebSocket connections for real-time TA monitoring."""

    def __init__(self):
        self.connections: Set[WebSocket] = set()

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.connections.add(ws)

    def disconnect(self, ws: WebSocket):
        self.connections.discard(ws)

    async def broadcast(self, payload: dict):
        dead = set()
        for ws in self.connections:
            try:
                await ws.send_json(payload)
            except Exception:
                dead.add(ws)
        for ws in dead:
            self.connections.discard(ws)


_manager = _MonitorManager()


# ─── Schemas ──────────────────────────────────────────────────────────────────

class SessionStart(BaseModel):
    machine_id: str
    machine_name: str
    session_id: str
    started_at: Optional[str] = None
    app_version: str = "1.0.0"

class SessionEnd(BaseModel):
    machine_id: str
    session_id: str
    ended_at: str
    duration_seconds: int

class Heartbeat(BaseModel):
    machine_id: str
    machine_name: str
    app_version: str = Field(default="1.0.0", validation_alias=AliasChoices("app_version", "version"))
    is_running: bool = True

class SessionAuth(BaseModel):
    session_id: str
    machine_id: str

class StatusUpdate(BaseModel):
    session_id: str
    status: str              # online | in_call | analyzing | away

class TranscriptChunk(BaseModel):
    session_id: str
    chunk_text: str = Field(validation_alias=AliasChoices("chunk_text", "text"))
    chunk_index: int = Field(validation_alias=AliasChoices("chunk_index", "idx"))
    speaker: str = "agent"
    confidence: Optional[float] = None

class CallEnd(BaseModel):
    session_id: str

class FraudRuleIn(BaseModel):
    phrase: str
    description: Optional[str] = None

class FraudRuleUpdate(BaseModel):
    phrase: Optional[str] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None


def _format_transcript_text(session: DesktopSession, chunks: list[LiveCallTranscript]) -> str:
    header = [
        "Voice Mixer STT Transcript",
        f"Session: {session.session_id}",
        f"Teleoperator: {session.teleop_name or 'Unknown'}",
        f"Machine: {session.machine_name or session.machine_id}",
        f"Started: {session.started_at.isoformat() if session.started_at else ''}",
        f"Ended: {session.ended_at.isoformat() if session.ended_at else ''}",
        "",
    ]
    lines = []
    for chunk in chunks:
        stamp = chunk.timestamp.isoformat() if chunk.timestamp else ""
        speaker = chunk.speaker or "agent"
        lines.append(f"[{stamp}] {speaker}: {chunk.chunk_text}")
    return "\n".join(header + lines).strip() + "\n"


async def _session_with_transcript(db: AsyncSession, session_id: str):
    session = await db.scalar(
        select(DesktopSession).where(DesktopSession.session_id == session_id)
    )
    if not session:
        raise HTTPException(404, "Session not found")

    result = await db.execute(
        select(LiveCallTranscript)
        .where(LiveCallTranscript.session_id == session_id)
        .order_by(asc(LiveCallTranscript.chunk_index), asc(LiveCallTranscript.timestamp))
    )
    chunks = result.scalars().all()
    return session, chunks


def _rule_dict(rule: DesktopFraudRule) -> dict:
    return {
        "id": str(rule.id),
        "phrase": rule.phrase,
        "description": rule.description,
        "is_active": rule.is_active,
        "created_by": str(rule.created_by) if rule.created_by else None,
        "created_at": rule.created_at.isoformat() if rule.created_at else None,
    }


def _fraud_detection_dict(detection: DesktopFraudDetection, phrase: str | None = None) -> dict:
    return {
        "id": str(detection.id),
        "rule_id": str(detection.rule_id),
        "phrase": phrase or detection.matched_text,
        "transcript_id": str(detection.transcript_id),
        "session_id": detection.session_id,
        "user_id": str(detection.user_id) if detection.user_id else None,
        "teleop_name": detection.teleop_name,
        "machine_id": detection.machine_id,
        "machine_name": detection.machine_name,
        "speaker": detection.speaker,
        "matched_text": detection.matched_text,
        "chunk_text": detection.chunk_text,
        "chunk_index": detection.chunk_index,
        "spoken_at": detection.spoken_at.isoformat() if detection.spoken_at else None,
        "detected_at": detection.detected_at.isoformat() if detection.detected_at else None,
    }


GLOBAL_FRAUD_PROMPTS: dict[str, list[str]] = {
    "bad_words": [
        "bad word",
        "bad words",
        "insult",
        "insults",
        "profanity",
        "vulgar words",
        "offensive words",
        "swear words",
        "gros mots",
        "insultes",
        "mots vulgaires",
    ],
    "personal_data": [
        "personal data",
        "private data",
        "sensitive data",
        "personal information",
        "pii",
        "name",
        "password",
        "email",
        "phone",
        "number",
        "nom",
        "prenom",
        "pr\u00e9nom",
        "numero",
        "num\u00e9ro",
        "mot de passe",
        "donnees personnelles",
        "donn\u00e9es personnelles",
    ],
}

BAD_WORD_PATTERNS = [
    r"\b(fuck|shit|bitch|bastard|asshole|damn)\b",
    r"\b(merde|putain|connard|connasse|salope|encul[e\u00e9])\b",
]

PERSONAL_DATA_PATTERNS = [
    r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b",
    r"\b(?:password|passcode|mot de passe|mdp)\s*(?:is|est|:|=)?\s*\S+",
    r"\b(?:name|nom|prenom|pr\u00e9nom)\s*(?:is|est|:|=)\s*[A-Z\u00c0-\u00d6\u00d8-\u00dd][\w\u00c0-\u00ff'-]+(?:\s+[A-Z\u00c0-\u00d6\u00d8-\u00dd][\w\u00c0-\u00ff'-]+){0,3}",
    r"\b(?:number|numero|num\u00e9ro)\s*(?:is|est|:|=)?\s*(?:\+?\d[\d\s().-]{2,}\d)\b",
    r"\b(?:phone|tel|t[e\u00e9]l[e\u00e9]phone)\s*(?:is|est|:|=)?\s*(?:\+?\d[\d\s().-]{6,}\d)\b",
    r"\b(?:\+?\d[\d\s().-]{8,}\d)\b",
]


def _is_global_prompt(phrase: str, prompt_key: str) -> bool:
    normalized = (phrase or "").strip().lower()
    return normalized in GLOBAL_FRAUD_PROMPTS[prompt_key]


def _first_regex_match(text: str, patterns: list[str]) -> str | None:
    for pattern in patterns:
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if match:
            return match.group(0)
    return None


def _fraud_match_text(text: str, phrase: str) -> str | None:
    cleaned_phrase = (phrase or "").strip()
    if not text or not cleaned_phrase:
        return None

    if _is_global_prompt(cleaned_phrase, "bad_words"):
        return _first_regex_match(text, BAD_WORD_PATTERNS)

    if _is_global_prompt(cleaned_phrase, "personal_data"):
        return _first_regex_match(text, PERSONAL_DATA_PATTERNS)

    pattern = r"(?<!\w)" + re.escape(cleaned_phrase) + r"(?!\w)"
    match = re.search(pattern, text, flags=re.IGNORECASE)
    return match.group(0) if match else None


async def _detect_fraud_for_chunks(
    db: AsyncSession,
    session: DesktopSession,
    chunks: list[LiveCallTranscript],
) -> list[dict]:
    if not chunks:
        return []

    rules_result = await db.execute(
        select(DesktopFraudRule)
        .where(DesktopFraudRule.is_active == True)
        .order_by(asc(DesktopFraudRule.created_at))
    )
    rules = rules_result.scalars().all()
    if not rules:
        return []

    created: list[tuple[DesktopFraudDetection, str]] = []
    for chunk in chunks:
        for rule in rules:
            matched_text = _fraud_match_text(chunk.chunk_text or "", rule.phrase)
            if not matched_text:
                continue
            existing = await db.scalar(
                select(DesktopFraudDetection.id).where(
                    DesktopFraudDetection.rule_id == rule.id,
                    DesktopFraudDetection.transcript_id == chunk.id,
                )
            )
            if existing:
                continue
            detection = DesktopFraudDetection(
                rule_id=rule.id,
                transcript_id=chunk.id,
                session_id=chunk.session_id,
                user_id=chunk.user_id or session.user_id,
                teleop_name=session.teleop_name,
                machine_id=session.machine_id,
                machine_name=session.machine_name,
                speaker=chunk.speaker or "agent",
                matched_text=matched_text,
                chunk_text=chunk.chunk_text,
                chunk_index=chunk.chunk_index,
                spoken_at=chunk.timestamp,
            )
            db.add(detection)
            created.append((detection, rule.phrase))

    if created:
        await db.flush()

    return [_fraud_detection_dict(detection, phrase) for detection, phrase in created]


async def _scan_recent_fraud(db: AsyncSession, limit_per_session: int = 40) -> list[dict]:
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=LIVE_SESSION_GRACE_SECONDS)
    result = await db.execute(
        select(DesktopSession)
        .where(
            DesktopSession.is_active == True,
            DesktopSession.user_id != None,
            DesktopSession.status == "in_call",
            DesktopSession.last_ping >= cutoff,
        )
        .order_by(desc(DesktopSession.last_ping), desc(DesktopSession.started_at))
    )
    detections: list[dict] = []
    for session in result.scalars().all():
        chunks_res = await db.execute(
            select(LiveCallTranscript)
            .where(LiveCallTranscript.session_id == session.session_id)
            .order_by(desc(LiveCallTranscript.chunk_index))
            .limit(limit_per_session)
        )
        chunks = list(reversed(chunks_res.scalars().all()))
        detections.extend(await _detect_fraud_for_chunks(db, session, chunks))
    if detections:
        await db.commit()
        await _manager.broadcast({"event": "fraud_detections", "detections": detections})
    return detections


# ─── Anonymous endpoints ──────────────────────────────────────────────────────

async def _retire_other_user_sessions(
    db: AsyncSession,
    *,
    current_session_id: str,
    user_id,
    machine_id: str | None = None,
):
    conditions = [
        DesktopSession.session_id != current_session_id,
        DesktopSession.is_active == True,
    ]
    if user_id:
        conditions.append(DesktopSession.user_id == user_id)
    elif machine_id:
        conditions.append(DesktopSession.machine_id == machine_id)
    else:
        return []

    result = await db.execute(select(DesktopSession).where(*conditions))
    retired = []
    now = datetime.now(timezone.utc)
    for old in result.scalars().all():
        old.status = "offline"
        old.is_active = False
        old.ended_at = old.ended_at or now
        retired.append(old)
    return retired


@router.get("/ping")
async def ping():
    return {"status": "ok", "timestamp": datetime.now(timezone.utc).isoformat()}


@router.post("/session/start")
async def session_start(data: SessionStart, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(
        select(DesktopSession).where(DesktopSession.session_id == data.session_id)
    )
    if existing.scalar_one_or_none():
        return {"message": "Session already exists"}

    session = DesktopSession(
        machine_id=data.machine_id,
        machine_name=data.machine_name,
        session_id=data.session_id,
        app_version=data.app_version,
        started_at=(
            datetime.fromisoformat(data.started_at.replace("Z", "+00:00"))
            if data.started_at
            else datetime.now(timezone.utc)
        ),
        status="online",
        is_active=True,
    )
    db.add(session)
    await db.commit()
    return {"status": "recorded"}


@router.post("/session/end")
async def session_end(data: SessionEnd, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(DesktopSession).where(DesktopSession.session_id == data.session_id)
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(404, "Session not found")

    session.ended_at = datetime.fromisoformat(data.ended_at.replace("Z", "+00:00"))
    session.duration_seconds = data.duration_seconds
    session.is_active = False
    session.status = "offline"
    await db.commit()

    await _manager.broadcast({
        "event": "session_end",
        "session_id": data.session_id,
        "machine_id": data.machine_id,
    })
    return {"status": "recorded"}


@router.post("/heartbeat")
async def heartbeat(data: Heartbeat, db: AsyncSession = Depends(get_db)):
    hb = DesktopHeartbeat(
        machine_id=data.machine_id,
        machine_name=data.machine_name,
        app_version=data.app_version,
        is_running=data.is_running,
    )
    db.add(hb)

    # update last_ping on active session
    res = await db.execute(
        select(DesktopSession)
        .where(DesktopSession.machine_id == data.machine_id, DesktopSession.is_active == True)
        .order_by(desc(DesktopSession.started_at))
        .limit(1)
    )
    s = res.scalar_one_or_none()
    if s:
        s.last_ping = datetime.now(timezone.utc)

    await db.commit()
    return {"status": "ok"}


# ─── Authenticated endpoints (user JWT) ───────────────────────────────────────

@router.post("/session/auth")
async def session_auth(
    data: SessionAuth,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Link a user account to an active machine session."""
    result = await db.execute(
        select(DesktopSession).where(DesktopSession.session_id == data.session_id)
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(404, "Session not found — call /session/start first")

    session.user_id = current_user.id
    session.teleop_name = f"{current_user.first_name} {current_user.last_name}"
    session.status = "online"
    session.is_active = True
    session.last_ping = datetime.now(timezone.utc)
    retired = await _retire_other_user_sessions(
        db,
        current_session_id=data.session_id,
        user_id=current_user.id,
        machine_id=data.machine_id,
    )
    await db.commit()

    for old in retired:
        await _manager.broadcast({
            "event": "session_end",
            "session_id": old.session_id,
            "machine_id": old.machine_id,
            "user_id": str(old.user_id) if old.user_id else None,
        })

    await _manager.broadcast({
        "event": "user_authenticated",
        "session_id": data.session_id,
        "machine_id": data.machine_id,
        "user_id": str(current_user.id),
        "teleop_name": session.teleop_name,
        "status": "online",
    })
    return {"status": "ok", "teleop_name": session.teleop_name}


@router.post("/status")
async def update_status(
    data: StatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(DesktopSession).where(DesktopSession.session_id == data.session_id)
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(404, "Session not found")
    if session.user_id and session.user_id != current_user.id:
        raise HTTPException(403, "Session belongs to another user")

    retired = []
    if data.status == "in_call":
        retired = await _retire_other_user_sessions(
            db,
            current_session_id=data.session_id,
            user_id=current_user.id,
            machine_id=session.machine_id,
        )

    session.user_id = current_user.id
    session.teleop_name = session.teleop_name or f"{current_user.first_name} {current_user.last_name}"
    session.status = data.status
    session.is_active = True
    session.last_ping = datetime.now(timezone.utc)
    await db.commit()

    for old in retired:
        await _manager.broadcast({
            "event": "session_end",
            "session_id": old.session_id,
            "machine_id": old.machine_id,
            "user_id": str(old.user_id) if old.user_id else None,
        })

    await _manager.broadcast({
        "event": "status_update",
        "session_id": data.session_id,
        "machine_id": session.machine_id,
        "user_id": str(current_user.id),
        "teleop_name": session.teleop_name or f"{current_user.first_name} {current_user.last_name}",
        "status": data.status,
    })
    return {"status": "ok"}


@router.post("/call/transcript-chunk")
async def transcript_chunk(
    data: TranscriptChunk,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = await db.scalar(
        select(DesktopSession).where(DesktopSession.session_id == data.session_id)
    )
    if not session:
        raise HTTPException(404, "Session not found")
    if session.user_id != current_user.id:
        raise HTTPException(403, "Session belongs to another user")

    retired = await _retire_other_user_sessions(
        db,
        current_session_id=data.session_id,
        user_id=current_user.id,
        machine_id=session.machine_id,
    )

    chunk = LiveCallTranscript(
        session_id=data.session_id,
        user_id=current_user.id,
        chunk_text=data.chunk_text,
        chunk_index=data.chunk_index,
        speaker=data.speaker,
        confidence=data.confidence,
    )
    db.add(chunk)
    session.status = "in_call"
    session.is_active = True
    session.last_ping = datetime.now(timezone.utc)
    await db.flush()
    fraud_detections = await _detect_fraud_for_chunks(db, session, [chunk])
    await db.commit()

    for old in retired:
        await _manager.broadcast({
            "event": "session_end",
            "session_id": old.session_id,
            "machine_id": old.machine_id,
            "user_id": str(old.user_id) if old.user_id else None,
        })

    await _manager.broadcast({
        "event": "transcript_chunk",
        "session_id": data.session_id,
        "machine_id": session.machine_id if session else None,
        "machine_name": session.machine_name if session else None,
        "user_id": str(current_user.id),
        "teleop_name": f"{current_user.first_name} {current_user.last_name}",
        "status": "in_call",
        "chunk": {
            "text": data.chunk_text,
            "index": data.chunk_index,
            "speaker": data.speaker,
            "confidence": data.confidence,
            "timestamp": chunk.timestamp.isoformat() if chunk.timestamp else datetime.now(timezone.utc).isoformat(),
        },
        "fraud_detections": fraud_detections,
    })
    if fraud_detections:
        await _manager.broadcast({
            "event": "fraud_detections",
            "session_id": data.session_id,
            "detections": fraud_detections,
        })
    return {"status": "ok"}


@router.post("/call/end")
async def call_end(
    data: CallEnd,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(DesktopSession).where(DesktopSession.session_id == data.session_id)
    )
    session = result.scalar_one_or_none()
    if session and session.user_id and session.user_id != current_user.id:
        raise HTTPException(403, "Session belongs to another user")
    if session:
        session.status = "online"
        await db.commit()

    await _manager.broadcast({
        "event": "call_end",
        "session_id": data.session_id,
        "machine_id": session.machine_id if session else None,
        "user_id": str(current_user.id),
    })
    return {"status": "ok"}


# ─── Admin endpoints ──────────────────────────────────────────────────────────

@router.get("/fraud-rules")
async def list_fraud_rules(
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(
        select(DesktopFraudRule).order_by(desc(DesktopFraudRule.created_at))
    )
    return [_rule_dict(rule) for rule in result.scalars().all()]


@router.post("/fraud-rules")
async def create_fraud_rule(
    data: FraudRuleIn,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    phrase = data.phrase.strip()
    if not phrase:
        raise HTTPException(400, "Fraud phrase is required")

    existing = await db.scalar(
        select(DesktopFraudRule).where(DesktopFraudRule.phrase.ilike(phrase))
    )
    if existing:
        existing.description = data.description
        existing.is_active = True
        await db.commit()
        await _scan_recent_fraud(db)
        return _rule_dict(existing)

    rule = DesktopFraudRule(
        phrase=phrase,
        description=data.description,
        is_active=True,
        created_by=admin.id,
    )
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    await _scan_recent_fraud(db)
    return _rule_dict(rule)


@router.patch("/fraud-rules/{rule_id}")
async def update_fraud_rule(
    rule_id: str,
    data: FraudRuleUpdate,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    try:
        parsed_rule_id = UUID(rule_id)
    except ValueError:
        raise HTTPException(404, "Fraud rule not found")
    rule = await db.scalar(select(DesktopFraudRule).where(DesktopFraudRule.id == parsed_rule_id))
    if not rule:
        raise HTTPException(404, "Fraud rule not found")
    if data.phrase is not None:
        phrase = data.phrase.strip()
        if not phrase:
            raise HTTPException(400, "Fraud phrase is required")
        rule.phrase = phrase
    if data.description is not None:
        rule.description = data.description
    if data.is_active is not None:
        rule.is_active = data.is_active
    await db.commit()
    await db.refresh(rule)
    if rule.is_active:
        await _scan_recent_fraud(db)
    return _rule_dict(rule)


@router.delete("/fraud-rules/{rule_id}")
async def delete_fraud_rule(
    rule_id: str,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    try:
        parsed_rule_id = UUID(rule_id)
    except ValueError:
        raise HTTPException(404, "Fraud rule not found")
    rule = await db.scalar(select(DesktopFraudRule).where(DesktopFraudRule.id == parsed_rule_id))
    if not rule:
        raise HTTPException(404, "Fraud rule not found")
    await db.delete(rule)
    await db.commit()
    return {"status": "deleted"}


@router.get("/fraud-detections")
async def list_fraud_detections(
    limit: int = 100,
    session_id: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    query = (
        select(DesktopFraudDetection, DesktopFraudRule.phrase)
        .join(DesktopFraudRule, DesktopFraudDetection.rule_id == DesktopFraudRule.id)
        .order_by(desc(DesktopFraudDetection.detected_at))
        .limit(min(max(limit, 1), 250))
    )
    if session_id:
        query = query.where(DesktopFraudDetection.session_id == session_id)
    result = await db.execute(query)
    return [_fraud_detection_dict(detection, phrase) for detection, phrase in result.all()]


@router.post("/fraud/scan")
async def scan_fraud_now(
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    detections = await _scan_recent_fraud(db)
    return {"status": "ok", "new_detections": detections}


@router.get("/sessions")
async def list_sessions(
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(
        select(DesktopSession).order_by(desc(DesktopSession.started_at)).limit(limit)
    )
    return [
        {
            "id": str(s.id),
            "machine_id": s.machine_id,
            "machine_name": s.machine_name,
            "session_id": s.session_id,
            "app_version": s.app_version,
            "teleop_name": s.teleop_name,
            "user_id": str(s.user_id) if s.user_id else None,
            "status": s.status,
            "started_at": s.started_at.isoformat(),
            "ended_at": s.ended_at.isoformat() if s.ended_at else None,
            "duration_seconds": s.duration_seconds,
            "is_active": s.is_active,
            "last_ping": s.last_ping.isoformat() if s.last_ping else None,
        }
        for s in result.scalars().all()
    ]


@router.get("/sessions/{session_id}/transcript")
async def get_session_transcript(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    session, chunks = await _session_with_transcript(db, session_id)
    full_text = "\n".join(chunk.chunk_text for chunk in chunks if chunk.chunk_text).strip()
    return {
        "session_id": session.session_id,
        "machine_id": session.machine_id,
        "machine_name": session.machine_name,
        "teleop_name": session.teleop_name,
        "user_id": str(session.user_id) if session.user_id else None,
        "status": session.status,
        "started_at": session.started_at.isoformat() if session.started_at else None,
        "ended_at": session.ended_at.isoformat() if session.ended_at else None,
        "chunk_count": len(chunks),
        "full_text": full_text,
        "chunks": [
            {
                "id": str(chunk.id),
                "chunk_index": chunk.chunk_index,
                "text": chunk.chunk_text,
                "speaker": chunk.speaker,
                "confidence": chunk.confidence,
                "timestamp": chunk.timestamp.isoformat() if chunk.timestamp else None,
            }
            for chunk in chunks
        ],
    }


@router.get("/sessions/{session_id}/transcript.txt")
async def download_session_transcript(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    session, chunks = await _session_with_transcript(db, session_id)
    body = _format_transcript_text(session, chunks)
    safe_session = re.sub(r"[^A-Za-z0-9_.-]+", "-", session.session_id).strip("-") or "session"
    return Response(
        content=body,
        media_type="text/plain; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="voice-mixer-transcript-{safe_session}.txt"'
        },
    )


@router.get("/active-machines")
async def list_active_machines(
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(
        select(DesktopSession)
        .where(DesktopSession.is_active == True)
        .order_by(desc(DesktopSession.started_at))
    )
    return [
        {
            "machine_id": s.machine_id,
            "machine_name": s.machine_name,
            "teleop_name": s.teleop_name,
            "user_id": str(s.user_id) if s.user_id else None,
            "status": s.status,
            "started_at": s.started_at.isoformat(),
            "last_ping": s.last_ping.isoformat() if s.last_ping else None,
        }
        for s in result.scalars().all()
    ]


@router.get("/live-agents")
async def live_agents(
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    """Active in-call sessions with user info + recent transcript chunks."""
    await _scan_recent_fraud(db)
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=LIVE_SESSION_GRACE_SECONDS)
    result = await db.execute(
        select(DesktopSession)
        .where(
            DesktopSession.is_active == True,
            DesktopSession.user_id != None,
            DesktopSession.status == "in_call",
            DesktopSession.last_ping >= cutoff,
        )
        .order_by(desc(DesktopSession.last_ping), desc(DesktopSession.started_at))
    )
    sessions = result.scalars().all()

    agents = []
    seen_users = set()
    for s in sessions:
        if s.user_id in seen_users:
            s.status = "offline"
            s.is_active = False
            s.ended_at = s.ended_at or datetime.now(timezone.utc)
            continue
        seen_users.add(s.user_id)
        # get last transcript chunk
        chunk_res = await db.execute(
            select(LiveCallTranscript)
            .where(LiveCallTranscript.session_id == s.session_id)
            .order_by(desc(LiveCallTranscript.chunk_index))
            .limit(1)
        )
        last_chunk = chunk_res.scalar_one_or_none()

        agents.append({
            "session_id": s.session_id,
            "machine_id": s.machine_id,
            "machine_name": s.machine_name,
            "user_id": str(s.user_id),
            "teleop_name": s.teleop_name,
            "status": s.status,
            "started_at": s.started_at.isoformat(),
            "last_ping": s.last_ping.isoformat() if s.last_ping else None,
            "last_transcript": f"[{last_chunk.timestamp.isoformat() if last_chunk.timestamp else ''}] {last_chunk.speaker or 'agent'}: {last_chunk.chunk_text}" if last_chunk else None,
            "recent_transcripts": [],
        })

        chunks_res = await db.execute(
            select(LiveCallTranscript)
            .where(LiveCallTranscript.session_id == s.session_id)
            .order_by(desc(LiveCallTranscript.chunk_index))
            .limit(40)
        )
        chunks = list(reversed(chunks_res.scalars().all()))
        agents[-1]["recent_transcripts"] = [
            f"[{chunk.timestamp.isoformat() if chunk.timestamp else ''}] {chunk.speaker or 'agent'}: {chunk.chunk_text}"
            for chunk in chunks
        ]

        detection_res = await db.execute(
            select(DesktopFraudDetection, DesktopFraudRule.phrase)
            .join(DesktopFraudRule, DesktopFraudDetection.rule_id == DesktopFraudRule.id)
            .where(DesktopFraudDetection.session_id == s.session_id)
            .order_by(desc(DesktopFraudDetection.detected_at))
            .limit(20)
        )
        agents[-1]["fraud_detections"] = [
            _fraud_detection_dict(detection, phrase)
            for detection, phrase in detection_res.all()
        ]

    if seen_users:
        await db.commit()

    return agents


# ─── WebSocket real-time admin monitor ───────────────────────────────────────

@router.websocket("/ws/monitor")
async def desktop_monitor_ws(websocket: WebSocket, token: str = Query(...)):
    """Admin WebSocket. Requires admin JWT as ?token=<jwt> query param."""
    # Validate admin token manually (no Depends in WebSocket)
    from jose import JWTError, jwt
    from config import get_settings
    settings = get_settings()
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        role = payload.get("role")
        if role not in ("admin", "manager"):
            await websocket.close(code=4003)
            return
    except JWTError:
        await websocket.close(code=4001)
        return

    await _manager.connect(websocket)
    try:
        # The admin UI also polls /live-agents for snapshots; WebSocket carries live events.
        await websocket.send_json({"event": "snapshot", "agents": []})

        # Keep alive — wait for client to disconnect
        while True:
            await asyncio.sleep(30)
            await websocket.send_json({"event": "ping"})
    except WebSocketDisconnect:
        pass
    finally:
        _manager.disconnect(websocket)
