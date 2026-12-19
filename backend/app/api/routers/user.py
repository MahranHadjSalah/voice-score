import asyncio
import json
import traceback
import uuid
from datetime import timedelta
from pathlib import Path
from typing import Optional

import aiofiles
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy import desc, func, select, asc
from sqlalchemy.ext.asyncio import AsyncSession

from auth import get_current_user
from database import (
    CoachingExercise,
    CoachingSession,
    DesktopSession,
    LiveCallTranscript,
    UsageHistory,
    User,
    UserCoachingProgress,
    VoiceAnalysis,
    VoiceProfile,
    VoiceSample,
    ClientDirectMessage,
    ClientProfile,
    get_db,
)

from app.schemas import CoachingCompleteRequest, ProfileCreate
from app.services.coaching import (
    build_coaching_feedback,
    build_coaching_recommendations,
    compute_daily_streak,
    derive_coaching_score,
    get_or_create_coaching_progress,
    utc_now,
)
from app.services.live_coaching import (
    get_live_coaching_scenario,
    list_live_coaching_scenarios,
    live_coach_engine_status,
    request_live_coaching_turn,
    summarize_turn_analysis,
    synthesize_live_tts,
    transcribe_live_audio,
)
from app.services.media import (
    ALLOWED_AUDIO_EXTENSIONS,
    FEATURES_EXCLUDE,
    MAX_AUDIO_BYTES,
    UPLOAD_DIR,
    save_image,
    settings,
    voice_analyzer,
)
from app.services.serializers import (
    analysis_dict,
    coaching_exercise_dict,
    coaching_progress_dict,
    coaching_session_dict,
    user_dict,
)

router = APIRouter(prefix="/api/user", tags=["user"])


def _analysis_summary(analysis: Optional[VoiceAnalysis]) -> Optional[dict]:
    if not analysis:
        return None
    return {
        "overall_score": analysis.overall_score,
        "clarity_score": analysis.clarity_score,
        "speech_rate": analysis.speech_rate,
        "hesitation_count": analysis.hesitation_count,
        "pause_count": analysis.pause_count,
        "pitch_stability": analysis.pitch_stability,
        "call_center_score": analysis.call_center_score,
        "neutrality_score": analysis.neutrality_score,
        "emotion": analysis.emotion,
        "analyzed_at": analysis.analyzed_at.isoformat() if analysis.analyzed_at else None,
    }


async def _recommended_exercises_payload(
    db: AsyncSession,
    current_user: User,
    *,
    latest_analysis: Optional[VoiceAnalysis] = None,
) -> list[dict]:
    if latest_analysis is None:
        latest_analysis = await db.scalar(
            select(VoiceAnalysis)
            .where(VoiceAnalysis.user_id == current_user.id)
            .order_by(desc(VoiceAnalysis.analyzed_at))
            .limit(1)
        )

    exercise_result = await db.execute(
        select(CoachingExercise)
        .where(CoachingExercise.is_active == True)
        .order_by(CoachingExercise.sort_order)
    )
    exercises = exercise_result.scalars().all()

    progress_result = await db.execute(
        select(UserCoachingProgress).where(UserCoachingProgress.user_id == current_user.id)
    )
    progress_map = {progress.exercise_id: progress for progress in progress_result.scalars().all()}
    recommendation_map = build_coaching_recommendations(latest_analysis)

    recommended = [
        coaching_exercise_dict(
            exercise,
            progress_map.get(exercise.id),
            recommendation_map.get(exercise.slug),
        )
        for exercise in exercises
        if recommendation_map.get(exercise.slug)
    ]
    return recommended[:3]


@router.get("/me")
async def get_me(current_user: User = Depends(get_current_user)):
    return user_dict(current_user)


@router.get("/analyses")
async def get_my_analyses(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(VoiceAnalysis, VoiceSample)
        .join(VoiceSample, VoiceAnalysis.sample_id == VoiceSample.id)
        .where(VoiceAnalysis.user_id == current_user.id)
        .order_by(desc(VoiceAnalysis.analyzed_at))
    )
    return [analysis_dict(analysis, sample.filename) for analysis, sample in result.all()]


