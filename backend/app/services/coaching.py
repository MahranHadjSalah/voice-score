import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import CoachingExercise, CoachingSession, UserCoachingProgress, VoiceAnalysis

COACHING_EXERCISES = [
    {
        "slug": "breath-anchor",
        "title": "Breath Anchor",
        "subtitle": "Stabilise le souffle avant chaque phrase",
        "description": "Travaille les pauses utiles et la stabilite vocale pour parler plus calmement et sans te fatiguer.",
        "category": "breathing",
        "difficulty": "easy",
        "duration_minutes": 4,
        "xp_reward": 20,
        "icon": "Wind",
        "color": "teal",
        "focus_metric": "breath_control",
        "sort_order": 1,
        "instructions": [
            "Inspire pendant 4 secondes.",
            "Bloque 2 secondes puis lis une phrase courte lentement.",
            "Fais une pause volontaire avant la phrase suivante.",
        ],
        "tips": [
            "Relache les epaules avant de commencer.",
            "Cherche une voix stable, pas une voix forte.",
        ],
        "success_criteria": {
            "goal": "Des pauses plus propres et une meilleure stabilite.",
            "target": "Pitch stability >= 70 et pauses plus controlees.",
        },
    },
    {
        "slug": "pace-ladder",
        "title": "Pace Ladder",
        "subtitle": "Trouve un rythme naturel",
        "description": "Corrige une parole trop lente ou trop rapide pour rester dans une zone claire et professionnelle.",
        "category": "pace",
        "difficulty": "easy",
        "duration_minutes": 5,
        "xp_reward": 25,
        "icon": "Timer",
        "color": "blue",
        "focus_metric": "pace_control",
        "sort_order": 2,
        "instructions": [
            "Lis le meme texte en rythme lent, moyen puis naturel.",
            "Garde une articulation nette sans accelerer la fin des phrases.",
            "Repere le rythme ou tu restes clair sans paraitre robotique.",
        ],
        "tips": [
            "Vise un rythme regulier, pas une vitesse maximale.",
            "Une micro-pause vaut mieux qu'un mot avale.",
        ],
        "success_criteria": {
            "goal": "Se rapprocher d'un debit compris entre 120 et 150 mots/min.",
            "target": "Speech rate proche de 135 wpm.",
        },
    },
    {
        "slug": "filler-free",
        "title": "Filler Free",
        "subtitle": "Remplace les euh par du silence utile",
        "description": "Reduit les hesitations comme euh, hum et hmm pour gagner en clarte et en confiance.",
        "category": "clarity",
        "difficulty": "medium",
        "duration_minutes": 5,
        "xp_reward": 30,
        "icon": "Sparkles",
        "color": "amber",
        "focus_metric": "filler_control",
        "sort_order": 3,
        "instructions": [
            "Reponds a trois questions simples sans commencer par un filler.",
            "Quand tu cherches une idee, fais une pause d'une seconde.",
            "Refais l'exercice en gardant la meme phrase plus concise.",
        ],
        "tips": [
            "Le silence court semble plus maitrise qu'un filler.",
            "Commence chaque phrase seulement quand l'idee est prete.",
        ],
        "success_criteria": {
            "goal": "Moins d'hesitations audibles.",
            "target": "Hesitation count <= 1.",
        },
    },
    {
        "slug": "smile-tone",
        "title": "Smile Tone",
        "subtitle": "Ajoute chaleur et energie",
        "description": "Travaille l'expressivite et l'engagement pour sortir d'une voix monotone.",
        "category": "expression",
        "difficulty": "medium",
        "duration_minutes": 6,
        "xp_reward": 30,
        "icon": "Heart",
        "color": "pink",
        "focus_metric": "expression",
        "sort_order": 4,
        "instructions": [
            "Lis une phrase informative puis la meme phrase avec un sourire.",
            "Accentue un mot-cle different a chaque repetition.",
            "Termine avec une intonation ouverte et accueillante.",
        ],
        "tips": [
            "Sourire legerement change la couleur de la voix.",
            "Varie le volume et l'intonation sur les mots importants.",
        ],
        "success_criteria": {
            "goal": "Plus de variation melodique sans perdre le controle.",
            "target": "Pitch variation et emotion score en hausse.",
        },
    },
    {
        "slug": "crisp-consonants",
        "title": "Crisp Consonants",
        "subtitle": "Rends la diction plus nette",
        "description": "Ameliore la clarte des consonnes et la precision des attaques pour une voix plus intelligible.",
        "category": "articulation",
        "difficulty": "medium",
        "duration_minutes": 6,
        "xp_reward": 35,
        "icon": "AudioLines",
        "color": "violet",
        "focus_metric": "clarity",
        "sort_order": 5,
        "instructions": [
            "Prononce lentement des series ta-da-ka-sa.",
            "Lis ensuite un texte court en gardant la meme nettete.",
            "Verifie que chaque fin de mot reste audible.",
        ],
        "tips": [
            "Ouvre bien la bouche sur les consonnes finales.",
            "Cherche la precision avant la vitesse.",
        ],
        "success_criteria": {
            "goal": "Meilleure clarte generale et moins de sibilance agressive.",
            "target": "Clarity score plus haut et meilleure spectral clarity.",
        },
    },
    {
        "slug": "neutral-agent",
        "title": "Neutral Agent",
        "subtitle": "Voix stable pour contexte service client",
        "description": "Developpe un ton neutre, rassurant et professionnel pour les interactions type call center.",
        "category": "professional",
        "difficulty": "hard",
        "duration_minutes": 7,
        "xp_reward": 40,
        "icon": "Headphones",
        "color": "green",
        "focus_metric": "neutrality",
        "sort_order": 6,
        "instructions": [
            "Lis une reponse client en gardant un ton calme du debut a la fin.",
            "Evite les hausses de tension et garde un volume constant.",
            "Refais l'exercice en ralentissant legerement sur les phrases sensibles.",
        ],
        "tips": [
            "Un ton neutre reste chaleureux, il n'est pas monotone.",
            "Respire avant les phrases qui annoncent une solution.",
        ],
        "success_criteria": {
            "goal": "Un call center score et une neutralite plus eleves.",
            "target": "Neutrality score >= 70 et call_center_score >= 75.",
        },
    },
]


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


