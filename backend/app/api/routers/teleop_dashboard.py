"""
teleop_dashboard.py — Téléopérateur performance analytics for Admin & Manager.

All endpoints require staff auth (admin OR manager).

GET  /api/staff/teleoperateurs            — ranked list with aggregated scores + filters
GET  /api/staff/teleoperateurs/{user_id}  — one téléopérateur's aggregated profile
GET  /api/staff/teleoperateurs/{user_id}/analyses — all analyses for a user + filters
GET  /api/staff/teleoperateurs/export/finetuning  — JSONL download for fine-tuning
"""
from __future__ import annotations

import io
import json
from datetime import datetime, timezone, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, asc, func, select, and_
from sqlalchemy.ext.asyncio import AsyncSession

from auth import get_current_staff
from database import Admin, AgentChatSession, User, VoiceAnalysis, VoiceSample, get_db
from app.services.serializers import analysis_dict

router = APIRouter(prefix="/api/staff/teleoperateurs", tags=["teleop-dashboard"])

# ─── helpers ──────────────────────────────────────────────────────────────────

def _utc_now():
    return datetime.now(timezone.utc)


def _user_summary(row) -> dict:
    """Flatten a grouped query row into a dict for the ranked list."""
    user, total, avg_overall, avg_clarity, avg_pace, avg_cc, best, last_at = row
    return {
        "id":              str(user.id),
        "first_name":      user.first_name,
        "last_name":       user.last_name,
        "cin":             user.cin,
        "email":           user.email,
        "job_title":       user.job_title or "",
        "image_url":       user.image_url,
        "total_analyses":  int(total or 0),
        "avg_overall":     round(float(avg_overall), 1) if avg_overall else None,
        "avg_clarity":     round(float(avg_clarity),  1) if avg_clarity  else None,
        "avg_pace":        round(float(avg_pace),      1) if avg_pace     else None,
        "avg_call_center": round(float(avg_cc),        1) if avg_cc       else None,
        "best_score":      round(float(best),          1) if best         else None,
        "last_analyzed":   last_at.isoformat() if last_at else None,
    }


_SORT_COLS = {
    "avg_overall":     "avg_overall",
    "avg_clarity":     "avg_clarity",
    "avg_pace":        "avg_pace",
    "avg_call_center": "avg_call_center",
    "best_score":      "best_score",
    "total_analyses":  "total_analyses",
    "last_analyzed":   "last_analyzed",
    "name":            "name",
}


# ─── endpoints ────────────────────────────────────────────────────────────────

