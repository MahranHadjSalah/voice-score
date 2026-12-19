from __future__ import annotations

import io
import json
import re
import subprocess
import threading
import time
import wave
from pathlib import Path
from typing import Any, Optional
from urllib.parse import urlparse

import httpx

from config import get_settings
from app.services.openai_usage import chat_completion_options, usage_from_chat_response

settings = get_settings()

_SERVER_LOCK = threading.Lock()
_SERVER_PROCESS: subprocess.Popen | None = None

HESITATION_WORDS = {
    "uh", "um", "er", "ah",
    "hmm", "hm", "mmm",
    "euh", "hum", "bah", "ben",
    "eee", "aaa",
}

LIVE_COACH_SCENARIOS = [
    {
        "slug": "billing-escalation",
        "title": "Billing Escalation",
        "mode": "simulation",
        "difficulty": "medium",
        "goal": "Stay calm, clarify the issue, and guide the caller toward resolution.",
        "brief": "The caller is upset about a charge they do not recognize on the latest invoice.",
        "opening_line": "Hello, I am calling because I found a strange charge on my last bill and I want an explanation now.",
    },
    {
        "slug": "retention-save",
        "title": "Retention Save",
        "mode": "simulation",
        "difficulty": "hard",
        "goal": "Handle objections, show empathy, and protect the customer relationship.",
        "brief": "A customer wants to cancel after a poor service experience.",
        "opening_line": "I am tired of the problems with your service and I want to cancel my account today.",
    },
    {
        "slug": "soft-opening",
        "title": "Warm Opening Drill",
        "mode": "guided",
        "difficulty": "easy",
        "goal": "Improve greeting tone, pacing, and confidence in the first ten seconds of a call.",
        "brief": "The coach helps the user practice a strong first impression and a clean greeting.",
        "opening_line": "Let us practice your opening. Start with a calm greeting, your name, and an offer to help.",
    },
    {
        "slug": "de-escalation",
        "title": "De-escalation",
        "mode": "simulation",
        "difficulty": "hard",
        "goal": "Reduce tension, avoid fillers, and keep control of the conversation.",
        "brief": "The caller is frustrated after being transferred multiple times.",
        "opening_line": "I have already explained this three times and I am losing patience. Can you actually help me?",
    },
]

_SECTION_RE = re.compile(
    r"(?ms)^(SPOKEN|COACH|NEXT|FOCUS)\s*:\s*(.*?)\s*(?=^(?:SPOKEN|COACH|NEXT|FOCUS)\s*:|\Z)"
)


def list_live_coaching_scenarios() -> list[dict[str, str]]:
    return [dict(item) for item in LIVE_COACH_SCENARIOS]


def get_live_coaching_scenario(slug: Optional[str]) -> dict[str, str]:
    if slug:
        for item in LIVE_COACH_SCENARIOS:
            if item["slug"] == slug:
                return dict(item)
    return dict(LIVE_COACH_SCENARIOS[0])


def _models_url() -> str:
    base = (settings.LIVE_COACH_LLM_BASE_URL or "https://api.openai.com/v1").rstrip("/")
    return f"{base}/models"


def _chat_url() -> str:
    base = (settings.LIVE_COACH_LLM_BASE_URL or "https://api.openai.com/v1").rstrip("/")
    return f"{base}/chat/completions"


def _uses_openai_cloud() -> bool:
    base = (settings.LIVE_COACH_LLM_BASE_URL or "").rstrip("/")
    return not base or base == "https://api.openai.com/v1"


def _live_coach_api_key() -> str:
    key = (settings.LIVE_COACH_LLM_API_KEY or settings.OPENAI_API_KEY or "").strip()
    if key == "your-openai-api-key-here":
        return ""
    return key


def _server_command() -> list[str]:
    port = str(urlparse(settings.LIVE_COACH_LLM_BASE_URL).port or 8091)
    return [
        settings.LIVE_COACH_SERVER_EXE,
        "-m",
        settings.LIVE_COACH_MODEL_PATH,
        "--host",
        "127.0.0.1",
        "--port",
        port,
        "-c",
        str(settings.LIVE_COACH_LLM_CTX_SIZE),
        "-ngl",
        str(settings.LIVE_COACH_LLM_GPU_LAYERS),
        "--alias",
        settings.LIVE_COACH_LLM_MODEL,
    ]