@router.get("/dashboard-summary")
async def get_dashboard_summary(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Single payload for the téléop web dashboard: recent analyses plus Voice Mixer desktop activity.
    """
    result = await db.execute(
        select(VoiceAnalysis, VoiceSample)
        .join(VoiceSample, VoiceAnalysis.sample_id == VoiceSample.id)
        .where(VoiceAnalysis.user_id == current_user.id)
        .order_by(desc(VoiceAnalysis.analyzed_at))
        .limit(50),
    )
    analyses = [analysis_dict(analysis, sample.filename) for analysis, sample in result.all()]

    desktop_payload: Optional[dict] = None
    session = await db.scalar(
        select(DesktopSession)
        .where(DesktopSession.user_id == current_user.id)
        .order_by(desc(DesktopSession.started_at))
        .limit(1),
    )
    if session:
        chunk_count = (
            await db.scalar(
                select(func.count(LiveCallTranscript.id)).where(
                    LiveCallTranscript.user_id == current_user.id,
                    LiveCallTranscript.session_id == session.session_id,
                ),
            )
            or 0
        )
        last_chunk = await db.scalar(
            select(LiveCallTranscript)
            .where(
                LiveCallTranscript.user_id == current_user.id,
                LiveCallTranscript.session_id == session.session_id,
            )
            .order_by(desc(LiveCallTranscript.chunk_index))
            .limit(1),
        )
        snippet = None
        if last_chunk and last_chunk.chunk_text:
            t = last_chunk.chunk_text.strip()
            snippet = t if len(t) <= 200 else t[:200] + "…"

        desktop_payload = {
            "session_id": session.session_id,
            "machine_name": session.machine_name,
            "machine_id": session.machine_id,
            "status": session.status,
            "is_active": session.is_active,
            "last_ping": session.last_ping.isoformat() if session.last_ping else None,
            "started_at": session.started_at.isoformat() if session.started_at else None,
            "transcript_chunks": int(chunk_count),
            "last_transcript_snippet": snippet,
        }

    return {"analyses": analyses, "desktop": desktop_payload}


@router.get("/profiles")
async def get_my_profiles(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(VoiceProfile)
        .where(VoiceProfile.user_id == current_user.id)
        .order_by(desc(VoiceProfile.created_at))
    )
    return [
        {
            "id": str(profile.id),
            "name": profile.name,
            "description": profile.description,
            "created_at": profile.created_at.isoformat(),
        }
        for profile in result.scalars().all()
    ]


@router.post("/profiles")
async def create_my_profile(
    data: ProfileCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    profile = VoiceProfile(
        user_id=current_user.id,
        name=data.name,
        description=data.description,
    )
    db.add(profile)
    await db.commit()
    await db.refresh(profile)
    return {
        "id": str(profile.id),
        "name": profile.name,
        "description": profile.description,
        "created_at": profile.created_at.isoformat(),
    }


@router.post("/upload")
async def upload_and_analyze(
    profile_id: Optional[str] = Form(None),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(400, f"Unsupported format '{ext}'. Allowed: {ALLOWED_AUDIO_EXTENSIONS}")

    content = await file.read()
    if len(content) > MAX_AUDIO_BYTES:
        raise HTTPException(
            413,
            f"File too large ({len(content)//1024//1024} MB). Max is {settings.MAX_FILE_SIZE_MB} MB.",
        )

    sample_dir = UPLOAD_DIR / "audio" / str(current_user.id)
    sample_dir.mkdir(parents=True, exist_ok=True)
    file_path = (sample_dir / f"{uuid.uuid4()}{ext}").resolve()

    async with aiofiles.open(file_path, "wb") as handle:
        await handle.write(content)

    profile_uuid = uuid.UUID(profile_id) if profile_id and profile_id not in ("null", "") else None
    sample = VoiceSample(
        user_id=current_user.id,
        profile_id=profile_uuid,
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

        db_features = {key: value for key, value in features.items() if key not in FEATURES_EXCLUDE}
        extended_recs = {
            "items": result_data["recommendations"],
            "words": result_data.get("words", []),
            "stop_times": result_data.get("stop_times", []),
            "all_emotions": emotion_data.get("all_emotions", {}),
        }

        analysis = VoiceAnalysis(
            sample_id=sample.id,
            user_id=current_user.id,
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

        db.add(
            UsageHistory(
                user_id=current_user.id,
                action="voice_analyzed",
                details={
                    "sample_id": str(sample.id),
                    "overall_score": scores["overall_score"],
                    "emotion": emotion_data.get("emotion"),
                },
            )
        )
        await db.commit()

        return {
            "sample": {
                "id": str(sample.id),
                "filename": sample.filename,
                "duration_seconds": sample.duration_seconds,
            },
            "analysis": {
                **analysis_dict(analysis, sample.filename),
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


@router.get("/coaching/overview")
async def get_coaching_overview(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise_result = await db.execute(
        select(CoachingExercise)
        .where(CoachingExercise.is_active == True)
        .order_by(CoachingExercise.sort_order)
    )
    exercises = exercise_result.scalars().all()

    progress_result = await db.execute(
        select(UserCoachingProgress).where(UserCoachingProgress.user_id == current_user.id)
    )
    progress_map = {progress.exercise_id: progress for progress in progress_result.scalars().all()}

    latest_analysis = await db.scalar(
        select(VoiceAnalysis)
        .where(VoiceAnalysis.user_id == current_user.id)
        .order_by(desc(VoiceAnalysis.analyzed_at))
        .limit(1)
    )
    recommendation_map = build_coaching_recommendations(latest_analysis)

    serialized_exercises = [
        coaching_exercise_dict(
            exercise,
            progress_map.get(exercise.id),
            recommendation_map.get(exercise.slug),
        )
        for exercise in exercises
    ]
    recommended_exercises = [exercise for exercise in serialized_exercises if exercise["recommended"]][:3]

    session_result = await db.execute(
        select(CoachingSession, CoachingExercise)
        .join(CoachingExercise, CoachingSession.exercise_id == CoachingExercise.id)
        .where(CoachingSession.user_id == current_user.id)
        .order_by(desc(CoachingSession.completed_at))
        .limit(8)
    )
    recent_sessions = [
        coaching_session_dict(session, exercise)
        for session, exercise in session_result.all()
    ]

    all_sessions_result = await db.execute(
        select(CoachingSession)
        .where(CoachingSession.user_id == current_user.id)
        .order_by(desc(CoachingSession.completed_at))
    )
    all_sessions = all_sessions_result.scalars().all()

    total_xp = sum(progress.total_xp_earned for progress in progress_map.values())
    mastered_count = sum(1 for progress in progress_map.values() if progress.status == "mastered")
    in_progress_count = sum(1 for progress in progress_map.values() if progress.status == "in_progress")

    return {
        "summary": {
            "total_xp": total_xp,
            "active_streak": compute_daily_streak(all_sessions),
            "completed_sessions": len(all_sessions),
            "mastered_exercises": mastered_count,
            "in_progress_exercises": in_progress_count,
            "recommended_count": len(recommended_exercises),
        },
        "recommended_exercises": recommended_exercises,
        "exercises": serialized_exercises,
        "recent_sessions": recent_sessions,
        "latest_analysis": _analysis_summary(latest_analysis),
    }


@router.post("/coaching/exercises/{exercise_id}/start")
async def start_coaching_exercise(
    exercise_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = await db.scalar(
        select(CoachingExercise).where(
            CoachingExercise.id == exercise_id,
            CoachingExercise.is_active == True,
        )
    )
    if not exercise:
        raise HTTPException(404, "Exercise not found")

    progress = await get_or_create_coaching_progress(db, current_user.id, exercise.id)
    progress.times_started += 1
    progress.last_started_at = utc_now()
    if progress.status == "available":
        progress.status = "in_progress"

    db.add(
        UsageHistory(
            user_id=current_user.id,
            action="coaching_started",
            details={"exercise_id": str(exercise.id), "exercise_slug": exercise.slug},
        )
    )
    await db.commit()
    await db.refresh(progress)

    return {
        "exercise": coaching_exercise_dict(exercise, progress),
        "message": f"Exercise '{exercise.title}' started",
    }


@router.post("/coaching/exercises/{exercise_id}/complete")
async def complete_coaching_exercise(
    exercise_id: uuid.UUID,
    payload: CoachingCompleteRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = await db.scalar(
        select(CoachingExercise).where(
            CoachingExercise.id == exercise_id,
            CoachingExercise.is_active == True,
        )
    )
    if not exercise:
        raise HTTPException(404, "Exercise not found")

    progress = await get_or_create_coaching_progress(db, current_user.id, exercise.id)

    if payload.source_analysis_id:
        analysis = await db.scalar(
            select(VoiceAnalysis).where(
                VoiceAnalysis.id == payload.source_analysis_id,
                VoiceAnalysis.user_id == current_user.id,
            )
        )
        if analysis is None:
            raise HTTPException(404, "Referenced analysis not found")
    else:
        analysis = await db.scalar(
            select(VoiceAnalysis)
            .where(VoiceAnalysis.user_id == current_user.id)
            .order_by(desc(VoiceAnalysis.analyzed_at))
            .limit(1)
        )

    raw_score = payload.score if payload.score is not None else derive_coaching_score(exercise, analysis)
    score = round(max(0.0, min(100.0, raw_score)), 1)
    xp_earned = exercise.xp_reward + (10 if score >= 90 else 5 if score >= 80 else 0)

    now = utc_now()
    if progress.last_completed_at and progress.last_completed_at.date() == now.date():
        streak = progress.current_streak or 1
    elif progress.last_completed_at and progress.last_completed_at.date() == now.date() - timedelta(days=1):
        streak = (progress.current_streak or 0) + 1
    else:
        streak = 1

    progress.times_started = max(progress.times_started, 1)
    progress.times_completed += 1
    progress.best_score = max(progress.best_score or 0.0, score)
    progress.total_xp_earned += xp_earned
    progress.current_streak = streak
    progress.last_completed_at = now
    progress.status = "mastered" if progress.times_completed >= 2 and (progress.best_score or 0) >= 85 else "in_progress"

    feedback = build_coaching_feedback(exercise, score, analysis)
    session = CoachingSession(
        user_id=current_user.id,
        exercise_id=exercise.id,
        analysis_id=analysis.id if analysis else None,
        score=score,
        xp_earned=xp_earned,
        notes=payload.notes,
        feedback=feedback,
    )
    db.add(session)
    db.add(
        UsageHistory(
            user_id=current_user.id,
            action="coaching_completed",
            details={
                "exercise_id": str(exercise.id),
                "exercise_slug": exercise.slug,
                "score": score,
                "xp_earned": xp_earned,
            },
        )
    )
    await db.commit()
    await db.refresh(progress)
    await db.refresh(session)

    return {
        "exercise": coaching_exercise_dict(exercise, progress),
        "progress": coaching_progress_dict(progress),
        "session": coaching_session_dict(session, exercise),
    }


@router.get("/coaching/live/bootstrap")
async def get_live_coaching_bootstrap(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    latest_analysis = await db.scalar(
        select(VoiceAnalysis)
        .where(VoiceAnalysis.user_id == current_user.id)
        .order_by(desc(VoiceAnalysis.analyzed_at))
        .limit(1)
    )
    recommended_exercises = await _recommended_exercises_payload(
        db,
        current_user,
        latest_analysis=latest_analysis,
    )
    return {
        "engine": live_coach_engine_status(),
        "modes": [
            {
                "slug": "guided",
                "title": "Guided Coaching",
                "description": "The AI coach listens, speaks back, and gives one practical correction at a time.",
            },
            {
                "slug": "simulation",
                "title": "Call Simulation",
                "description": "The AI plays the caller while still giving short coaching notes after each turn.",
            },
        ],
        "scenarios": list_live_coaching_scenarios(),
        "latest_analysis": _analysis_summary(latest_analysis),
        "recommended_exercises": recommended_exercises,
        "default_scenario": get_live_coaching_scenario(None)["slug"],
    }


@router.post("/coaching/live/respond")
async def coaching_live_respond(
    mode: str = Form("guided"),
    scenario_slug: str = Form("billing-escalation"),
    history_json: str = Form("[]"),
    text_input: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if mode not in {"guided", "simulation"}:
        raise HTTPException(400, "mode must be 'guided' or 'simulation'")

    try:
        history = json.loads(history_json or "[]")
        if not isinstance(history, list):
            raise ValueError("history must be a list")
    except Exception as exc:
        raise HTTPException(400, f"Invalid history_json: {exc}") from exc

    transcript = (text_input or "").strip()
    turn_result_data = None

    if file is not None:
        ext = Path(file.filename or "recording.webm").suffix.lower() or ".webm"
        if ext not in ALLOWED_AUDIO_EXTENSIONS:
            raise HTTPException(400, f"Unsupported format '{ext}'. Allowed: {ALLOWED_AUDIO_EXTENSIONS}")

        content = await file.read()
        if len(content) > MAX_AUDIO_BYTES:
            raise HTTPException(
                413,
                f"File too large ({len(content)//1024//1024} MB). Max is {settings.MAX_FILE_SIZE_MB} MB.",
            )

        sample_dir = UPLOAD_DIR / "coaching-live" / str(current_user.id)
        sample_dir.mkdir(parents=True, exist_ok=True)
        file_path = (sample_dir / f"{uuid.uuid4()}{ext}").resolve()

        try:
            async with aiofiles.open(file_path, "wb") as handle:
                await handle.write(content)
            turn_result_data = await asyncio.to_thread(transcribe_live_audio, str(file_path))
            transcript = (turn_result_data.get("transcription") or transcript).strip()
        finally:
            try:
                file_path.unlink(missing_ok=True)
            except Exception:
                pass

    latest_analysis = await db.scalar(
        select(VoiceAnalysis)
        .where(VoiceAnalysis.user_id == current_user.id)
        .order_by(desc(VoiceAnalysis.analyzed_at))
        .limit(1)
    )
    recommended_exercises = await _recommended_exercises_payload(
        db,
        current_user,
        latest_analysis=latest_analysis,
    )
    turn_analysis = summarize_turn_analysis(turn_result_data)

    coach_turn = await asyncio.to_thread(
        request_live_coaching_turn,
        mode=mode,
        scenario_slug=scenario_slug,
        transcript=transcript,
        history=history,
        latest_analysis=_analysis_summary(latest_analysis),
        turn_analysis=turn_analysis,
        recommendations=recommended_exercises,
    )

    db.add(
        UsageHistory(
            user_id=current_user.id,
            action="live_coaching_turn",
            details={
                "mode": mode,
                "scenario": scenario_slug,
                "used_audio": file is not None,
                "transcript_chars": len(transcript),
            },
        )
    )
    await db.commit()

    return {
        "mode": mode,
        "scenario": coach_turn["scenario"],
        "user_transcript": transcript,
        "turn_analysis": turn_analysis,
        "assistant": {
            "spoken_reply": coach_turn["spoken_reply"],
            "coach_feedback": coach_turn["coach_feedback"],
            "next_action": coach_turn["next_action"],
            "focus": coach_turn["focus"],
        },
        "recommended_exercises": recommended_exercises,
        "engine": coach_turn["engine"],
        "openai_usage": coach_turn.get("openai_usage"),
        "raw_response": coach_turn["raw_response"],
    }


class LiveCoachTtsBody(BaseModel):
    text: str


@router.post("/coaching/live/tts")
async def coaching_live_tts(
    payload: LiveCoachTtsBody,
    current_user: User = Depends(get_current_user),
):
    text = (payload.text or "").strip()
    if not text:
        raise HTTPException(400, "text cannot be empty")
    if len(text) > 500:
        raise HTTPException(400, "text is too long for one TTS turn")

    try:
        wav_bytes = await asyncio.to_thread(synthesize_live_tts, text)
    except Exception as exc:
        raise HTTPException(500, f"Local TTS failed: {exc}") from exc

    return Response(content=wav_bytes, media_type="audio/wav")


@router.post("/me/image")
async def upload_my_image(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    current_user.image_url = await save_image(file, "users", str(current_user.id))
    await db.commit()
    await db.refresh(current_user)
    return user_dict(current_user)


class DMReplyRequest(BaseModel):
    content: str


@router.get("/messages")
async def list_my_dm_threads(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(ClientDirectMessage)
        .where(ClientDirectMessage.teleop_id == current_user.id)
        .order_by(desc(ClientDirectMessage.created_at))
    )
    messages = result.scalars().all()

    threads = {}
    for m in messages:
        cid = str(m.client_id)
        if cid not in threads:
            client = await db.scalar(select(ClientProfile).where(ClientProfile.id == m.client_id))
            threads[cid] = {
                "client_id": cid,
                "client_name": client.name if client else "Unknown Client",
                "messages": [],
                "last_message": m.content[:80],
                "last_at": m.created_at.isoformat() if m.created_at else None,
            }
        threads[cid]["messages"].append(
            {"id": str(m.id), "role": m.role, "content": m.content, "created_at": m.created_at.isoformat() if m.created_at else None}
        )
    return list(threads.values())


@router.get("/messages/{client_id}")
async def get_my_dm_thread(
    client_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(ClientDirectMessage)
        .where(
            ClientDirectMessage.teleop_id == current_user.id,
            ClientDirectMessage.client_id == client_id,
        )
        .order_by(asc(ClientDirectMessage.created_at))
    )
    return [
        {"id": str(m.id), "role": m.role, "content": m.content, "created_at": m.created_at.isoformat()}
        for m in result.scalars().all()
    ]


@router.post("/messages/{client_id}")
async def reply_dm(
    client_id: uuid.UUID,
    body: DMReplyRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    msg = ClientDirectMessage(
        client_id=client_id,
        teleop_id=current_user.id,
        role="teleop",
        content=body.content,
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)
    return {"id": str(msg.id), "content": msg.content, "created_at": msg.created_at.isoformat()}