async def seed_coaching_exercises(db: AsyncSession) -> None:
    result = await db.execute(select(CoachingExercise))
    existing = {exercise.slug: exercise for exercise in result.scalars().all()}
    changed = False

    for item in COACHING_EXERCISES:
        exercise = existing.get(item["slug"])
        if exercise is None:
            db.add(CoachingExercise(**item))
            changed = True
            continue
        for key, value in item.items():
            if getattr(exercise, key) != value:
                setattr(exercise, key, value)
                changed = True

    if changed:
        await db.commit()


async def get_or_create_coaching_progress(
    db: AsyncSession,
    user_id: uuid.UUID,
    exercise_id: uuid.UUID,
) -> UserCoachingProgress:
    result = await db.execute(
        select(UserCoachingProgress).where(
            UserCoachingProgress.user_id == user_id,
            UserCoachingProgress.exercise_id == exercise_id,
        )
    )
    progress = result.scalar_one_or_none()
    if progress:
        return progress

    progress = UserCoachingProgress(user_id=user_id, exercise_id=exercise_id)
    db.add(progress)
    await db.commit()
    await db.refresh(progress)
    return progress


def build_coaching_recommendations(analysis: Optional[VoiceAnalysis]) -> dict[str, str]:
    if analysis is None:
        return {
            "breath-anchor": "Commence par un exercice de base pour installer une routine vocale.",
            "pace-ladder": "Un premier travail sur le rythme aide la clarte globale.",
        }

    recommendations: dict[str, str] = {}

    if (analysis.hesitation_count or 0) >= 2:
        recommendations["filler-free"] = (
            f"{analysis.hesitation_count} hesitations detectees. Travaille les pauses silencieuses."
        )

    speech_rate = analysis.speech_rate or 0
    if speech_rate and (speech_rate < 110 or speech_rate > 165):
        recommendations["pace-ladder"] = (
            f"Ton rythme actuel est de {speech_rate:.0f} wpm. Reviens vers une zone plus stable."
        )

    if (analysis.pitch_variation or 0) < 25:
        recommendations["smile-tone"] = (
            "La voix semble monotone. Cet exercice aide a varier l'intonation."
        )

    if (analysis.average_volume or -20) < -28:
        recommendations["breath-anchor"] = (
            "Le volume parait faible. Le souffle et l'ancrage aideront a mieux projeter."
        )

    if (analysis.clarity_score or 100) < 72 or (analysis.spectral_clarity or 100) < 55:
        recommendations["crisp-consonants"] = (
            "La clarte peut etre amelioree. Travaille les attaques et la diction."
        )

    if (analysis.neutrality_score or 100) < 70 or (analysis.call_center_score or 100) < 75:
        recommendations["neutral-agent"] = (
            "Le ton professionnel peut gagner en stabilite pour les contextes client."
        )

    if (analysis.pause_count or 0) < 2 and (analysis.word_count or 0) >= 30:
        recommendations.setdefault(
            "breath-anchor",
            "Tu peux structurer davantage tes phrases avec des pauses de respiration.",
        )

    if not recommendations:
        recommendations["smile-tone"] = "Ta base est bonne. Cet exercice peut te faire progresser encore."

    return recommendations


