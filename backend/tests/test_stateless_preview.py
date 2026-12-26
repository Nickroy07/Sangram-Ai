"""Keep ephemeral storage limited to the explicitly paused, read-only preview."""

import pytest
from pydantic import ValidationError

from app.core.config import Settings


def test_public_preview_never_enables_account_storage():
    common = dict(
        ENVIRONMENT="production", DEBUG=False, SECRET_KEY="x" * 48, FREE_ONLY=True,
        FRONTEND_URL="https://preview.example.org", ALLOWED_ORIGINS=["https://preview.example.org"],
        COOKIE_SECURE=True, SMS_BACKEND="disabled", INTERNAL_FREE_TRIAL_ENABLED=False,
        PUBLIC_FREE_BATTLES_ENABLED=False, DATABASE_URL="sqlite+aiosqlite:///:memory:",
        EMAIL_BACKEND="paused", PUBLIC_PREVIEW=True,
    )
    assert Settings(_env_file=None, **common).PUBLIC_PREVIEW
    for override in (
        dict(DATABASE_URL="sqlite+aiosqlite:///preview.db"),
        dict(PUBLIC_PREVIEW=False, EMAIL_BACKEND="smtp", SMTP_HOST="smtp.example.org"),
        dict(PUBLIC_FREE_BATTLES_ENABLED=True),
        dict(INTERNAL_FREE_TRIAL_ENABLED=True),
        dict(SMS_BACKEND="twilio"),
    ):
        with pytest.raises(ValidationError):
            Settings(_env_file=None, **{**common, **override})