def is_live_coach_server_ready(timeout: float = 2.0) -> bool:
    if not settings.LIVE_COACH_ENABLED:
        return False
    if _uses_openai_cloud():
        return bool(_live_coach_api_key())

    try:
        response = httpx.get(_models_url(), timeout=timeout)
        return response.status_code == 200
    except Exception:
        return False


def ensure_live_coach_server() -> tuple[bool, str]:
    global _SERVER_PROCESS

    if not settings.LIVE_COACH_ENABLED:
        return False, "Live coaching is disabled."

    if _uses_openai_cloud():
        if _live_coach_api_key():
            return True, "ready"
        return False, "OPENAI_API_KEY is required for OpenAI live coaching."

    if is_live_coach_server_ready():
        return True, "ready"

    exe = Path(settings.LIVE_COACH_SERVER_EXE)
    model = Path(settings.LIVE_COACH_MODEL_PATH)
    if not exe.is_file():
        return False, f"llama-server executable not found: {exe}"
    if not model.is_file():
        return False, f"Live coach model not found: {model}"

    with _SERVER_LOCK:
        if is_live_coach_server_ready():
            return True, "ready"

        if _SERVER_PROCESS is None or _SERVER_PROCESS.poll() is not None:
            creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
            _SERVER_PROCESS = subprocess.Popen(
                _server_command(),
                cwd=str(exe.parent),
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=creationflags,
            )

    deadline = time.time() + 45
    while time.time() < deadline:
        if is_live_coach_server_ready(timeout=4.0):
            return True, "ready"
        time.sleep(1.0)

    return False, "Local Phi coaching server did not become ready in time."


def live_coach_engine_status() -> dict[str, Any]:
    ready = is_live_coach_server_ready()
    return {
        "enabled": settings.LIVE_COACH_ENABLED,
        "ready": ready,
        "base_url": settings.LIVE_COACH_LLM_BASE_URL or "https://api.openai.com/v1",
        "model": settings.LIVE_COACH_LLM_MODEL,
        "model_path": settings.LIVE_COACH_MODEL_PATH,
        "server_exe": settings.LIVE_COACH_SERVER_EXE,
    }


def _format_metric(name: str, value: Any, suffix: str = "") -> str:
    if value is None:
        return f"{name}: n/a"
    if isinstance(value, float):
        return f"{name}: {value:.1f}{suffix}"
    return f"{name}: {value}{suffix}"


def _analysis_context(title: str, analysis: Optional[dict[str, Any]]) -> str:
    if not analysis:
        return f"{title}: no recent voice metrics available."

    lines = [
        f"{title}:",
        _format_metric("overall_score", analysis.get("overall_score"), "%"),
        _format_metric("clarity_score", analysis.get("clarity_score"), "%"),
        _format_metric("call_center_score", analysis.get("call_center_score"), "%"),
        _format_metric("speech_rate", analysis.get("speech_rate"), " wpm"),
        _format_metric("hesitation_count", analysis.get("hesitation_count")),
        _format_metric("pause_count", analysis.get("pause_count")),
        _format_metric("pitch_stability", analysis.get("pitch_stability"), "%"),
    ]
    emotion = analysis.get("emotion")
    if emotion:
        lines.append(f"emotion: {emotion}")
    return "\n".join(lines)


def _recommendation_text(recommendations: list[dict[str, Any]]) -> str:
    if not recommendations:
        return "No recommended exercises available."
    return "\n".join(
        f"- {item['title']}: {item.get('recommendation_reason') or item.get('subtitle') or item.get('goal', '')}"
        for item in recommendations[:3]
    )


