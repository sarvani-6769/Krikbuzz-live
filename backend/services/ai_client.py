"""Configurable LLM client supporting OpenAI, Gemini, and graceful fallback."""

import logging
import requests
from config import Config

logger = logging.getLogger(__name__)


def is_llm_configured() -> bool:
    provider = Config.AI_PROVIDER
    if provider == "openai" and Config.OPENAI_API_KEY:
        return True
    if provider == "gemini" and Config.GEMINI_API_KEY:
        return True
    return False


def call_llm(
    system_prompt: str,
    user_prompt: str,
    max_tokens: int = 200,
    temperature: float = 0.2,
    timeout: float = 8.0,
) -> str | None:
    """
    Invoke the configured LLM provider and return the text response, or None if unavailable/error.
    API keys are read strictly from server environment variables.
    """
    provider = Config.AI_PROVIDER

    if provider == "openai" and Config.OPENAI_API_KEY:
        try:
            resp = requests.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {Config.OPENAI_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": Config.OPENAI_MODEL,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    "max_tokens": max_tokens,
                    "temperature": temperature,
                },
                timeout=timeout,
            )
            resp.raise_for_status()
            data = resp.json()
            return data["choices"][0]["message"]["content"].strip()
        except Exception as exc:
            logger.warning("OpenAI API call failed, using fallback: %s", exc)
            return None

    if provider == "gemini" and Config.GEMINI_API_KEY:
        try:
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{Config.GEMINI_MODEL}:generateContent"
            )
            resp = requests.post(
                url,
                params={"key": Config.GEMINI_API_KEY},
                headers={"Content-Type": "application/json"},
                json={
                    "systemInstruction": {"parts": [{"text": system_prompt}]},
                    "contents": [{"parts": [{"text": user_prompt}]}],
                    "generationConfig": {
                        "maxOutputTokens": max_tokens,
                        "temperature": temperature,
                    },
                },
                timeout=timeout,
            )
            resp.raise_for_status()
            data = resp.json()
            candidates = data.get("candidates", [])
            if candidates:
                parts = candidates[0].get("content", {}).get("parts", [])
                if parts:
                    return parts[0].get("text", "").strip()
            return None
        except Exception as exc:
            logger.warning("Gemini API call failed, using fallback: %s", exc)
            return None

    return None
