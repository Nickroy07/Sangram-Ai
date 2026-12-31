"""Server-side model provider gateway. No provider credential is sent to clients."""

import logging
import re
from decimal import Decimal, InvalidOperation
from types import MappingProxyType
from typing import List

import httpx

from app.core.config import get_settings
from app.core.errors import AppErrorCode, AppException, ForbiddenError, ValidationError
from app.schemas.model import ModelProfile
from app.services import groq_preview

logger = logging.getLogger(__name__)

HOLD_MESSAGE = "Live debates are paused pending provider approval."
_PINNED_ROUTES = MappingProxyType({
    "gemma": "google/gemma-4-26b-a4b-it:free",
    "nemotron_lightning": "nvidia/nemotron-3.5-lightning:free",
})
# Preserve the existing catalog interface. Validate it against immutable pins.
FREE_MODELS = dict(_PINNED_ROUTES)


def require_zero_reported_cost(data: dict) -> None:
    """Fail closed if OpenRouter's usage report does not confirm zero credits."""
    try:
        value = data["usage"]["cost"]
        # Decimal alone accepts whitespace, underscores and non-ASCII digits.
        if isinstance(value, (str, int, float, Decimal)) and not isinstance(value, bool):
            literal = str(value)
            if re.fullmatch(r"-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?", literal):
                cost = Decimal(literal)
                if cost.is_finite() and cost.is_zero():
                    return
    except (KeyError, TypeError, ValueError, InvalidOperation):
        pass
    # The price cap is preventive. This response check is a second line of
    # defense, not a refund or proof of the overall account's billed activity.
    logger.error("OpenRouter did not report zero cost; aborting free beta battle.")
    raise AppException(
        code=AppErrorCode.API_FAILURE,
        message="Free provider cost could not be verified. Generation paused for this battle.",
        status_code=502,
        retryable=False,
    )


MODEL_MAP = {
    "chatgpt": ("openai", "gpt-4o-mini"),
    "gemini": ("google", "gemini-3.5-flash"),
    "claude": ("anthropic", "claude-3-5-haiku-latest"),
    "llama": ("groq", "llama-3.3-70b-versatile"),
    "mistral": ("mistral", "mistral-small-latest"),
    "grok": ("xai", "grok-3-mini"),
}


