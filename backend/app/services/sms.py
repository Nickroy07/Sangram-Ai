"""Outbound SMS abstraction and E.164 helpers for mobile OTP flows.

`disabled` (default) safely turns off mobile login/linking when no SMS provider
is configured. `console` is strictly isolated from production and never logs
OTP codes, credentials, or full phone numbers.
"""

import logging
import re
from typing import Protocol

from app.core.config import get_settings
from app.core.errors import ServiceUnavailableError, ValidationError

logger = logging.getLogger("sangram_ai.sms")

_E164_RE = re.compile(r"^\+[1-9][0-9]{6,14}$")
_CC_RE = re.compile(r"^\+?[1-9][0-9]{0,3}$")
_NATIONAL_CLEAN_RE = re.compile(r"[\s\-().]+")


def normalize_e164(country_code: str, national_number: str) -> str:
    """Normalize a country code + national number into strict E.164 format."""
    cc_raw = (country_code or "").strip()
    num_raw = _NATIONAL_CLEAN_RE.sub("", (national_number or "").strip())

    if not cc_raw:
        raise ValidationError("Please select a country code.")
    if not _CC_RE.match(cc_raw):
        raise ValidationError("Enter a valid country code (for example, +91 or +1).")

    cc_digits = cc_raw.lstrip("+")
    if not num_raw or not num_raw.isdigit():
        raise ValidationError("Enter a valid mobile number using digits only.")

    # Strip a single leading trunk '0' commonly typed in national format (e.g. 09876543210).
    if len(num_raw) > 1 and num_raw.startswith("0"):
        num_raw = num_raw.lstrip("0")

    e164 = f"+{cc_digits}{num_raw}"
    if not _E164_RE.match(e164):
        raise ValidationError("Enter a valid mobile number including country code.")
    return e164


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


class ConsoleTestSmsSender:
    """Non-production stub sender. Never logs OTP codes or full phone numbers."""

    enabled: bool = True

    async def send_otp(self, to_e164: str, code: str, expires_minutes: int) -> None:
        s = get_settings()
        if s.ENVIRONMENT == "production":
            raise ServiceUnavailableError(
                "Mobile verification is disabled: test SMS sender cannot run in production."
            )
        logger.info(
            "SMS OTP simulated for %s (expires in %s minutes); code and full number redacted.",
            mask_phone(to_e164),
            expires_minutes,
        )


def build_sms_sender() -> ISmsSender:
    s = get_settings()
    if s.SMS_BACKEND == "console" and s.ENVIRONMENT != "production":
        return ConsoleTestSmsSender()
    return DisabledSmsSender()
