"""Dedicated chat moderation service (AI + safe deterministic fallback)."""

import re
from services.ai_client import call_llm, is_llm_configured

# Targeted abuse/profanity/harassment/threat patterns.
# Designed to avoid false positives on cricket slang ("smash", "destroy", "killer shot").
_ABUSIVE_PATTERNS = [
    r"\bf+[\W_]*u+[\W_]*c+[\W_]*k\w*",
    r"\bs+[\W_]*h+[\W_]*i+[\W_]*t+\w*",
    r"\bb+[\W_]*i+[\W_]*t+[\W_]*c+[\W_]*h\w*",
    r"\ba+[\W_]*s+[\W_]*s+[\W_]*h+[\W_]*o+[\W_]*l+[\W_]*e\w*",
    r"\bb+[\W_]*a+[\W_]*s+[\W_]*t+[\W_]*a+[\W_]*r+[\W_]*d\w*",
    r"\bc+[\W_]*u+[\W_]*n+[\W_]*t+\w*",
    r"\bd+[\W_]*i+[\W_]*c+[\W_]*k+(?:head)?\b",
    r"\bs+[\W_]*l+[\W_]*u+[\W_]*t+\w*",
    r"\bw+[\W_]*h+[\W_]*o+[\W_]*r+[\W_]*e+\w*",
    r"\bn+[\W_]*i+[\W_]*g+[\W_]*g+(?:er|a)\w*",
    r"\bf+[\W_]*a+[\W_]*g+(?:got|ot)?\b",
    r"\br+[\W_]*e+[\W_]*t+[\W_]*a+[\W_]*r+[\W_]*d\w*",
    r"\b(idiot|idiots|moron|morons|loser|losers|dumbass|scumbag|trashbag|stupid\s+(?:fan|player|team|guy|idiot|fool))\b",
    r"\byou\s+(?:are|'re)\s+(?:an?\s+)?(?:idiot|stupid|dumb|moron|loser|pathetic|trash|garbage|useless)\b",
    r"\b(?:shut\s+up|go\s+to\s+hell|kill\s+yourself|kys|i\s+will\s+kill\s+you|hate\s+you\s+all|die\s+you)\b",
    r"\bmotherf\w*",
    r"\bdumb\s*ass\b",
    r"\bbullshit\b",
]

_COMPILED_PATTERNS = [re.compile(p, re.IGNORECASE) for p in _ABUSIVE_PATTERNS]

_LEET_MAP = str.maketrans(
    {
        "@": "a",
        "4": "a",
        "3": "e",
        "1": "i",
        "!": "i",
        "0": "o",
        "$": "s",
        "5": "s",
        "7": "t",
    }
)


def _normalize(text: str) -> str:
    return text.lower().translate(_LEET_MAP)


def fallback_moderate(text: str) -> tuple[bool, str]:
    """
    Returns (is_allowed, reason).
    Safe deterministic fallback when LLM is unavailable or fails.
    """
    cleaned = text.strip()
    if not cleaned:
        return False, "Message cannot be empty."

    normalized = _normalize(cleaned)
    for pattern in _COMPILED_PATTERNS:
        if pattern.search(cleaned) or pattern.search(normalized):
            return False, "Abusive, profane, or harassing language is not allowed."

    return True, "ok"


def moderate_message(text: str) -> tuple[bool, str, str]:
    """
    Check a fan chat message BEFORE storing or broadcasting.
    Returns (is_allowed, reason, provider_used).
    """
    # Always run deterministic pre-screen first so obvious abuse/slurs are blocked immediately
    allowed, reason = fallback_moderate(text)
    if not allowed:
        return False, reason, "policy-filter"

    if is_llm_configured():
        system_prompt = (
            "You are a strict chat moderator for a live cricket match fan chat. "
            "Friendly cricket banter, excitement, and constructive opinions are ALLOWED "
            "(e.g., 'What a shot!', 'Killer yorker!', 'They are crushing it!'). "
            "Abuse, insults directed at people, profanity, slurs, hate speech, harassment, "
            "or threats must be BLOCKED. "
            "Reply ONLY with either 'ALLOW' or 'BLOCK: <short reason>'."
        )
        verdict = call_llm(system_prompt, text, max_tokens=40, temperature=0.0, timeout=4.0)
        if verdict:
            upper = verdict.upper().strip()
            if upper.startswith("BLOCK"):
                parts = verdict.split(":", 1)
                detail = parts[1].strip() if len(parts) > 1 and parts[1].strip() else "Message violates community guidelines."
                return False, detail, "llm"
            if upper.startswith("ALLOW"):
                return True, "ok", "llm"

    return True, "ok", "policy-fallback"