def _system_prompt(
    *,
    mode: str,
    scenario: dict[str, str],
    latest_analysis: Optional[dict[str, Any]],
    turn_analysis: Optional[dict[str, Any]],
    recommendations: list[dict[str, Any]],
) -> str:
    return f"""
You are VoiceScore Live Coach, a strict and practical voice coach for teleoperators.

Current mode: {mode}
Scenario title: {scenario['title']}
Scenario goal: {scenario['goal']}
Scenario brief: {scenario['brief']}

Your job:
- Keep the interaction realistic and useful for call center training.
- When mode is simulation, play the caller in SPOKEN and use COACH for short feedback.
- When mode is guided, SPOKEN is the direct coach message the user should hear.
- Mention voice issues only if they are supported by the metrics.
- Keep SPOKEN short enough for text-to-speech. One or two short sentences.
- Keep COACH direct, concrete, and practical.
- Keep NEXT as a clear action the trainee should do next.
- Mirror the user's language when possible. If unclear, use simple English.
- Do not use markdown, bullets, or extra labels beyond the required format.

Latest baseline metrics:
{_analysis_context("baseline", latest_analysis)}

Current turn metrics:
{_analysis_context("current_turn", turn_analysis)}

Recommended exercises:
{_recommendation_text(recommendations)}

Return exactly this format:
SPOKEN: <what should be said aloud next>
COACH: <short coaching note>
NEXT: <one next action for the trainee>
FOCUS: <main skill to focus on>
""".strip()


def _history_to_messages(history: list[dict[str, Any]]) -> list[dict[str, str]]:
    messages: list[dict[str, str]] = []
    for item in history[-10:]:
        role = item.get("role")
        content = (item.get("content") or "").strip()
        if role in {"user", "assistant"} and content:
            messages.append({"role": role, "content": content})
    return messages


def _parse_coach_sections(raw_text: str, *, fallback_mode: str, scenario: dict[str, str]) -> dict[str, str]:
    sections = {key.lower(): value.strip() for key, value in _SECTION_RE.findall(raw_text or "")}

    spoken = sections.get("spoken")
    coach = sections.get("coach")
    next_action = sections.get("next")
    focus = sections.get("focus")

    if not spoken:
        spoken = raw_text.strip() or (
            scenario["opening_line"]
            if fallback_mode == "simulation"
            else "Take a calm breath, speak clearly, and answer in one short sentence."
        )
    if not coach:
        coach = "Keep your pace steady, reduce fillers, and stay clear."
    if not next_action:
        next_action = "Reply with one calm, well-paced sentence."
    if not focus:
        focus = "clarity"

    return {
        "spoken_reply": spoken,
        "coach_feedback": coach,
        "next_action": next_action,
        "focus": focus,
    }


def _fallback_turn(
    *,
    mode: str,
    scenario: dict[str, str],
    transcript: str,
    turn_analysis: Optional[dict[str, Any]],
) -> dict[str, str]:
    if not transcript and mode == "simulation":
        spoken = scenario["opening_line"]
    elif not transcript:
        spoken = "Start with a calm greeting, then tell me how you would help the caller."
    else:
        spoken = "Good. Answer again with slower pacing and stronger structure."

    coach = "Focus on clarity, shorter phrases, and clean breathing."
    if turn_analysis and (turn_analysis.get("hesitation_count") or 0) >= 2:
        coach = "Too many fillers were detected. Pause silently instead of using filler words."
    elif turn_analysis and (turn_analysis.get("speech_rate") or 0) > 165:
        coach = "Your pace is too fast. Slow down and land each sentence clearly."

    return {
        "spoken_reply": spoken,
        "coach_feedback": coach,
        "next_action": "Respond with one concise sentence and keep your tone steady.",
        "focus": "voice control",
    }


