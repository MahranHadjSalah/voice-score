from datetime import datetime
from typing import Optional

from database import Admin, CoachingExercise, CoachingSession, User, UserCoachingProgress, VoiceAnalysis


def _iso(value: Optional[datetime]) -> Optional[str]:
    return value.isoformat() if value else None


def user_dict(user: User) -> dict:
    return {
        "id": str(user.id),
        "cin": user.cin,
        "last_name": user.last_name,
        "first_name": user.first_name,
        "email": user.email,
        "role": user.role,
        "state": user.state,
        "city": user.city,
        "age": user.age,
        "gender": user.gender,
        "job_title": user.job_title,
        "image_url": user.image_url,
        "start_date": user.start_date.isoformat() if user.start_date else None,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


def admin_dict(admin: Admin) -> dict:
    return {
        "id": str(admin.id),
        "cin": admin.cin,
        "last_name": admin.last_name,
        "first_name": admin.first_name,
        "email": admin.email,
        "state": admin.state,
        "city": admin.city,
        "age": admin.age,
        "gender": admin.gender,
        "job_title": admin.job_title,
        "image_url": admin.image_url,
        "role": admin.role,
        "start_date": admin.start_date.isoformat() if admin.start_date else None,
    }


def analysis_dict(analysis: VoiceAnalysis, filename: Optional[str] = None) -> dict:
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
        "analyzed_at": _iso(analysis.analyzed_at),
    }


def coaching_progress_dict(progress: Optional[UserCoachingProgress]) -> dict:
    return {
        "status": progress.status if progress else "available",
        "times_started": progress.times_started if progress else 0,
        "times_completed": progress.times_completed if progress else 0,
        "best_score": progress.best_score if progress else None,
        "total_xp_earned": progress.total_xp_earned if progress else 0,
        "current_streak": progress.current_streak if progress else 0,
        "last_started_at": _iso(progress.last_started_at) if progress else None,
        "last_completed_at": _iso(progress.last_completed_at) if progress else None,
    }


def coaching_exercise_dict(
    exercise: CoachingExercise,
    progress: Optional[UserCoachingProgress] = None,
    recommendation_reason: Optional[str] = None,
) -> dict:
    return {
        "id": str(exercise.id),
        "slug": exercise.slug,
        "title": exercise.title,
        "subtitle": exercise.subtitle,
        "description": exercise.description,
        "category": exercise.category,
        "difficulty": exercise.difficulty,
        "duration_minutes": exercise.duration_minutes,
        "xp_reward": exercise.xp_reward,
        "icon": exercise.icon,
        "color": exercise.color,
        "focus_metric": exercise.focus_metric,
        "sort_order": exercise.sort_order,
        "instructions": exercise.instructions or [],
        "tips": exercise.tips or [],
        "success_criteria": exercise.success_criteria or {},
        "recommended": recommendation_reason is not None,
        "recommendation_reason": recommendation_reason,
        "progress": coaching_progress_dict(progress),
    }


def coaching_session_dict(session: CoachingSession, exercise: CoachingExercise) -> dict:
    return {
        "id": str(session.id),
        "exercise_id": str(exercise.id),
        "exercise_title": exercise.title,
        "exercise_slug": exercise.slug,
        "score": session.score,
        "xp_earned": session.xp_earned,
        "notes": session.notes,
        "feedback": session.feedback or {},
        "completed_at": _iso(session.completed_at),
    }
