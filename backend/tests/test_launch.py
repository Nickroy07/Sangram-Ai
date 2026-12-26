"""Local-only delivery and deployment checks. No provider calls."""

import aiosmtplib
import httpx
import pytest
from pydantic import SecretStr

from app.core.config import Settings, get_settings
from app.core.errors import ServiceUnavailableError
from app.services.email import build_email_sender
from app.services.sms import build_sms_sender


@pytest.mark.parametrize("changes, expected", [
    (dict(EMAIL_BACKEND="file"), "EMAIL_BACKEND"),
    (dict(SMTP_HOST=""), "SMTP_HOST"),
    (dict(SMTP_STARTTLS=False), "STARTTLS"),
    (dict(SMTP_USE_TLS=True), "SMTP_USE_TLS"),
    (dict(DATABASE_URL="sqlite+aiosqlite://"), "PostgreSQL"),
    (dict(FRONTEND_URL="http://localhost:5173"), "FRONTEND_URL"),
    (dict(ALLOWED_ORIGINS=["https://example.org", "http://localhost:5173"]), "HTTPS"),
])
def test_production_contract(changes, expected):
    config = dict(ENVIRONMENT="production", SECRET_KEY="x"*40, COOKIE_SECURE=True,
                  FRONTEND_URL="https://example.org", ALLOWED_ORIGINS=["https://example.org"],
                  EMAIL_BACKEND="smtp", SMTP_HOST="smtp.example.org",
                  DATABASE_URL="postgresql+asyncpg://db.example.org/test")
    with pytest.raises(ValueError, match=expected):
        Settings(**(config | changes))


async def test_public_configuration_returns_only_public_fields(client, monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "GOOGLE_CLIENT_ID", "offline.apps.googleusercontent.com")
    monkeypatch.setattr(s, "EMAIL_BACKEND", "file")
    data = (await client.get("/api/auth/config")).json()
    assert data["google_enabled"] and data["google_client_id"] == s.GOOGLE_CLIENT_ID
    assert data["email_delivery"] == "file"
    assert set(data) == {"google_enabled", "google_client_id", "sms_enabled", "email_delivery",
                         "otp_expire_minutes", "otp_resend_cooldown_seconds"}


async def test_local_delivery_is_outside_web_root(tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), "EMAIL_BACKEND", "file")
    monkeypatch.setattr(get_settings(), "LOCAL_MAIL_DIR", tmp_path)
    await build_email_sender().send("qa@example.org", "Verify", "test message")
    assert "test message" in next(tmp_path.glob("*.txt")).read_text(encoding="utf-8")


async def test_smtp_delivery_and_failure(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "EMAIL_BACKEND", "smtp")
    monkeypatch.setattr(s, "SMTP_HOST", "smtp.example.org")

    async def send(msg, **options):
        assert options["hostname"] == "smtp.example.org" and options["start_tls"]
        assert str(msg["To"]) == "qa@example.org"
        if msg["Subject"] == "Fail":
            raise aiosmtplib.SMTPException("private relay error")
        return {}, "accepted"

    monkeypatch.setattr(aiosmtplib, "send", send)
    sender = build_email_sender()
    await sender.send("qa@example.org", "Verify", "test message")
    with pytest.raises(ServiceUnavailableError) as exc:
        await sender.send("qa@example.org", "Fail", "test message")
    assert "private relay" not in str(exc.value)


async def test_twilio_delivery_and_rejection(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "SMS_BACKEND", "twilio")
    monkeypatch.setattr(s, "TWILIO_ACCOUNT_SID", "AC" + "0"*32)
    monkeypatch.setattr(s, "TWILIO_API_KEY_SID", "SK" + "1"*32)
    monkeypatch.setattr(s, "TWILIO_MESSAGING_SERVICE_SID", "MG" + "2"*32)
    monkeypatch.setattr(s, "TWILIO_API_KEY_SECRET", SecretStr(""))
    assert not build_sms_sender().enabled
    monkeypatch.setattr(s, "TWILIO_API_KEY_SECRET", SecretStr("fixture-only"))
    sender = build_sms_sender()
    assert sender.enabled
    status = "accepted"

    async def post(self, url, auth, data):
        assert url == f"https://api.twilio.com/2010-04-01/Accounts/{s.TWILIO_ACCOUNT_SID}/Messages.json"
        assert auth == (s.TWILIO_API_KEY_SID, "fixture-only")
        assert data["To"] == "+919155550101" and "003456" in data["Body"]
        assert data["MessagingServiceSid"] == s.TWILIO_MESSAGING_SERVICE_SID
        assert data["ValidityPeriod"] == "300"
        return httpx.Response(201, request=httpx.Request("POST", url), json={"sid":"fixture","status":status})

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    await sender.send_otp("+919155550101", "003456", 5)
    status = "failed"
    with pytest.raises(ServiceUnavailableError):
        await sender.send_otp("+919155550101", "003456", 5)


async def test_reset_delivery_failure_keeps_generic_response(client, outbox, monkeypatch):
    async def failed(*args):
        raise ServiceUnavailableError("Delivery failed")

    email = "delivery@example.org"
    registration = {"name": "Mail tester", "email": email, "password": "test-only-123"}
    assert (await client.post("/api/auth/register", json=registration)).status_code == 201
    monkeypatch.setattr(outbox, "send", failed)
    path = "/api/auth/forgot-password"
    known = await client.post(path, json={"email": email})
    unknown = await client.post(path, json={"email": "other@example.org"})
    assert known.is_success and known.status_code == unknown.status_code
    assert known.json() == unknown.json()


def test_launch_check_requires_hold_even_if_a_key_exists(monkeypatch):
    from app.launch_check import capabilities

    settings = get_settings()
    monkeypatch.setattr(settings, "FREE_ONLY", True)
    monkeypatch.setattr(settings, "INTERNAL_FREE_TRIAL_ENABLED", False)
    monkeypatch.setattr(settings, "OPENROUTER_API_KEY", "")
    assert capabilities()["generation hold settings"]
    monkeypatch.setattr(settings, "OPENROUTER_API_KEY", "fixture-only")
    assert not capabilities()["generation hold settings"]
