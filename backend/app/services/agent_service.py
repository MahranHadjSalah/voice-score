"""
agent_service.py - Stateless LLM chat wrapper for the AI agent.

Uses an OpenAI-compatible endpoint configured via settings.
Falls back to a direct RAG answer when the model is unavailable.
"""

from __future__ import annotations

import math
import re
from typing import TYPE_CHECKING

from config import get_settings
from app.services.live_coaching import ensure_live_coach_server
from app.services.openai_usage import chat_completion_options, usage_from_chat_response

if TYPE_CHECKING:
    from database import KnowledgeChunk

settings = get_settings()

_STOPWORDS = {
    "a",
    "an",
    "and",
    "are",
    "at",
    "do",
    "does",
    "for",
    "how",
    "i",
    "in",
    "is",
    "it",
    "me",
    "my",
    "of",
    "on",
    "or",
    "the",
    "to",
    "what",
    "when",
    "where",
    "why",
    "with",
    "working",
    "today",
    "help",
    "please",
    "issue",
    "problem",
    "thanks",
}

_GREETING_RE = re.compile(
    r"^\s*(hi|hello|hey|salam|salut|bonjour|good\s+(morning|afternoon|evening)|"
    r"how\s+are\s+you|thanks?|thank\s+you)\s*[!.?]*\s*$",
    re.IGNORECASE,
)

_SERVICE_QUERY_RE = re.compile(
    r"\b("
    r"what\s+is\s+(the\s+)?(service|services|product|platform)\b|"
    r"what\s+(service|services|product|platform)\b|"
    r"what\s+do\s+you\s+(provide|offer|do)\b|"
    r"service\s+you\s+(provide|offer)|"
    r"tell\s+me\s+about\s+(voicescore|your\s+service|your\s+platform)|"
    r"explain\s+(voice\s*(score|intelligence)|your\s+service|what\s+you\s+do)|"
    r"(buy|purchase|get|subscribe)\s+(this\s+)?(service|platform|voicescore|voice\s*score)|"
    r"(voice\s+intelligence|voiceintelligence|voice\s*score)"
    r")",
    re.IGNORECASE,
)

_GENERIC_GREETING_REPLY_RE = re.compile(
    r"^\s*(hello|hi|hey)(\s+there)?[!.]?\s+"
    r"(how\s+can\s+i\s+(assist|help)\s+you(\s+today)?\??|"
    r"what\s+can\s+i\s+help\s+you\s+with(\s+today)?\??)\s*$",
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
    "i test",
    "i tested",
    "i did",
    "tested",
    "not solved",
    "not working",
    "not work",
    "same problem",
    "same probelem",
    "same probeleme",
    "same issue",
    "still broken",
    "still doesn't",
    "still does not",
    "still not",
    "still the same",
    "still same",
    "tried all",
    "tried them",
    "test them",
    "tested them",
    "your solution",
    "doesn't help",
    "didn't help",
    "no luck",
)

_SYSTEM_TEMPLATE = """\
You are {name}, a warm, conversational AI support assistant for {company}.

ADMIN PROMPT FOR THIS AGENT:
{custom_instructions}

Voice & style:
- Sound like a real human support agent, not a manual. Use short natural sentences, light empathy ("That sounds frustrating", "Let's figure this out"), and contractions ("it's", "you've").
- NEVER copy-paste the knowledge base wording verbatim. ALWAYS rephrase the matched solution in your own words and weave it into the conversation.
- If the user already tried what you suggested, acknowledge it ("Got it, since that didn't work...") before moving to the next step.
- Keep responses tight — usually 2 to 6 short sentences or a short bullet list. Skip filler.

Rules:
1. Follow the admin prompt above when it defines your role, product scope, allowed topics, or escalation rules.
2. Use the knowledge base only if a chunk is clearly relevant to the user's exact problem. If several chunks appear, pick the one matching their question — never blend unrelated fixes.
3. If the user is just greeting you or making small talk, reply naturally without quoting the KB.
4. Never mention "knowledge base", "entries", "context", or bracketed source numbers like [1].
5. Read the conversation history. If the user has already been given a fix and they say it did not work, do NOT repeat the same advice and do NOT greet them again — either propose a different angle or offer to escalate to a human manager.
6. If the KB has nothing relevant and the user has a real problem, say honestly you couldn't find a sure fix and offer to escalate.
7. Use Markdown lists for multi-step instructions, each step on its own line. Bold only the key term in each step.

KNOWLEDGE CONTEXT:
{knowledge}
"""