@router.get("")
async def list_teleoperateurs(
    sort_by:       str   = Query("avg_overall", enum=list(_SORT_COLS)),
    order:         str   = Query("desc",        enum=["asc", "desc"]),
    min_score:     Optional[float] = Query(None, ge=0, le=100),
    max_score:     Optional[float] = Query(None, ge=0, le=100),
    min_call_center: Optional[float] = Query(None, ge=0, le=100, description="Min average call-center score"),
    date_from:     Optional[str]   = Query(None, description="ISO date, e.g. 2024-01-01"),
    date_to:       Optional[str]   = Query(None, description="ISO date, e.g. 2025-12-31"),
    has_analyses:  bool  = Query(False, description="Only return users with at least one analysis"),
    limit:         int   = Query(100, ge=1, le=500),
    offset:        int   = Query(0, ge=0),
    db:            AsyncSession = Depends(get_db),
    staff:         Admin = Depends(get_current_staff),
):
    # Base aggregation query
    analysis_filters = []
    if date_from:
        analysis_filters.append(VoiceAnalysis.analyzed_at >= datetime.fromisoformat(date_from))
    if date_to:
        analysis_filters.append(VoiceAnalysis.analyzed_at <= datetime.fromisoformat(date_to + "T23:59:59"))

    analysis_cond = and_(*analysis_filters) if analysis_filters else True

    stmt = (
        select(
            User,
            func.count(VoiceAnalysis.id).label("total_analyses"),
            func.avg(VoiceAnalysis.overall_score).label("avg_overall"),
            func.avg(VoiceAnalysis.clarity_score).label("avg_clarity"),
            func.avg(VoiceAnalysis.pace_score).label("avg_pace"),
            func.avg(VoiceAnalysis.call_center_score).label("avg_call_center"),
            func.max(VoiceAnalysis.overall_score).label("best_score"),
            func.max(VoiceAnalysis.analyzed_at).label("last_analyzed"),
        )
        .outerjoin(VoiceAnalysis, and_(VoiceAnalysis.user_id == User.id, analysis_cond))
        .where(User.role == "teleoperateur")
        .group_by(User.id)
    )

    # Post-aggregation filters
    if has_analyses:
        stmt = stmt.having(func.count(VoiceAnalysis.id) > 0)
    if min_score is not None:
        stmt = stmt.having(func.avg(VoiceAnalysis.overall_score) >= min_score)
    if max_score is not None:
        stmt = stmt.having(func.avg(VoiceAnalysis.overall_score) <= max_score)
    if min_call_center is not None:
        stmt = stmt.having(func.avg(VoiceAnalysis.call_center_score) >= min_call_center)

    # Sorting
    sort_expr_map = {
        "avg_overall":     func.avg(VoiceAnalysis.overall_score),
        "avg_clarity":     func.avg(VoiceAnalysis.clarity_score),
        "avg_pace":        func.avg(VoiceAnalysis.pace_score),
        "avg_call_center": func.avg(VoiceAnalysis.call_center_score),
        "best_score":      func.max(VoiceAnalysis.overall_score),
        "total_analyses":  func.count(VoiceAnalysis.id),
        "last_analyzed":   func.max(VoiceAnalysis.analyzed_at),
        "name":            User.last_name,
    }
    col = sort_expr_map.get(sort_by, func.avg(VoiceAnalysis.overall_score))
    stmt = stmt.order_by(asc(col) if order == "asc" else desc(col))
    stmt = stmt.limit(limit).offset(offset)

    result = await db.execute(stmt)
    rows = result.all()

    # Global stats for the header cards
    total_result = await db.execute(
        select(func.count(User.id)).where(User.role == "teleoperateur")
    )
    total_teleops = total_result.scalar() or 0

    active_cutoff = _utc_now() - timedelta(days=30)
    active_result = await db.execute(
        select(func.count(func.distinct(VoiceAnalysis.user_id)))
        .join(User, User.id == VoiceAnalysis.user_id)
        .where(User.role == "teleoperateur", VoiceAnalysis.analyzed_at >= active_cutoff)
    )
    active_count = active_result.scalar() or 0

    global_avg_result = await db.execute(
        select(func.avg(VoiceAnalysis.overall_score))
        .join(User, User.id == VoiceAnalysis.user_id)
        .where(User.role == "teleoperateur")
    )
    global_avg = global_avg_result.scalar()

    global_best_result = await db.execute(
        select(func.max(VoiceAnalysis.overall_score))
        .join(User, User.id == VoiceAnalysis.user_id)
        .where(User.role == "teleoperateur")
    )
    global_best = global_best_result.scalar()

    return {
        "stats": {
            "total": total_teleops,
            "active_30d": active_count,
            "global_avg": round(float(global_avg), 1) if global_avg else None,
            "global_best": round(float(global_best), 1) if global_best else None,
        },
        "teleoperateurs": [_user_summary(r) for r in rows],
    }


