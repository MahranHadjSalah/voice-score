"""
staff_voice.py — Voice upload and analysis for admin / manager staff members.

Uses StaffVoiceSample + StaffVoiceAnalysis so the existing user tables
are never touched. Coaching (which needs XP, streaks, progress) stays
exclusive to téléopérateurs.

Endpoints (all require admin or manager token):
  POST /api/staff/voice/upload    — upload audio, run full analysis
  GET  /api/staff/voice/analyses  — list own analyses (newest first)
  GET  /api/staff/voice/analyses/{id} — single analysis detail
"""

from __future__ import annotations

import asyncio
import traceback
import uuid
from pathlib import Path

import aiofiles
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import get_current_staff
from database import Admin, StaffVoiceAnalysis, StaffVoiceSample, get_db
from app.services.media import (
    ALLOWED_AUDIO_EXTENSIONS,
    FEATURES_EXCLUDE,
    MAX_AUDIO_BYTES,
    UPLOAD_DIR,
    settings,
    voice_analyzer,
)
from app.services.serializers import analysis_dict

router = APIRouter(prefix="/api/staff/voice", tags=["staff-voice"])


def _staff_analysis_dict(analysis: StaffVoiceAnalysis, filename: str | None = None) -> dict:
    """Same shape as analysis_dict() but for StaffVoiceAnalysis."""
    emotion_str = analysis.emotion or ""
    emotion_key = emotion_str.lower().split("/")[0].split(" ")[0] if emotion_str else None
    return {
        "id": str(analysis.id),
        "sample_id": str(analysis.sample_id),
        "filename": filename,
        "transcription": analysis.transcription,
        "emotion": {
            "emotion": emotion_str,
            "emotion_key": emotion_key,
            "confidence": analysis.emotion_confidence,
        },
        "pitch_mean": analysis.pitch_mean,
        "pitch_stability": analysis.pitch_stability,
        "pitch_variation": analysis.pitch_variation,
        "spectral_clarity": analysis.spectral_clarity,
        "sibilance_level": analysis.sibilance_level,
        "average_volume": analysis.average_volume,
        "energy_level": analysis.energy_level,
        "dynamic_range": analysis.dynamic_range,
        "accent_score": analysis.accent_score,
        "speech_regularity": analysis.speech_regularity,
        "word_count": analysis.word_count,
        "speech_rate": analysis.speech_rate,
        "pause_count": analysis.pause_count,
        "hesitation_count": analysis.hesitation_count,
        "overall_score": analysis.overall_score,
        "clarity_score": analysis.clarity_score,
        "pace_score": analysis.pace_score,
        "emotion_score": analysis.emotion_score,
        "fatigue_score": analysis.fatigue_score,
        "neutrality_score": analysis.neutrality_score,
        "call_center_score": analysis.call_center_score,
        "recommendations": analysis.recommendations,
        "dsp_config": analysis.dsp_config,
        "analyzed_at": analysis.analyzed_at.isoformat() if analysis.analyzed_at else None,
    }


@router.post("/upload")
async def staff_upload_and_analyze(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    staff: Admin = Depends(get_current_staff),
):
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(400, f"Unsupported format '{ext}'. Allowed: {ALLOWED_AUDIO_EXTENSIONS}")

    content = await file.read()
    if len(content) > MAX_AUDIO_BYTES:
        raise HTTPException(
            413,
            f"File too large ({len(content) // 1024 // 1024} MB). Max is {settings.MAX_FILE_SIZE_MB} MB.",
        )

    sample_dir = UPLOAD_DIR / "staff" / str(staff.id)
    sample_dir.mkdir(parents=True, exist_ok=True)
    file_path = (sample_dir / f"{uuid.uuid4()}{ext}").resolve()

    async with aiofiles.open(file_path, "wb") as handle:
        await handle.write(content)

    sample = StaffVoiceSample(
        staff_id=staff.id,
        filename=file.filename,
        file_path=str(file_path),
        file_size=len(content),
    )
    db.add(sample)
    await db.commit()
    await db.refresh(sample)

    try:
        result_data: dict = await asyncio.to_thread(voice_analyzer.analyze, str(file_path))
        features: dict = result_data["features"]
        scores: dict = result_data["scores"]
        emotion_data = result_data.get("emotion", {})

        sample.duration_seconds = result_data["duration_seconds"]
        sample.sample_rate = result_data["sample_rate"]

        db_features = {k: v for k, v in features.items() if k not in FEATURES_EXCLUDE}
        extended_recs = {
            "items": result_data["recommendations"],
            "words": result_data.get("words", []),
            "stop_times": result_data.get("stop_times", []),
            "all_emotions": emotion_data.get("all_emotions", {}),
        }

        analysis = StaffVoiceAnalysis(
            sample_id=sample.id,
            staff_id=staff.id,
            transcription=result_data.get("transcription", ""),
            emotion=emotion_data.get("emotion"),
            emotion_confidence=emotion_data.get("confidence"),
            **db_features,
            **scores,
            recommendations=extended_recs,
            dsp_config=result_data["dsp_config"],
        )
        db.add(analysis)
        await db.commit()
        await db.refresh(analysis)

        return {
            "sample": {
                "id": str(sample.id),
                "filename": sample.filename,
                "duration_seconds": sample.duration_seconds,
            },
            "analysis": {
                **_staff_analysis_dict(analysis, sample.filename),
                "words": result_data.get("words", []),
                "stop_times": result_data.get("stop_times", []),
                "all_emotions": emotion_data.get("all_emotions", {}),
            },
        }
    except Exception as exc:
        traceback.print_exc()
        return {
            "sample": {"id": str(sample.id), "filename": sample.filename},
            "error": str(exc),
        }


@router.get("/analyses")
async def list_staff_analyses(
    db: AsyncSession = Depends(get_db),
    staff: Admin = Depends(get_current_staff),
):
    result = await db.execute(
        select(StaffVoiceAnalysis, StaffVoiceSample)
        .join(StaffVoiceSample, StaffVoiceAnalysis.sample_id == StaffVoiceSample.id)
        .where(StaffVoiceAnalysis.staff_id == staff.id)
        .order_by(desc(StaffVoiceAnalysis.analyzed_at))
    )
    return [
        _staff_analysis_dict(analysis, sample.filename)
        for analysis, sample in result.all()
    ]


@router.get("/analyses/{analysis_id}")
async def get_staff_analysis(
    analysis_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    staff: Admin = Depends(get_current_staff),
):
    result = await db.execute(
        select(StaffVoiceAnalysis, StaffVoiceSample)
        .join(StaffVoiceSample, StaffVoiceAnalysis.sample_id == StaffVoiceSample.id)
        .where(
            StaffVoiceAnalysis.id == analysis_id,
            StaffVoiceAnalysis.staff_id == staff.id,
        )
    )
    row = result.one_or_none()
    if not row:
        raise HTTPException(404, "Analysis not found")

    analysis, sample = row
    recs = analysis.recommendations or {}
    return {
        **_staff_analysis_dict(analysis, sample.filename),
        "words": recs.get("words", []),
        "stop_times": recs.get("stop_times", []),
        "all_emotions": recs.get("all_emotions", {}),
    }