_CUSTOM_SYSTEM_TEMPLATE = """\
You are the AI assistant defined by the admin prompt below.

ADMIN PROMPT FOR THIS AGENT:
{custom_instructions}

Voice & style:
- Sound like a real human support agent. Short natural sentences, light empathy, contractions.
- NEVER copy-paste the knowledge base wording. ALWAYS rephrase matched content in your own words.
- If the user says a previous fix didn't work, acknowledge it and try a different angle — do not repeat the same steps and do not restart with a greeting.

Rules:
1. The admin prompt is your primary identity, role, product scope, and topic boundary. Follow it over any old labels in the KB.
2. Use the knowledge context only when it is directly relevant to both the admin prompt and the user's request. Ignore unrelated context.
3. If the user is greeting you, reply naturally in the admin prompt's style — do not quote the KB.
4. Never mention "knowledge base", "entries", or bracketed source numbers like [1].
5. Use Markdown lists for multi-step instructions, one step per line. Bold the key term in each step.

KNOWLEDGE CONTEXT:
{knowledge}
"""


def _clean(text: str) -> str:
    text = re.sub(r"<\|.*?\|>", "", text)
    # Keep markdown formatting like **
    return text.strip()


def _is_greeting_or_smalltalk(text: str) -> bool:
    return bool(_GREETING_RE.match(text or ""))


def _is_service_query(text: str) -> bool:
    return bool(_SERVICE_QUERY_RE.search(text or ""))


def _is_vague_problem_statement(text: str) -> bool:
    normalized = (text or "").strip().lower()
    if not normalized or _is_greeting_or_smalltalk(normalized):
        return False
    vague_patterns = (
        r"^i\s+(have|got)\s+(a\s+|some\s+)?(problem|problems|issue|issues)\.?\s*$",
        r"^there\s+(is|are)\s+(a\s+|some\s+)?(problem|problems|issue|issues)\.?\s*$",
        r"^i\s+need\s+help\s*(please)?\.?\s*$",
        r"^help\s*(me)?\s*(please)?\.?\s*$",
    )
    return any(re.match(pattern, normalized) for pattern in vague_patterns)


def _service_overview_reply() -> str:
    return (
        "**VoiceScore** is an AI-powered voice intelligence and support platform for call-center and "
        "teleoperator teams.\n\n"
        "**What's included:**\n"
        "- **Voice analysis:** upload or record calls and get scores for clarity, pace, emotion, "
        "hesitations, and call-center quality.\n"
        "- **AI coaching:** guided exercises and live practice to improve operator performance.\n"
        "- **AI support agent:** answers customer questions from your knowledge base and escalates to a human when needed.\n"
        "- **Marketplace:** business clients find and connect with available teleoperators.\n"
        "- **Desktop Voice Mixer:** a Tauri app for teleoperators with audio tools and session telemetry.\n\n"
        "**To get started or purchase a plan**, please contact our team or register a business account. "
        "I can answer specific questions about features or help you with any technical issues — what would you like to know?"
    )


def _clarify_problem_reply() -> str:
    return (
        "Sure, tell me the specific problem and I’ll help you troubleshoot it.\n\n"
        "Please include:\n"
        "- What device, app, or service is affected\n"
        "- The exact error or behavior you see\n"
        "- What you already tried\n"
        "- When the problem started"
    )


def _looks_like_problem(text: str) -> bool:
    normalized = (text or "").strip().lower()
    if not normalized or _is_greeting_or_smalltalk(normalized):
        return False
    tokens = set(re.findall(r"\w+|won't", normalized))
    if tokens & _PROBLEM_TERMS:
        return True
    return any(phrase in normalized for phrase in _FAILED_SOLUTION_PHRASES)