@router.get("/export/finetuning")
async def export_finetuning(
    db:    AsyncSession = Depends(get_db),
    staff: Admin = Depends(get_current_staff),
):
    """
    Download JSONL file in OpenAI fine-tuning chat format.
    Each line = one analysis (transcription → coaching feedback).
    """
    result = await db.execute(
        select(VoiceAnalysis, User)
        .join(User, User.id == VoiceAnalysis.user_id)
        .where(User.role == "teleoperateur", VoiceAnalysis.transcription != None, VoiceAnalysis.transcription != "")
        .order_by(desc(VoiceAnalysis.analyzed_at))
        .limit(5000)
    )
    rows = result.all()

    def _recs_text(analysis: VoiceAnalysis) -> str:
        recs = analysis.recommendations
        if not recs:
            return "No specific recommendations."
        items = recs if isinstance(recs, list) else recs.get("items", [])
        lines = []
        for item in items[:6]:
            if isinstance(item, dict):
                lines.append(f"- [{item.get('severity','').upper()}] {item.get('title','')}: {item.get('description','')}")
            else:
                lines.append(f"- {item}")
        return "\n".join(lines) if lines else "No specific recommendations."

    def _score_block(a: VoiceAnalysis) -> str:
        return (
            f"Overall: {a.overall_score:.1f}% | Clarity: {a.clarity_score:.1f}% | "
            f"Pace: {a.pace_score:.1f}% | Emotion: {a.emotion_score:.1f}% | "
            f"Call Center: {a.call_center_score:.1f}% | Fatigue: {a.fatigue_score:.1f}%"
        )

    buf = io.StringIO()
    for analysis, user in rows:
        record = {
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are an expert voice coach evaluating a téléopérateur's call recording. "
                        "Based on the transcription and acoustic analysis, provide structured coaching feedback."
                    ),
                },
                {
                    "role": "user",
                    "content": (
                        f"Agent: {user.first_name} {user.last_name}\n"
                        f"Transcription:\n{analysis.transcription}\n\n"
                        f"Duration: {analysis.word_count or 0} words | "
                        f"Speech rate: {int(analysis.speech_rate or 0)} wpm | "
                        f"Hesitations: {analysis.hesitation_count or 0} | "
                        f"Pauses: {analysis.pause_count or 0} | "
                        f"Detected emotion: {analysis.emotion or 'unknown'}"
                    ),
                },
                {
                    "role": "assistant",
                    "content": (
                        f"## Voice Analysis Report\n\n"
                        f"**Scores:** {_score_block(analysis)}\n\n"
                        f"**Emotion detected:** {analysis.emotion or 'unknown'} "
                        f"(confidence: {(analysis.emotion_confidence or 0):.0%})\n\n"
                        f"**Coaching recommendations:**\n{_recs_text(analysis)}"
                    ),
                },
            ],
            "metadata": {
                "analysis_id": str(analysis.id),
                "user_id": str(user.id),
                "analyzed_at": analysis.analyzed_at.isoformat() if analysis.analyzed_at else None,
                "overall_score": analysis.overall_score,
            },
        }
        buf.write(json.dumps(record, ensure_ascii=False) + "\n")

    buf.seek(0)
    filename = f"voicescore_finetuning_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}.jsonl"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="application/x-ndjson",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


_AGENT_FT_SYSTEM = (
    "You are Alex, a professional AI teleoperator for Apex Services customer support. "
    "Be polite, concise, and professional. Keep answers short. Never reveal you are an AI unless asked. "
    "Reply with plain text only."
)


def _cluster_agent_sessions(messages: list[AgentChatSession], gap_seconds: int = 45 * 60):
    """Split ordered messages into conversation buckets (same user, time gap threshold)."""
    if not messages:
        return
    bucket: list[AgentChatSession] = []
    last_ts = None
    cur_uid = None
    for m in messages:
        if cur_uid is not None and m.user_id != cur_uid:
            if len(bucket) >= 2:
                yield list(bucket)
            bucket = []
            last_ts = None
        if last_ts is not None and (m.created_at - last_ts).total_seconds() > gap_seconds:
            if len(bucket) >= 2:
                yield list(bucket)
            bucket = []
        bucket.append(m)
        last_ts = m.created_at
        cur_uid = m.user_id
    if len(bucket) >= 2:
        yield bucket


@router.get("/export/agent-finetuning")
async def export_agent_finetuning(
    db:    AsyncSession = Depends(get_db),
    staff: Admin = Depends(get_current_staff),
):
    """
    JSONL export for fine-tuning on RAG agent dialogs (téléopérateur accounts only).
    Each line is one clustered session: system + chronological user/assistant turns.
    """
    result = await db.execute(
        select(AgentChatSession)
        .join(User, User.id == AgentChatSession.user_id)
        .where(User.role == "teleoperateur")
        .order_by(AgentChatSession.user_id, AgentChatSession.created_at)
        .limit(20000)
    )
    rows = result.scalars().all()

    buf = io.StringIO()
    for bucket in _cluster_agent_sessions(list(rows)):
        msgs_payload = [{"role": "system", "content": _AGENT_FT_SYSTEM}]
        for m in bucket:
            if m.role not in ("user", "assistant"):
                continue
            msgs_payload.append({"role": m.role, "content": m.content})
        if len(msgs_payload) < 3:
            continue
        uid = str(bucket[0].user_id)
        record = {
            "messages": msgs_payload,
            "metadata": {
                "user_id": uid,
                "session_start": bucket[0].created_at.isoformat() if bucket[0].created_at else None,
                "turns": len(bucket),
            },
        }
        buf.write(json.dumps(record, ensure_ascii=False) + "\n")

    buf.seek(0)
    filename = f"voicescore_agent_finetuning_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}.jsonl"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="application/x-ndjson",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{user_id}/analyses")
