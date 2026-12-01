"""Shared Google Gemini client helper for the Recon harness."""

import os
from typing import Any

from google import genai
from google.genai import types

DEFAULT_GEMINI_MODEL = "gemini-3-flash-preview"
FALLBACK_GEMINI_MODELS = (
    "gemini-3.5-flash-lite",
    "gemini-flash-latest",
    "gemini-3-flash-preview",
    "gemini-3.1-pro-preview",
)
REQUEST_TIMEOUT_MS = 6000

_CLIENT_CACHE: dict[str, genai.Client] = {}


def _get_client(api_key: str) -> genai.Client:
    client = _CLIENT_CACHE.get(api_key)
    if client is None:
        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=REQUEST_TIMEOUT_MS),
        )
        _CLIENT_CACHE[api_key] = client
    return client


def get_gemini_api_key() -> str | None:
    """Return configured GEMINI_API_KEY if present and non-placeholder."""
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if not key or key == "your_gemini_api_key_here":
        return None
    return key


def get_masked_api_key() -> str:
    """Return masked representation of the Gemini API key; never expose raw secret."""
    key = get_gemini_api_key()
    if not key:
        return "Not configured"
    if len(key) <= 8:
        return "Configured (****)"
    return f"{key[:4]}...{key[-4:]}"


def get_gemini_model(override_model: str | None = None) -> str:
    """Return active Gemini model name."""
    if override_model and override_model.strip():
        return override_model.strip()
    model = os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip()
    return model or DEFAULT_GEMINI_MODEL


def call_gemini(
    *,
    system_instruction: str,
    user_content: str,
    response_schema: type[Any] | None = None,
    temperature: float = 0.2,
    preferred_model: str | None = None,
) -> tuple[str | None, str, str | None]:
    """Call Gemini with tight timeout, optional structured output, and fast failover."""
    api_key = get_gemini_api_key()
    if not api_key:
        return None, "none", "GEMINI_API_KEY not configured"

    preferred = get_gemini_model(preferred_model)
    candidates = [preferred] + [m for m in FALLBACK_GEMINI_MODELS if m != preferred]
    client = _get_client(api_key)

    config_kwargs: dict[str, Any] = {
        "system_instruction": system_instruction,
        "temperature": temperature,
    }
    if response_schema is not None:
        config_kwargs["response_mime_type"] = "application/json"
        config_kwargs["response_schema"] = response_schema

    last_error = "Unknown Gemini error"
    # Try primary + at most 1 fast fallback for model-specific 404/503/429 errors.
    for model_name in candidates[:2]:
        try:
            resp = client.models.generate_content(
                model=model_name,
                contents=user_content,
                config=types.GenerateContentConfig(**config_kwargs),
            )
            text = (resp.text or "").strip()
            if text:
                return text, model_name, None
            last_error = f"Empty response from {model_name}"
        except Exception as exc:
            last_error = str(exc)
            if any(code in last_error for code in ("503", "429", "404")):
                continue
            return None, model_name, last_error

    return None, candidates[min(1, len(candidates) - 1)], last_error