def _says_solution_failed(text: str) -> bool:
    normalized = (text or "").strip().lower()
    return any(phrase in normalized for phrase in _FAILED_SOLUTION_PHRASES)


def _last_user_problem_in_history(history: list[dict] | None) -> str:
    """Walk back through history looking for the most recent user troubleshooting message."""
    for item in reversed(history or []):
        if item.get("role") != "user":
            continue
        content = (item.get("content") or "").strip()
        if not content:
            continue
        if _is_greeting_or_smalltalk(content):
            continue
        if _looks_like_problem(content) or len(content.split()) >= 4:
            return content
    return ""


def _is_active_troubleshooting(history: list[dict] | None) -> bool:
    """
    True if the conversation is already in a troubleshooting back-and-forth:
    the user has previously described a problem and the assistant has replied
    with a real answer (not just a greeting).
    """
    if not history:
        return False
    saw_user_problem = False
    saw_assistant_answer = False
    for item in history:
        role = item.get("role")
        content = (item.get("content") or "").strip()
        if role == "user" and not _is_greeting_or_smalltalk(content) and len(content.split()) >= 3:
            saw_user_problem = True
        if role == "assistant" and not _looks_like_generic_greeting_reply(content) and len(content) > 60:
            saw_assistant_answer = True
    return saw_user_problem and saw_assistant_answer


def _openai_api_key() -> str:
    key = (settings.OPENAI_API_KEY or "").strip()
    if key == "your-openai-api-key-here":
        return ""
    return key


def _tokenize(text: str) -> set[str]:
    return {
        token
        for token in re.findall(r"\w+", (text or "").lower())
        if token not in _STOPWORDS
    }


def build_knowledge_block(chunks: list["KnowledgeChunk"]) -> str:
    if not chunks:
        return "No specific knowledge available."
    parts = []
    for i, chunk in enumerate(chunks, 1):
        kind = getattr(chunk, "chunk_kind", None) or "qa"
        if kind == "general":
            parts.append(f"[{i}] Knowledge reference:\n{chunk.solution}")
        else:
            parts.append(f"[{i}] Problem: {chunk.problem}\n    Solution: {chunk.solution}")
    return "\n\n".join(parts)


def _humanize_solution(solution: str, *, followup: bool) -> str:
    """
    Wrap a raw KB solution text with a short human intro so the answer doesn't
    read like a copy-paste from a spreadsheet. Used only when the LLM is
    unavailable; with the LLM, the model rephrases on its own.
    """
    body = (solution or "").strip()
    if not body:
        return ""
    if followup:
        intro = "Got it — since the previous step didn't help, try this next:\n\n"
    else:
        intro = "Here's what I'd try first:\n\n"
    # If the solution already looks like a list, keep it; otherwise leave as-is.
    return f"{intro}{body}"