def derive_coaching_score(exercise: CoachingExercise, analysis: Optional[VoiceAnalysis]) -> float:
    if analysis is None:
        return 72.0

    metric = exercise.focus_metric

    if metric == "breath_control":
        pause_quality = 100.0 if 2 <= (analysis.pause_count or 0) <= 6 else 70.0
        return round(((analysis.pitch_stability or 60) * 0.6) + (pause_quality * 0.4), 1)

    if metric == "pace_control":
        rate = analysis.speech_rate or 0
        if not rate:
            return 70.0
        distance = abs(rate - 135)
        return round(max(0.0, 100.0 - distance * 1.4), 1)

    if metric == "filler_control":
        return round(max(0.0, 100.0 - (analysis.hesitation_count or 0) * 12.0), 1)

    if metric == "expression":
        variation = min(100.0, (analysis.pitch_variation or 0) * 2.2)
        return round((variation * 0.55) + ((analysis.emotion_score or 60) * 0.45), 1)

    if metric == "clarity":
        return round(((analysis.clarity_score or 65) * 0.7) + ((analysis.spectral_clarity or 60) * 0.3), 1)

    if metric == "neutrality":
        return round(((analysis.neutrality_score or 60) * 0.6) + ((analysis.call_center_score or 60) * 0.4), 1)

    return round(analysis.overall_score or 70.0, 1)


def build_coaching_feedback(
    exercise: CoachingExercise,
    score: float,
    analysis: Optional[VoiceAnalysis],
) -> dict:
    label = "Excellent"
    message = "Belle progression. Continue sur cette routine."
    next_step = "Refais l'exercice demain pour stabiliser l'habitude."

    if score < 60:
        label = "A retravailler"
        message = "Tu as encore une marge claire sur cette competence."
        next_step = "Refais une serie courte puis compare avec ta prochaine analyse."
    elif score < 80:
        label = "En progression"
        message = "La base est la, mais il faut encore gagner en regularite."

    metric_snapshot = None
    if analysis is not None:
        metric_snapshot = {
            "speech_rate": analysis.speech_rate,
            "hesitation_count": analysis.hesitation_count,
            "pitch_stability": analysis.pitch_stability,
            "clarity_score": analysis.clarity_score,
            "neutrality_score": analysis.neutrality_score,
            "call_center_score": analysis.call_center_score,
        }

    return {
        "label": label,
        "message": message,
        "next_step": next_step,
        "focus_metric": exercise.focus_metric,
        "metric_snapshot": metric_snapshot,
    }


def compute_daily_streak(sessions: list[CoachingSession]) -> int:
    if not sessions:
        return 0

    day_keys = sorted(
        {session.completed_at.astimezone(timezone.utc).date() for session in sessions if session.completed_at},
        reverse=True,
    )
    if not day_keys:
        return 0

    today = utc_now().date()
    if day_keys[0] not in {today, today - timedelta(days=1)}:
        return 0

    streak = 1
    for index in range(1, len(day_keys)):
        if day_keys[index - 1] - day_keys[index] == timedelta(days=1):
            streak += 1
        else:
            break
    return streak
