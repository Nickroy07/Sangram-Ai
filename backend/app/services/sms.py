"""SMS delivery via an approved HTTPS relay. Test senders live only in tests."""

import re
from typing import Protocol

import httpx

from app.core.config import get_settings
from app.core.errors import ServiceUnavailableError, ValidationError

# Countries shown by the two phone forms. Strip only a local trunk prefix,
# never significant zeros or international dial-out prefixes.
_NATIONAL_LENGTHS = {
    "1": (10, 10), "44": (9, 10), "49": (10, 11), "61": (9, 9),
    "65": (8, 8), "91": (10, 10), "971": (9, 9),
}


def normalize_e164(country_code: str, national_number: str) -> str:
    """Normalize a country code + national number into strict E.164 format."""
    cc = country_code.strip().removeprefix("+")
    if cc not in _NATIONAL_LENGTHS:
        raise ValidationError("Select a supported country code.")
    digits = re.sub(r"[\s().-]", "", national_number)
    if cc in {"44", "49", "61", "91", "971"}:
        digits = digits.removeprefix("0")
    minimum, maximum = _NATIONAL_LENGTHS[cc]
    if not re.fullmatch(r"[1-9][0-9]+", digits) or not minimum <= len(digits) <= maximum:
        raise ValidationError("Check the mobile number and selected country code.")
    return f"+{cc}{digits}"


def mask_phone(phone_e164: str) -> str:
    """Return a privacy-safe masked phone string keeping only the last 4 digits."""
    if not phone_e164:
        return ""
    digits = phone_e164.lstrip("+")
    if len(digits) <= 4:
        return "****"
    visible_tail = digits[-4:]
    return f"+{'*' * (len(digits) - 4)}{visible_tail}"


class ISmsSender(Protocol):
    @property
    def enabled(self) -> bool: ...

    async def send_otp(self, to_e164: str, code: str, expires_minutes: int) -> None: ...


class DisabledSmsSender:
    """Safe default when no SMS provider is configured."""

    enabled: bool = False

    async def send_otp(self, to_e164: str, code: str, expires_minutes: int) -> None:
        raise ServiceUnavailableError(
            "Mobile verification is temporarily unavailable because SMS delivery is not configured."
        )


class GatewaySmsSender:
    enabled = True

    def __init__(self, url: httpx.URL, token: str):
        self._url = url
        self._token = token

    async def send_otp(self, to_e164: str, code: str, expires_minutes: int) -> None:
        try:
            async with httpx.AsyncClient(timeout=5, follow_redirects=False, trust_env=False) as client:
                response = await client.post(
                    self._url,
                    headers={"Authorization": f"Bearer {self._token}"},
                    json={"to": to_e164, "code": code, "expires_minutes": expires_minutes},
                )
                response.raise_for_status()
        except (httpx.HTTPError, ValueError):
            # Provider response bodies and HTTP errors may contain personal data.
            raise ServiceUnavailableError("SMS delivery failed. Try again later.") from None


def build_sms_sender() -> ISmsSender:
    s = get_settings()
    token = s.SMS_GATEWAY_TOKEN.get_secret_value().strip()
    if s.SMS_BACKEND == "https" and token and token.isascii() and token.isprintable():
        try:
            url = httpx.URL(s.SMS_GATEWAY_URL)
        except httpx.InvalidURL:
            return DisabledSmsSender()
        if url.scheme == "https" and url.host and not (url.userinfo or url.query or url.fragment):
            return GatewaySmsSender(url, token)
    return DisabledSmsSender()