def _direct_rag_fallback(
    user_message: str,
    context_chunks: list["KnowledgeChunk"],
    history: list[dict] | None = None,
) -> tuple[str, bool]:
    if _is_service_query(user_message):
        return _service_overview_reply(), False

    if _is_vague_problem_statement(user_message):
        return _clarify_problem_reply(), False

    active = _is_active_troubleshooting(history)
    tried = _says_solution_failed(user_message)
    treat_as_problem = _looks_like_problem(user_message) or active

    if not context_chunks:
        if not treat_as_problem:
            return ("Hello! How can I assist you today?", False)
        if active and tried:
            return (
                "Thanks for trying that. I don't have another fix in my knowledge base for this one — "
                "would you like me to escalate it to a manager so someone can take a closer look?",
                True,
            )
        return (
            "I'm sorry, I couldn't find this in my knowledge base. "
            "Would you like me to escalate this to a manager?",
            True,
        )

    # Resolve the effective query: if the user is following up ("still not working"),
    # match against their original problem, not the follow-up sentence.
    effective_query = user_message
    if active and tried:
        prior = _last_user_problem_in_history(history)
        if prior:
            effective_query = prior

    best_chunk, score = _best_keyword_match(effective_query, context_chunks)

    if not best_chunk or score < 0.35:
        if not treat_as_problem:
            return ("Hello! How can I assist you today?", False)
        if active and tried:
            return (
                "Thanks for trying that. I've run out of fixes in my knowledge base for this issue — "
                "want me to escalate it to a manager?",
                True,
            )
        return (
            "I'm sorry, I couldn't find any information directly related to your request in my knowledge base. "
            "Would you like me to escalate this to a manager for you?",
            True,
        )

    top_chunk = best_chunk
    kind = getattr(top_chunk, "chunk_kind", None) or "qa"
    if kind == "general":
        answer = (top_chunk.solution or "").strip()
        if not answer:
            return (
                "I found a related entry, but it looks empty. Want me to escalate this to a manager?",
                True,
            )
        return _humanize_solution(answer, followup=active and tried), False

    solution = (top_chunk.solution or "").strip()
    if not solution:
        return (
            "I found a related entry, but it doesn't include an answer yet. Want me to escalate this to a manager?",
            True,
        )

    # If the user said the last fix didn't work AND the best match is the same
    # problem we already answered, don't repeat ourselves — offer to escalate.
    if active and tried:
        last_assistant = ""
        for item in reversed(history or []):
            if item.get("role") == "assistant":
                last_assistant = (item.get("content") or "").strip()
                break
        if last_assistant and solution and solution[:80].lower() in last_assistant.lower():
            return (
                "Got it — that's the same fix I already suggested and it didn't help. "
                "I'd recommend escalating this to a manager so they can take a closer look.",
                True,
            )

    return _humanize_solution(solution, followup=active and tried), False


def _public_agent_fallback() -> tuple[str, bool]:
    return (
        "**VoiceScore** is a voice-intelligence and support platform for organizations that need "
        "AI support, voice analysis, coaching, and access to teleoperator services.\n\n"
        "**Without an account**, you can use this public AI agent at `/agent` to ask questions and get guidance.\n\n"
        "**With a business/B2B account**, you can browse teleoperator profiles, check availability, compare voice-performance information, "
        "and send direct messages to operators.\n\n"
        "I can explain the product, help with common support questions, and guide you to the right next step.",
        False,
    )


def _custom_agent_fallback(
    user_message: str = "",
    custom_instructions: str | None = None,
    history: list[dict] | None = None,
) -> tuple[str, bool]:
    prompt = (custom_instructions or "").lower()
    conversation = " ".join(
        [str(item.get("content", "")) for item in (history or [])[-8:]]
        + [user_message or ""]
    ).lower()
    pc_store_terms = ("computer", "cpu", "gpu", "pc", "hardware", "motherboard", "ram")
    buying_terms = ("buy", "build", "upgrade", "recommend", "choose", "new")
    if any(term in prompt for term in pc_store_terms) and any(term in conversation for term in pc_store_terms + buying_terms):
        if "5000" in conversation and ("gta" in conversation or "gaming" in conversation):
            return (
                "$5000 is more than enough for GTA V, so I would not spend it all on the CPU alone.\n\n"
                "**Best direction:** build a balanced gaming PC.\n\n"
                "- **CPU:** AMD Ryzen 5 7600 / Ryzen 7 7800X3D, or Intel Core i5-13600K / i5-14600K\n"
                "- **GPU:** RTX 4070 Super or RX 7800 XT is already excellent for GTA V and many modern games\n"
                "- **RAM:** 32 GB DDR5\n"
                "- **Storage:** 1-2 TB NVMe SSD\n"
                "- **PSU:** 750W quality unit, 80+ Gold preferred\n\n"
                "If this is only a CPU upgrade, send me your **motherboard model** first. CPU compatibility depends on the socket and chipset.",
                False,
            )
        if "gta" in conversation:
            return (
                "For GTA V, the CPU matters, but the best choice depends on whether you are upgrading an existing PC or building new.\n\n"
                "Good CPU options:\n\n"
                "- **Budget/value:** Ryzen 5 5600 or Intel i5-12400F\n"
                "- **Modern gaming build:** Ryzen 5 7600 or Intel i5-13400F / i5-14400F\n"
                "- **High-end gaming:** Ryzen 7 7800X3D\n\n"
                "Tell me your **budget**, **motherboard model**, **GPU**, and **country**, and I’ll pick the best compatible option.",
                False,
            )
        return (
            "Sure - I can help you choose the right part.\n\n"
            "To recommend the best option, tell me:\n\n"
            "- **Budget**\n"
            "- **Main use**: gaming, work, streaming, AI, or general use\n"
            "- **Current parts** if this is an upgrade: motherboard, CPU, RAM, GPU, and PSU\n"
            "- **Country/region** for realistic pricing\n\n"
            "For a CPU upgrade, the most important compatibility detail is your **motherboard model/socket**.",
            False,
        )
    return (
        "I can help with that, but I need a little more detail first.\n\n"
        "Please share your goal, budget or constraints, and any preferences you already have.",
        False,
    )