class ModelGatewayService:
    """Resolve the free beta pair and gate every public completion."""

    def __init__(self) -> None:
        self.settings = get_settings()

    def _generation_allowed(self) -> bool:
        if self.settings.ENVIRONMENT == "production":
            from app.services.free_catalog_check import pair_verified
            return (
                self.settings.FREE_ONLY is True
                and self.settings.PUBLIC_FREE_BATTLES_ENABLED is True
                and self.settings.INTERNAL_FREE_TRIAL_ENABLED is False
                and bool(self.settings.OPENROUTER_API_KEY.strip())
                and FREE_MODELS == _PINNED_ROUTES and pair_verified()
            )
        return (
            self.settings.ENVIRONMENT == "test"
            and self.settings.FREE_ONLY is True
            and self.settings.INTERNAL_FREE_TRIAL_ENABLED is True
        )

    def _check_route(self, model_id: str, provider: str, api_model: str) -> None:
        if not self._generation_allowed():
            raise ForbiddenError(HOLD_MESSAGE)
        if (provider != "openrouter" or not api_model
                or _PINNED_ROUTES.get(model_id) != api_model
                or FREE_MODELS.get(model_id) != api_model):
            raise ValidationError("Selected model is unavailable for the free beta.")

    def provider_for(self, model_id: str) -> tuple[str, str, str]:
        if self.settings.GROQ_PREVIEW_MODE != "off":
            return groq_preview.route(self.settings, model_id)
        # Both create/retry and BudgetedGateway call this before recording usage.
        if self.settings.FREE_ONLY and model_id not in _PINNED_ROUTES:
            raise ValidationError("Selected model is not configured for the free beta.")
        api_model = FREE_MODELS.get(model_id, "")
        self._check_route(model_id, "openrouter", api_model)
        key = self.settings.OPENROUTER_API_KEY.strip()
        if not key:
            raise ValidationError("Selected free provider is unavailable.")
        return "openrouter", api_model, key

    async def get_active_models(self) -> List[ModelProfile]:
        from app.api.v1.models import MODELS_CATALOG

        if self.settings.GROQ_PREVIEW_MODE == "live":
            return [m.model_copy(update={"is_available": groq_preview.available(self.settings, m.id)})
                    for m in MODELS_CATALOG if m.id in groq_preview.MODELS
                    and m.apiModel == groq_preview.MODELS[m.id] and m.provider == "Groq"]

        result = []
        for model in MODELS_CATALOG:
            if not self.settings.FREE_ONLY and self.settings.ENVIRONMENT != "production":
                # Legacy local metadata only. No direct adapter is eligible.
                if model.id in MODEL_MAP:
                    result.append(model.model_copy(update={"is_available": False}))
                continue
            if model.id not in _PINNED_ROUTES:
                continue
            available = False
            if model.provider == "OpenRouter" and model.apiModel == _PINNED_ROUTES[model.id]:
                try:
                    self.provider_for(model.id)
                except (ForbiddenError, ValidationError):
                    pass
                else:
                    available = True
            fields = {"is_available": available}
            if not self._generation_allowed():
                fields["desc"] = HOLD_MESSAGE
            result.append(model.model_copy(update=fields))
        return result

    async def _complete_gemini(
        self, api_model: str, key: str, system_prompt: str, prompt: str
    ) -> str:
        """Legacy adapter retained for isolated SDK regression tests only."""
        if self.settings.ENVIRONMENT != "test" or not self._generation_allowed():
            raise ForbiddenError(HOLD_MESSAGE)
        try:
            from google import genai
            from google.genai import errors as genai_errors
            from google.genai import types

            client = genai.Client(api_key=key)
            config = types.GenerateContentConfig(
                system_instruction=system_prompt if system_prompt else None,
                temperature=0.6,
                max_output_tokens=1200,
            )
            response = await client.aio.models.generate_content(
                model=api_model,
                contents=prompt,
                config=config,
            )
            text = response.text or ""
            if text and text.strip():
                return text.strip()
            raise AppException(
                code=AppErrorCode.EMPTY_RESPONSE,
                message="Google Gemini returned an empty response.",
                status_code=502,
                retryable=True,
            )
        except genai_errors.APIError as exc:
            status = exc.code or 502
            raw_msg = exc.message or "Google Gemini provider failure."
            logger.warning("Gemini API error (status %s): %s", status, raw_msg)
            if status == 429:
                raise AppException(
                    code=AppErrorCode.RATE_LIMIT,
                    message=f"Gemini rate limit or quota exhausted: {raw_msg}",
                    status_code=429,
                    retryable=True,
                    details={"provider": "google", "model": api_model, "providerStatus": 429},
                ) from exc
            elif status in (400, 401, 403):
                raise AppException(
                    code=AppErrorCode.AUTH_FAILED if status in (401, 403) else AppErrorCode.VALIDATION_ERROR,
                    message=f"Gemini authentication or request rejected: {raw_msg}",
                    status_code=status,
                    retryable=False,
                    details={"provider": "google", "model": api_model, "providerStatus": status},
                ) from exc
            elif status == 404:
                raise AppException(
                    code=AppErrorCode.NOT_FOUND,
                    message=f"Gemini model '{api_model}' not found or no longer available: {raw_msg}",
                    status_code=404,
                    retryable=False,
                    details={"provider": "google", "model": api_model, "providerStatus": 404},
                ) from exc
            elif status == 503:
                if api_model != "gemini-3.5-flash-lite":
                    try:
                        logger.info("Retrying Gemini with fallback gemini-3.5-flash-lite")
                        res = await client.aio.models.generate_content(
                            model="gemini-3.5-flash-lite",
                            contents=prompt,
                            config=config,
                        )
                        fallback_text = res.text or ""
                        if fallback_text and fallback_text.strip():
                            return fallback_text.strip()
                    except Exception as fallback_exc:
                        logger.warning("Gemini fallback also failed: %s", fallback_exc)
                raise AppException(
                    code=AppErrorCode.SERVICE_UNAVAILABLE,
                    message=f"Gemini is temporarily experiencing high demand: {raw_msg}",
                    status_code=503,
                    retryable=True,
                    details={"provider": "google", "model": api_model, "providerStatus": 503},
                ) from exc
            else:
                raise AppException(
                    code=AppErrorCode.API_FAILURE,
                    message=f"Gemini provider error ({status}): {raw_msg}",
                    status_code=502,
                    retryable=True,
                    details={"provider": "google", "model": api_model, "providerStatus": status},
                ) from exc
        except (AppException, ValidationError):
            raise
        except Exception as exc:
            logger.info("Official GenAI SDK call failed (%s), trying HTTP fallback", exc)

        # Secure HTTP fallback with x-goog-api-key header (never in query params)
        timeout = httpx.Timeout(90, connect=10)
        async with httpx.AsyncClient(timeout=timeout) as client:
            try:
                response = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{api_model}:generateContent",
                    headers={"x-goog-api-key": key},
                    json={
                        "system_instruction": {"parts": [{"text": system_prompt}]},
                        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.6, "maxOutputTokens": 1200},
                    },
                )
                data = response.json()
                response.raise_for_status()
                text = "\n".join(part.get("text", "") for part in data["candidates"][0]["content"]["parts"])
                if text and text.strip():
                    return text.strip()
            except httpx.HTTPStatusError as exc:
                status = exc.response.status_code
                err_msg = exc.response.text[:200]
                code = AppErrorCode.RATE_LIMIT if status == 429 else AppErrorCode.API_FAILURE
                raise AppException(
                    code=code,
                    message=f"Gemini request failed ({status}): {err_msg}",
                    status_code=429 if status == 429 else 502,
                    retryable=status in (429, 503),
                    details={"provider": "google", "model": api_model, "providerStatus": status},
                ) from exc
            except httpx.TimeoutException as exc:
                raise AppException(
                    code=AppErrorCode.TIMEOUT,
                    message="Google Gemini timed out. Retry the battle.",
                    status_code=504,
                    retryable=True,
                ) from exc

        raise AppException(
            code=AppErrorCode.EMPTY_RESPONSE,
            message="Google Gemini returned an empty response.",
            status_code=502,
            retryable=True,
        )

    async def complete(self, model_id: str, system_prompt: str, user_message: str, history: str = "") -> str:
        if self.settings.GROQ_PREVIEW_MODE != "off":
            prompt = f"{history}\n\n{user_message}" if history else user_message
            return await groq_preview.complete(self.settings, model_id, system_prompt, prompt)
        provider, api_model, key = self.provider_for(model_id)
        self._check_route(model_id, provider, api_model)
        prompt = f"{history}\n\n{user_message}" if history else user_message

        if provider == "google":
            return await self._complete_gemini(api_model, key, system_prompt, prompt)

        timeout = httpx.Timeout(90, connect=10)
        async with httpx.AsyncClient(timeout=timeout) as client:
            try:
                if provider in {"openai", "groq", "mistral", "xai", "openrouter"}:
                    base = {
                        "openai": "https://api.openai.com/v1/chat/completions",
                        "openrouter": "https://openrouter.ai/api/v1/chat/completions",
                        "groq": "https://api.groq.com/openai/v1/chat/completions",
                        "mistral": "https://api.mistral.ai/v1/chat/completions",
                        "xai": "https://api.x.ai/v1/chat/completions",
                    }[provider]
                    headers = {"Authorization": f"Bearer {key}"}
                    if provider == "openrouter":
                        headers["HTTP-Referer"] = self.settings.FRONTEND_URL
                        headers["X-Title"] = "Sangram AI"
                    # Recheck after async client setup, immediately before sending.
                    self._check_route(model_id, provider, api_model)
                    response = await client.post(
                        base,
                        headers=headers,
                        json={
                            **({"provider": {"allow_fallbacks": False,
                                             "max_price": {"prompt": 0, "completion": 0, "request": 0}}}
                               if provider == "openrouter" else {}),
                            "model": api_model,
                            "temperature": 0.6,
                            "max_tokens": 1200,
                            "messages": [
                                {"role": "system", "content": system_prompt},
                                {"role": "user", "content": prompt},
                            ],
                        },
                    )
                    response.raise_for_status()
                    # A tiny nonzero JSON number must not round down to float zero.
                    try:
                        data = response.json(parse_float=Decimal)
                    except (ValueError, InvalidOperation):
                        data = {}
                    try:
                        require_zero_reported_cost(data)
                    except AppException:
                        if self.settings.ENVIRONMENT == "production":
                            from app.services.free_catalog_check import suspend_generation
                            suspend_generation()
                        raise
                    text = data["choices"][0]["message"]["content"]
                elif provider == "anthropic":
                    response = await client.post(
                        "https://api.anthropic.com/v1/messages",
                        headers={"x-api-key": key, "anthropic-version": "2023-06-01"},
                        json={
                            "model": api_model,
                            "max_tokens": 1200,
                            "temperature": 0.6,
                            "system": system_prompt,
                            "messages": [{"role": "user", "content": prompt}],
                        },
                    )
                    data = response.json()
                    response.raise_for_status()
                    text = "\n".join(item.get("text", "") for item in data.get("content", []))
                else:
                    raise ValidationError(f"Unknown provider: {provider}")
            except httpx.TimeoutException as exc:
                raise AppException(
                    code=AppErrorCode.TIMEOUT,
                    message=f"{provider.title()} timed out. Retry the battle.",
                    status_code=504,
                    retryable=True,
                ) from exc
            except httpx.HTTPStatusError as exc:
                status = exc.response.status_code
                message = f"{provider.title()} request failed. Check API key and quota."
                code = AppErrorCode.RATE_LIMIT if status == 429 else AppErrorCode.API_FAILURE
                raise AppException(
                    code=code,
                    message=message,
                    status_code=429 if status == 429 else 502,
                    retryable=status == 429,
                    details={"provider": provider, "providerStatus": status},
                ) from exc
            except (KeyError, IndexError, TypeError) as exc:
                raise AppException(
                    code=AppErrorCode.EMPTY_RESPONSE,
                    message="The model provider returned no usable answer.",
                    status_code=502,
                    retryable=True,
                ) from exc

        if not isinstance(text, str) or not text.strip():
            raise AppException(
                code=AppErrorCode.EMPTY_RESPONSE,
                message="The model provider returned an empty answer.",
                status_code=502,
                retryable=True,
            )
        return text.strip()