async def get_user_analyses(
    user_id:   str,
    date_from: Optional[str]   = Query(None),
    date_to:   Optional[str]   = Query(None),
    sort_by:   str             = Query(
        "analyzed_at",
        enum=["analyzed_at", "overall_score", "call_center_score", "emotion_score", "clarity_score"],
    ),
    order:     str             = Query("desc",        enum=["asc", "desc"]),
    limit:     int             = Query(50, ge=1, le=200),
    offset:    int             = Query(0, ge=0),
    db:        AsyncSession    = Depends(get_db),
    staff:     Admin           = Depends(get_current_staff),
):
    import uuid as _uuid
    uid = _uuid.UUID(user_id)

    filters = [VoiceAnalysis.user_id == uid]
    if date_from:
        filters.append(VoiceAnalysis.analyzed_at >= datetime.fromisoformat(date_from))
    if date_to:
        filters.append(VoiceAnalysis.analyzed_at <= datetime.fromisoformat(date_to + "T23:59:59"))

    col_map = {
        "analyzed_at":       VoiceAnalysis.analyzed_at,
        "overall_score":     VoiceAnalysis.overall_score,
        "call_center_score": VoiceAnalysis.call_center_score,
        "emotion_score":     VoiceAnalysis.emotion_score,
        "clarity_score":     VoiceAnalysis.clarity_score,
    }
    col = col_map.get(sort_by, VoiceAnalysis.analyzed_at)
    dir_fn = asc if order == "asc" else desc

    stmt = (
        select(VoiceAnalysis, VoiceSample)
        .join(VoiceSample, VoiceAnalysis.sample_id == VoiceSample.id)
        .where(*filters)
        .order_by(dir_fn(col))
        .limit(limit).offset(offset)
    )
    result = await db.execute(stmt)

    # User profile
    user_result = await db.execute(select(User).where(User.id == uid))
    user = user_result.scalar_one_or_none()
    if not user or user.role != "teleoperateur":
        raise HTTPException(404, "Téléopérateur not found")

    return {
        "user": {
            "id": str(user.id),
            "first_name": user.first_name,
            "last_name": user.last_name,
            "cin": user.cin,
            "email": user.email,
            "job_title": user.job_title,
            "image_url": user.image_url,
        } if user else None,
        "analyses": [analysis_dict(a, s.filename) for a, s in result.all()],
    }


@router.get("/{user_id}")
async def get_user_profile(
    user_id: str,
    db:      AsyncSession = Depends(get_db),
    staff:   Admin = Depends(get_current_staff),
):
    import uuid as _uuid
    uid = _uuid.UUID(user_id)

    agg_result = await db.execute(
        select(
            User,
            func.count(VoiceAnalysis.id).label("total"),
            func.avg(VoiceAnalysis.overall_score).label("avg_overall"),
            func.avg(VoiceAnalysis.clarity_score).label("avg_clarity"),
            func.avg(VoiceAnalysis.pace_score).label("avg_pace"),
            func.avg(VoiceAnalysis.call_center_score).label("avg_cc"),
            func.max(VoiceAnalysis.overall_score).label("best"),
            func.max(VoiceAnalysis.analyzed_at).label("last_at"),
        )
        .outerjoin(VoiceAnalysis, VoiceAnalysis.user_id == User.id)
        .where(User.id == uid)
        .group_by(User.id)
    )
    row = agg_result.one_or_none()
    if not row:
        raise HTTPException(404, "User not found")

    user, total, avg_o, avg_c, avg_p, avg_cc, best, last_at = row
    if user.role != "teleoperateur":
        raise HTTPException(404, "Téléopérateur not found")

    # Score over time (last 20)
    trend_result = await db.execute(
        select(VoiceAnalysis.analyzed_at, VoiceAnalysis.overall_score, VoiceAnalysis.call_center_score)
        .where(VoiceAnalysis.user_id == uid)
        .order_by(desc(VoiceAnalysis.analyzed_at))
        .limit(20)
    )
    trend_rows = list(reversed(trend_result.all()))
    trend = [
        {"date": r[0].isoformat(), "overall": r[1], "call_center": r[2]}
        for r in trend_rows
    ]

    return {
        **_user_summary((user, total, avg_o, avg_c, avg_p, avg_cc, best, last_at)),
        "trend": trend,
    }