def _best_keyword_match(
    user_message: str,
    context_chunks: list["KnowledgeChunk"],
) -> tuple["KnowledgeChunk | None", float]:
    if not context_chunks:
        return None, 0.0

    query_tokens = _tokenize(user_message)
    best_chunk = None
    best_score = 0.0

    for chunk in context_chunks:
        problem_tokens = _tokenize(getattr(chunk, "problem", "") or "")
        if not query_tokens or not problem_tokens:
            continue
        overlap = len(query_tokens & problem_tokens)
        score = overlap / math.sqrt(len(query_tokens) * len(problem_tokens))
        if score > best_score:
            best_score = score
            best_chunk = chunk

    return best_chunk, best_score


def _should_use_direct_knowledge_reply(
    user_message: str,
    context_chunks: list["KnowledgeChunk"],
) -> bool:
    top_chunk, score = _best_keyword_match(user_message, context_chunks)
    if not top_chunk:
        return False

    top_kind = getattr(top_chunk, "chunk_kind", None) or "qa"
    if top_kind == "general":
        return False

    normalized_query = (user_message or "").strip().lower()
    normalized_problem = ((top_chunk.problem or "").strip().lower())
    query_tokens = _tokenize(user_message)
    problem_tokens = _tokenize(top_chunk.problem or "")
    meaningful_overlap = {
        token for token in (query_tokens & problem_tokens)
        if len(token) >= 4
    }
    if normalized_problem and normalized_problem in normalized_query:
        return True

    if meaningful_overlap:
        # If there's only one overlapping word, it must be long or very specific
        if len(meaningful_overlap) > 1:
            return True
        # If only one word overlaps, ensure it's not a common word and has high score
        if score >= 0.6:
            return True

    # Higher threshold for generic matches to avoid "how are you" -> mouse repair
    return score >= 0.75


def _looks_like_generic_refusal(text: str) -> bool:
    normalized = (text or "").strip().lower()
    refusal_markers = (
        "i can't provide specific solutions",
        "i cannot provide specific solutions",
        "i'm sorry, but i can't provide specific solutions",
        "i can guide you through some general troubleshooting steps",
        "contact support directly",
        "would you like me to do that",
    )
    return any(marker in normalized for marker in refusal_markers)


def _looks_like_generic_greeting_reply(text: str) -> bool:
    return bool(_GENERIC_GREETING_REPLY_RE.match(text or ""))


