"""Dedicated Groq Free project. No provider selection, tool use, retries or fallback."""
import asyncio
import logging
import time
from types import MappingProxyType

import httpx

from app.core.errors import ForbiddenError, ServiceUnavailableError
from app.services.battle_engine import STAGES, build_synthesis_prompt, build_turn_prompt

MODELS = MappingProxyType({
    "oss120": "openai/gpt-oss-120b",
    "oss20": "openai/gpt-oss-20b",
    "qwen27": "qwen/qwen3.8-27b",
})
_unavailable: set[str] = set()
_held = False
check_status = "pending"
logger = logging.getLogger("sangram_ai.groq")
MAX_COMPLETION = 900
MINUTE_TOKENS = 7200
BATTLE_TOKENS = 15000


def fit_transcript(lines, budget=3300):
    """Keep long, multilingual turns from crowding out the question or synthesis.

    Limit only the replayed excerpts, preserving the original private record.
    """
    if not lines or sum(len(line.encode()) + 2 for line in lines) <= budget:
        return lines
    width = budget // len(lines) - 2
    return [line if len(line.encode()) <= width else line.encode()[:width - 3].decode(errors="ignore") + "…"
            for line in lines]


class TurnBudget:
    """One worker per battle. Models are distinct and take sequential turns.

    Reserve a conservative input bound plus generation before sending. Use
    actual total tokens (including reasoning) once reported. At most five calls
    and 15k tokens per model per battle, across ten cloud battles per day.
    """
    def __init__(self, charge):
        self.charge = charge
        self.usage = {}
        self.pause_until = {}

    async def reserve(self, model, system, prompt):
        estimate = len(system.encode()) + len(prompt.encode()) + 128 + MAX_COMPLETION
        events = self.usage.setdefault(model, [])
        if (estimate > MINUTE_TOKENS or len(events) >= 5
                or sum(e[1] for e in events) + estimate > BATTLE_TOKENS):
            raise ServiceUnavailableError("The free token safety margin was reached.")
        now = time.monotonic()
        recent = [e for e in events if e[0] > now - 62]
        until = self.pause_until.get(model, now)
        if sum(e[1] for e in recent) + estimate > MINUTE_TOKENS:
            until = max(until, recent[-1][0] + 62)
        if until > now:
            await asyncio.sleep(until - now)
        # Recheck cancellation and the durable cap AFTER any wait, outside of I/O.
        await self.charge()
        events.append((time.monotonic(), estimate))

    def record(self, model, data, headers):
        events = self.usage[model]
        used = (data.get("usage") or {}).get("total_tokens")
        if isinstance(used, int) and used > 0:
            events[-1] = (time.monotonic(), used)
            if sum(e[1] for e in events) > BATTLE_TOKENS:
                raise ServiceUnavailableError("Unexpected token usage.")
        left = headers.get("x-ratelimit-remaining-tokens")
        if left is not None and (not left.isdecimal() or int(left) < 3200):
            self.pause_until[model] = time.monotonic() + 62


def permitted(settings, mode="live"):
    return (not _held and settings.ENVIRONMENT == "production" and settings.PUBLIC_PREVIEW
            and settings.PREVIEW_GOOGLE_ACCOUNTS and settings.GROQ_PREVIEW_MODE == mode
            and settings.FREE_ONLY and not settings.PUBLIC_FREE_BATTLES_ENABLED
            and not settings.INTERNAL_FREE_TRIAL_ENABLED and not settings.OPENROUTER_API_KEY
            and settings.GROQ_PREVIEW_KEY.get_secret_value().startswith("gsk_"))


def available(settings, model_id, mode="live"):
    return model_id in MODELS and model_id not in _unavailable and permitted(settings, mode)


def route(settings, model_id, mode="live"):
    if not available(settings, model_id, mode):
        raise ForbiddenError("This model is not available for free battles.")
    return "groq", MODELS[model_id], settings.GROQ_PREVIEW_KEY.get_secret_value()


async def _send(settings, model_id, system, prompt, *, mode, budget=None):
    global _held
    _, model, key = route(settings, model_id, mode)
    system += (" Reply in the language of the original question. Keep each turn under 75 words, "
               "or under 150 words for the final synthesis. Use plain text.")
    # Qwen instruct mode returns final text without spending the turn budget on thinking.
    options = ({"reasoning_effort": "none"} if model_id == "qwen27"
               else {"reasoning_effort": "low", "include_reasoning": False})
    if budget is not None:
        await budget.reserve(model_id, system, prompt)
        route(settings, model_id, mode)
    async with httpx.AsyncClient(timeout=40, trust_env=False, follow_redirects=False) as client:
        response = await client.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": "Bearer " + key},
            json={"model": model, "max_completion_tokens": MAX_COMPLETION, **options, "messages": [
                      {"role": "system", "content": system}, {"role": "user", "content": prompt}]},
        )
    if response.status_code in (403, 404):
        # A retired or restricted model should not disable unrelated matchups.
        _unavailable.add(model_id)
    if response.status_code in (401, 402):
        _held = True
    if response.status_code != 200:
        logger.warning("Groq beta stopped at HTTP %d", response.status_code)
        raise ServiceUnavailableError("Free inference is unavailable.")
    # Secondary drift check only. Billing protection comes from the free organization.
    # Never continue on a response with missing limits or an unexpected route.
    requests = response.headers.get("x-ratelimit-limit-requests", "")
    tokens = response.headers.get("x-ratelimit-limit-tokens", "")
    if requests != "100" or tokens != "8000":
        _held = True
        logger.warning("Groq beta stopped because rate limits differ from the Free project")
        raise ServiceUnavailableError("The free project limits could not be confirmed.")
    data = response.json()
    if budget is not None:
        budget.record(model_id, data, response.headers)
    if data.get("model") != model:
        _held = True
        raise ServiceUnavailableError("The requested free model was unavailable.")
    choice = data["choices"][0]
    text = choice["message"].get("content")
    if choice.get("finish_reason") != "stop" or not isinstance(text, str) or not text.strip():
        raise ServiceUnavailableError("The model did not finish its answer.")
    return text.strip()


async def complete(settings, model_id, system, prompt):
    return await _send(settings, model_id, system, prompt, mode="live")


async def check_pair(settings):
    """Run only in explicit check mode with the public battle router unmounted."""
    global check_status
    topic = "Should a community garden plant herbs or tomatoes in its first season?"
    transcript = []
    try:
        for stage in STAGES.values():
            prompt = "\n".join(transcript + [build_turn_prompt(topic, None, stage)])
            turns = await asyncio.gather(*(
                _send(settings, alias, f"You are speaker {speaker}. Argue for {crop}.", prompt, mode="check")
                for alias, speaker, crop in zip(("oss120", "qwen27"), "AB", ("herbs", "tomatoes"), strict=True)
            ))
            transcript.extend(f"Round {stage.round} {s}: {t}" for s, t in zip("AB", turns, strict=True))
        await _send(settings, "oss20", "Write a neutral final synthesis.",
                    build_synthesis_prompt(topic, None, transcript), mode="check")
        check_status = "passed"
        logger.info("Groq beta passed four rounds and synthesis")
    except Exception as exc:
        check_status = "failed"
        logger.warning("Groq beta check stopped after %d turns (%s)", len(transcript), type(exc).__name__)
