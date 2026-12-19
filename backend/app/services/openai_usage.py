from __future__ import annotations

from typing import Any


# Standard text token prices, USD per 1M tokens.
# Source checked from official OpenAI model/pricing docs on 2026-05-18.
MODEL_PRICING_USD_PER_1M: dict[str, dict[str, float]] = {
    "gpt-5-nano": {"input": 0.05, "cached_input": 0.005, "output": 0.40},
    "gpt-4o-mini": {"input": 0.15, "cached_input": 0.075, "output": 0.60},
    "gpt-4o-mini-2024-07-18": {"input": 0.15, "cached_input": 0.075, "output": 0.60},
    "gpt-4o": {"input": 2.50, "cached_input": 1.25, "output": 10.00},
    "gpt-4.1-mini": {"input": 0.40, "cached_input": 0.10, "output": 1.60},
    "gpt-4": {"input": 30.00, "cached_input": 30.00, "output": 60.00},
}


def is_gpt5_model(model: str) -> bool:
    normalized = (model or "").lower()
    return normalized.startswith("gpt-5")


def chat_completion_options(
    model: str,
    max_tokens: int,
    temperature: float | None = None,
) -> dict[str, int | float]:
    """Return Chat Completions options accepted by the target model family."""
    if is_gpt5_model(model):
        return {"max_completion_tokens": max_tokens}
    options: dict[str, int | float] = {"max_tokens": max_tokens}
    if temperature is not None:
        options["temperature"] = temperature
    return options


def _get_attr_or_key(obj: Any, name: str, default: Any = None) -> Any:
    if obj is None:
        return default
    if isinstance(obj, dict):
        return obj.get(name, default)
    return getattr(obj, name, default)


def usage_from_chat_response(response: Any, fallback_model: str) -> dict[str, Any] | None:
    usage = _get_attr_or_key(response, "usage")
    if not usage:
        return None

    model = _get_attr_or_key(response, "model", fallback_model) or fallback_model
    prompt_tokens = int(_get_attr_or_key(usage, "prompt_tokens", 0) or 0)
    completion_tokens = int(_get_attr_or_key(usage, "completion_tokens", 0) or 0)
    total_tokens = int(_get_attr_or_key(usage, "total_tokens", prompt_tokens + completion_tokens) or 0)

    prompt_details = _get_attr_or_key(usage, "prompt_tokens_details", None)
    cached_tokens = int(_get_attr_or_key(prompt_details, "cached_tokens", 0) or 0)
    billable_input_tokens = max(prompt_tokens - cached_tokens, 0)

    pricing = MODEL_PRICING_USD_PER_1M.get(model) or MODEL_PRICING_USD_PER_1M.get(fallback_model)
    if pricing:
        input_cost = (billable_input_tokens / 1_000_000) * pricing["input"]
        cached_input_cost = (cached_tokens / 1_000_000) * pricing.get("cached_input", pricing["input"])
        output_cost = (completion_tokens / 1_000_000) * pricing["output"]
        estimated_cost_usd = input_cost + cached_input_cost + output_cost
        pricing_source = "known"
    else:
        estimated_cost_usd = None
        pricing_source = "unknown"

    return {
        "model": model,
        "prompt_tokens": prompt_tokens,
        "cached_prompt_tokens": cached_tokens,
        "completion_tokens": completion_tokens,
        "total_tokens": total_tokens,
        "estimated_cost_usd": round(estimated_cost_usd, 8) if estimated_cost_usd is not None else None,
        "pricing_source": pricing_source,
        "price_per_1m_input_usd": pricing["input"] if pricing else None,
        "price_per_1m_output_usd": pricing["output"] if pricing else None,
    }