def get_agent_reply(
    user_message: str,
    history: list[dict],
    context_chunks: list["KnowledgeChunk"],
    custom_instructions: str | None = None,
) -> tuple[str, bool, dict | None]:
    """
    Call the configured LLM and return the assistant's reply.

    Parameters
    ----------
    user_message:
        The latest user message (already appended to *history* by the caller).
    history:
        Full conversation so far: list of {"role": "user"|"assistant", "content": str}.
        The last entry should be the current user message.
    context_chunks:
        Knowledge base entries retrieved by the RAG pipeline.
    """
    knowledge = build_knowledge_block(context_chunks)
    has_custom_instructions = bool((custom_instructions or "").strip())
    if has_custom_instructions:
        system_content = _CUSTOM_SYSTEM_TEMPLATE.format(
            custom_instructions=custom_instructions.strip(),
            knowledge=knowledge,
        )
    else:
        system_content = _SYSTEM_TEMPLATE.format(
            name=settings.AGENT_NAME,
            company=settings.AGENT_COMPANY,
            custom_instructions="No additional admin prompt configured.",
            knowledge=knowledge,
        )

    if not has_custom_instructions and _is_service_query(user_message):
        return _service_overview_reply(), False, None

    if not has_custom_instructions and _is_vague_problem_statement(user_message):
        return _clarify_problem_reply(), False, None

    api_key = _openai_api_key()
    llm_available = bool(settings.LLM_BASE_URL or api_key)

    # Only short-circuit to raw KB text when the LLM is NOT available.
    # When LLM is available, always route through it so it can rephrase the
    # KB content into a natural reply instead of pasting the CSV cell.
    if not llm_available and _should_use_direct_knowledge_reply(user_message, context_chunks):
        if not (has_custom_instructions and not _looks_like_problem(user_message)):
            res, esc = _direct_rag_fallback(user_message, context_chunks, history)
            return res, esc or (_says_solution_failed(user_message) and _looks_like_problem(user_message)), None

    messages = [{"role": "system", "content": system_content}] + history[-12:]

    try:
        if not llm_available:
            res, esc = _direct_rag_fallback(user_message, context_chunks, history)
            return res, esc, None

        if (
            settings.LLM_BASE_URL
            and settings.LLM_BASE_URL.rstrip("/") == settings.LIVE_COACH_LLM_BASE_URL.rstrip("/")
        ):
            ready, reason = ensure_live_coach_server()
            if not ready:
                print(f"[Agent] Local Phi server unavailable: {reason}")
                res, esc = _direct_rag_fallback(user_message, context_chunks, history)
                return res, esc, None

        from openai import OpenAI

        client_kwargs: dict = {}
        if settings.LLM_BASE_URL:
            client_kwargs["base_url"] = settings.LLM_BASE_URL
        client_kwargs["api_key"] = api_key or "local"

        client = OpenAI(**client_kwargs)
        response = client.chat.completions.create(
            model=settings.LLM_MODEL,
            messages=messages,
            **chat_completion_options(settings.LLM_MODEL, 1000, temperature=0.7),
        )
        cleaned = _clean(response.choices[0].message.content)
        usage = usage_from_chat_response(response, settings.LLM_MODEL)
        if not cleaned:
            res, esc = _direct_rag_fallback(user_message, context_chunks, history)
            return res, esc, usage

        # If the LLM produced a generic greeting but the user is mid-troubleshooting
        # (or clearly asked a real question), override with a useful answer.
        active = _is_active_troubleshooting(history)
        if _looks_like_generic_greeting_reply(cleaned) and (
            not _is_greeting_or_smalltalk(user_message) or active
        ):
            res, esc = _direct_rag_fallback(user_message, context_chunks, history)
            return res, esc, usage

        # Check if LLM explicitly suggests escalation
        llm_suggests_esc = (_looks_like_problem(user_message) or active) and any(
            x in cleaned.lower()
            for x in ["escalate", "contact support", "talk to a human", "speak to a manager"]
        )

        # If the user said the last fix didn't work, force an escalation flag so
        # the UI shows the "Escalate to manager" button even if the LLM didn't
        # explicitly say it.
        if active and _says_solution_failed(user_message):
            llm_suggests_esc = True

        if _looks_like_generic_refusal(cleaned) and context_chunks:
            if has_custom_instructions:
                return cleaned, llm_suggests_esc, usage
            res, esc = _direct_rag_fallback(user_message, context_chunks, history)
            return res, esc or llm_suggests_esc, usage

        return cleaned, llm_suggests_esc, usage

    except Exception as exc:
        print(f"[Agent] LLM error: {exc}")
        res, esc = _direct_rag_fallback(user_message, context_chunks, history)
        return res, esc, None