def request_live_coaching_turn(
    *,
    mode: str,
    scenario_slug: Optional[str],
    transcript: str,
    history: list[dict[str, Any]],
    latest_analysis: Optional[dict[str, Any]],
    turn_analysis: Optional[dict[str, Any]],
    recommendations: list[dict[str, Any]],
) -> dict[str, Any]:
    scenario = get_live_coaching_scenario(scenario_slug)

    ready, message = ensure_live_coach_server()
    if not ready:
        fallback = _fallback_turn(
            mode=mode,
            scenario=scenario,
            transcript=transcript,
            turn_analysis=turn_analysis,
        )
        return {
            **fallback,
            "scenario": scenario,
            "engine": {**live_coach_engine_status(), "ready": False, "message": message},
            "raw_response": "",
        }

    prompt = (
        f"Session start. Open the {scenario['title']} scenario now."
        if not transcript and not history
        else f"User transcript: {transcript or 'The user is waiting for the next prompt.'}"
    )
    if mode == "simulation" and not transcript and not history:
        prompt += f" Use this opening line as the customer intent: {scenario['opening_line']}"

    messages = [{"role": "system", "content": _system_prompt(
        mode=mode,
        scenario=scenario,
        latest_analysis=latest_analysis,
        turn_analysis=turn_analysis,
        recommendations=recommendations,
    )}]
    messages.extend(_history_to_messages(history))
    messages.append({"role": "user", "content": prompt})

    try:
        payload = {
            "model": settings.LIVE_COACH_LLM_MODEL,
            "messages": messages,
            **chat_completion_options(
                settings.LIVE_COACH_LLM_MODEL,
                settings.LIVE_COACH_LLM_MAX_TOKENS,
                temperature=settings.LIVE_COACH_LLM_TEMPERATURE,
            ),
        }
        headers = {"Authorization": f"Bearer {_live_coach_api_key()}"}
        response = httpx.post(_chat_url(), json=payload, headers=headers, timeout=120.0)
        response.raise_for_status()
        data = response.json()
        usage = usage_from_chat_response(data, settings.LIVE_COACH_LLM_MODEL)
        raw_text = (
            data.get("choices", [{}])[0]
            .get("message", {})
            .get("content", "")
            .strip()
        )
        parsed = _parse_coach_sections(raw_text, fallback_mode=mode, scenario=scenario)
        return {
            **parsed,
            "scenario": scenario,
            "engine": {**live_coach_engine_status(), "ready": True, "message": "ready"},
            "openai_usage": usage,
            "raw_response": raw_text,
        }
    except Exception as exc:
        fallback = _fallback_turn(
            mode=mode,
            scenario=scenario,
            transcript=transcript,
            turn_analysis=turn_analysis,
        )
        return {
            **fallback,
            "scenario": scenario,
            "engine": {
                **live_coach_engine_status(),
                "ready": False,
                "message": f"Local coach request failed: {exc}",
            },
            "raw_response": "",
        }


def _derive_turn_metrics(transcription: str, words: list[dict[str, Any]], stop_times: list[dict[str, Any]], language: Optional[str]) -> dict[str, Any]:
    non_hesitation_words = [word for word in words if not word.get("is_hesitation")]
    duration = 0.0
    if words:
        duration = max(float(words[-1]["end"]) - float(words[0]["start"]), 0.0)
    speech_rate = ((len(non_hesitation_words) / duration) * 60.0) if duration > 0 else None
    hesitation_count = sum(1 for word in words if word.get("is_hesitation"))
    pace_score = None
    if speech_rate:
        pace_score = round(max(0.0, 100.0 - abs(speech_rate - 135.0) * 1.4), 1)
    overall_score = None
    if pace_score is not None:
        filler_score = max(0.0, 100.0 - hesitation_count * 12.0)
        overall_score = round((pace_score * 0.6) + (filler_score * 0.4), 1)
    return {
        "transcription": transcription.strip(),
        "speech_rate": round(speech_rate, 1) if speech_rate else None,
        "hesitation_count": hesitation_count,
        "pause_count": len(stop_times),
        "pace_score": pace_score,
        "overall_score": overall_score,
        "clarity_score": None,
        "call_center_score": None,
        "neutrality_score": None,
        "pitch_stability": None,
        "emotion": None,
        "language": language,
        "word_count": len(non_hesitation_words),
        "words": words,
        "stop_times": stop_times,
    }


def _fallback_transcribe_live_audio(file_path: str) -> dict[str, Any]:
    from app.services.media import voice_analyzer

    fallback = voice_analyzer._transcribe_with_words(file_path)
    words = fallback.get("words", [])
    stop_times = fallback.get("stop_times", [])
    transcript = (fallback.get("text") or "").strip()
    return _derive_turn_metrics(transcript, words, stop_times, None)


def transcribe_live_audio(file_path: str) -> dict[str, Any]:
    helper_python = Path(settings.LIVE_COACH_HELPER_PYTHON)
    helper_script = Path(__file__).resolve().parents[2] / "scripts" / "live_coach_stt_helper.py"

    if not helper_python.is_file() or not helper_script.is_file():
        return _fallback_transcribe_live_audio(file_path)

    try:
        result = subprocess.run(
            [
                str(helper_python),
                str(helper_script),
                str(file_path),
                settings.LIVE_COACH_WHISPER_MODEL_SIZE,
            ],
            capture_output=True,
            text=True,
            timeout=180,
            check=True,
        )
        payload = json.loads(result.stdout.strip())
        words = payload.get("words", [])
        stop_times = payload.get("stop_times", [])
        transcript = payload.get("transcription", "").strip()
        return _derive_turn_metrics(transcript, words, stop_times, payload.get("language"))
    except Exception:
        return _fallback_transcribe_live_audio(file_path)


def transcribe_agent_audio(file_path: str) -> dict[str, Any]:
    helper_python = Path(settings.LIVE_COACH_HELPER_PYTHON)
    helper_script = Path(__file__).resolve().parents[2] / "scripts" / "agent_stt_helper.py"

    if not helper_python.is_file() or not helper_script.is_file():
        fallback = _fallback_transcribe_live_audio(file_path)
        return {
            "transcription": (fallback.get("transcription") or "").strip(),
            "language": fallback.get("language") or settings.AGENT_WHISPER_LANGUAGE,
        }

    try:
        result = subprocess.run(
            [
                str(helper_python),
                str(helper_script),
                str(file_path),
                settings.AGENT_WHISPER_MODEL_SIZE,
                settings.AGENT_WHISPER_LANGUAGE,
            ],
            capture_output=True,
            text=True,
            timeout=180,
            check=True,
        )
        payload = json.loads(result.stdout.strip())
        transcript = (payload.get("transcription") or "").strip()
        if transcript:
            return {
                "transcription": transcript,
                "language": payload.get("language") or settings.AGENT_WHISPER_LANGUAGE,
            }
    except Exception:
        pass

    fallback = _fallback_transcribe_live_audio(file_path)
    return {
        "transcription": (fallback.get("transcription") or "").strip(),
        "language": fallback.get("language") or settings.AGENT_WHISPER_LANGUAGE,
    }


def synthesize_live_tts(text: str) -> bytes:
    if not text.strip():
        raise ValueError("TTS text is empty")

    piper_exe = Path(settings.LIVE_COACH_PIPER_EXE)
    voice_model = Path(settings.LIVE_COACH_VOICE_MODEL)
    if not piper_exe.is_file():
        raise FileNotFoundError(f"Piper executable not found: {piper_exe}")
    if not voice_model.is_file():
        raise FileNotFoundError(f"Voice model not found: {voice_model}")

    result = subprocess.run(
        [str(piper_exe), "--model", str(voice_model), "--output-raw"],
        input=text.encode("utf-8"),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=True,
        timeout=120,
    )

    if not result.stdout:
        raise RuntimeError("Piper returned empty audio")

    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(settings.LIVE_COACH_TTS_SAMPLE_RATE)
        wav_file.writeframes(result.stdout)
    return buffer.getvalue()


def synthesize_agent_tts(text: str) -> bytes:
    return synthesize_live_tts(text)


def summarize_turn_analysis(result_data: Optional[dict[str, Any]]) -> Optional[dict[str, Any]]:
    if not result_data:
        return None

    return {
        "transcription": result_data.get("transcription", "").strip(),
        "speech_rate": result_data.get("speech_rate"),
        "hesitation_count": result_data.get("hesitation_count"),
        "pause_count": result_data.get("pause_count"),
        "pitch_stability": result_data.get("pitch_stability"),
        "overall_score": result_data.get("overall_score"),
        "clarity_score": result_data.get("clarity_score"),
        "pace_score": result_data.get("pace_score"),
        "call_center_score": result_data.get("call_center_score"),
        "neutrality_score": result_data.get("neutrality_score"),
        "emotion": result_data.get("emotion"),
        "recommendations": result_data.get("recommendations", []),
    }
