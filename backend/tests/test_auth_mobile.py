"""Tests for mobile OTP linking, login, throttling, SMS isolation, and reversible migration."""

import logging
import httpx
from pydantic import SecretStr
import subprocess
import tempfile
import sys
import time
from datetime import timedelta
from pathlib import Path

import pytest
from sqlalchemy import select, update

from app.api.deps import get_sms_sender
from app.core.config import Settings, get_settings
from app.core.errors import ServiceUnavailableError, ValidationError
from app.db.auth_models import OtpChallenge
from app.proposals.entities import User
from app.services.common import utcnow
from app.services.sms import build_sms_sender, DisabledSmsSender, mask_phone, normalize_e164

TEST_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com"


class FakeSmsOutbox:
    """In-memory test SMS double confined to tests/."""

    enabled: bool = True

    def __init__(self) -> None:
        self.sent = []

    async def send_otp(self, to_e164: str, code: str, expires_minutes: int) -> None:
        self.sent.append({"to": to_e164, "code": code, "expires_minutes": expires_minutes})

    def last_code(self) -> str:
        return self.sent[-1]["code"]


@pytest.fixture
def sms_outbox(real_app):
    box = FakeSmsOutbox()
    real_app.dependency_overrides[get_sms_sender] = lambda: box
    yield box
    real_app.dependency_overrides.pop(get_sms_sender, None)


def _google_claims(sub="g-sub-mobile-1", email="guser@sangram.ai"):
    return {
        "iss": "https://accounts.google.com",
        "aud": TEST_CLIENT_ID,
        "sub": sub,
        "email": email,
        "email_verified": True,
        "name": "Google Mobile User",
        "iat": int(time.time()),
        "exp": int(time.time()) + 3600,
    }


def test_normalize_e164_and_masking():
    assert normalize_e164("+91", "98765 43210") == "+919876543210"
    assert normalize_e164("91", "098765-43210") == "+919876543210"
    with pytest.raises(ValidationError):
        normalize_e164("+1", "(415) 555-2671")
    assert mask_phone("+919876543210") == "+********3210"

    for cc, num in [("", "9876543210"), ("+0", "9876543210"), ("+91", "abc123"), ("+1", "12")]:
        with pytest.raises(ValidationError):
            normalize_e164(cc, num)


@pytest.mark.parametrize("url", ["", "http://example.org", "https://user:pw@example.org", "https://example.org?t=1"])
def test_incomplete_or_unsafe_sms_gateway(monkeypatch, url):
    settings = get_settings()
    monkeypatch.setattr(settings, "SMS_BACKEND", "https")
    monkeypatch.setattr(settings, "SMS_GATEWAY_URL", url)
    monkeypatch.setattr(settings, "SMS_GATEWAY_TOKEN", SecretStr("unit-test-key"))
    assert not build_sms_sender().enabled


async def test_sms_gateway_contract_and_failure_redaction(monkeypatch, caplog):
    settings = get_settings()
    monkeypatch.setattr(settings, "SMS_BACKEND", "https")
    monkeypatch.setattr(settings, "SMS_GATEWAY_URL", "https://sms.example.org/send")
    monkeypatch.setattr(settings, "SMS_GATEWAY_TOKEN", SecretStr(""))
    assert not build_sms_sender().enabled
    monkeypatch.setattr(settings, "SMS_GATEWAY_TOKEN", SecretStr("unit-test-key"))
    sender = build_sms_sender()
    assert sender.enabled
    number, code = "+919876543210", "045678"
    status = 202

    async def post(self, url, headers, json):
        assert headers["Authorization"] == "Bearer unit-test-key"
        assert json == {"to": number, "code": code, "expires_minutes": 5}
        return httpx.Response(status, request=httpx.Request("POST", url), text=number + code)

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    with caplog.at_level(logging.INFO):
        await sender.send_otp(number, code, 5)
        status = 503
        with pytest.raises(ServiceUnavailableError) as exc:
            await sender.send_otp(number, code, 5)
    for value in [number, code, "unit-test-key"]:
        assert value not in caplog.text + str(exc.value)


def test_production_config_rejects_console_sms_backend():
    with pytest.raises(ValueError) as exc:
        Settings(
            ENVIRONMENT="production",
            DEBUG=False,
            SECRET_KEY="a-very-strong-and-cryptographically-secure-production-key-2026",
            ALLOWED_ORIGINS=["https://sangram.ai"],
            DATABASE_URL="postgresql+asyncpg://prod_user:strong_password@db.prod.internal:5432/sangram",
            COOKIE_SECURE=True,
            EMAIL_BACKEND="smtp",
            SMS_BACKEND="console",
        )
    assert "SMS_BACKEND" in str(exc.value)


@pytest.mark.asyncio
async def test_auth_config_and_disabled_sms_fail_safely(client, real_app, monkeypatch):
    monkeypatch.setattr(get_settings(), "GOOGLE_CLIENT_ID", "")
    real_app.dependency_overrides[get_sms_sender] = lambda: DisabledSmsSender()

    cfg = await client.get("/api/auth/config")
    assert cfg.status_code == 200
    assert cfg.json()["google_enabled"] is False
    assert cfg.json()["google_client_id"] is None
    assert cfg.json()["sms_enabled"] is False

    send = await client.post("/api/auth/mobile/login/send", json={"country_code": "+91", "number": "9876543210"})
    assert send.status_code == 503


async def _register_and_verify(client, outbox, email="mobile@sangram.ai", password="StrongPassword!1"):
    reg = await client.post("/api/auth/register", json={"name": "Mobile User", "email": email, "password": password})
    assert reg.status_code == 201
    code = outbox.last_code()
    ver = await client.post("/api/auth/verify-email", json={"code": code})
    assert ver.status_code == 200
    return password


@pytest.mark.asyncio
async def test_mobile_link_requires_verified_email_and_identity_proof(client, outbox, sms_outbox):
    # Unverified user blocked
    await client.post(
        "/api/auth/register",
        json={"name": "Unverified", "email": "unv@sangram.ai", "password": "StrongPassword!1"},
    )
    res_unv = await client.post(
        "/api/auth/mobile/link/send",
        json={"country_code": "+91", "number": "9876543210", "password": "StrongPassword!1"},
    )
    assert res_unv.status_code == 403
    assert len(sms_outbox.sent) == 0

    # Verify email
    await client.post("/api/auth/verify-email", json={"code": outbox.last_code()})

    # Missing identity confirmation -> 422
    res_no_proof = await client.post(
        "/api/auth/mobile/link/send",
        json={"country_code": "+91", "number": "9876543210"},
    )
    assert res_no_proof.status_code == 422

    # Wrong password -> 422
    res_bad_pw = await client.post(
        "/api/auth/mobile/link/send",
        json={"country_code": "+91", "number": "9876543210", "password": "WrongPassword!9"},
    )
    assert res_bad_pw.status_code == 422

    # Correct password sends OTP
    res_ok = await client.post(
        "/api/auth/mobile/link/send",
        json={"country_code": "+91", "number": "9876543210", "password": "StrongPassword!1"},
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["phone_masked"] == "+********3210"
    assert len(sms_outbox.sent) == 1

    # Verify OTP links phone
    res_ver = await client.post(
        "/api/auth/mobile/link/verify",
        json={"country_code": "+91", "number": "9876543210", "code": sms_outbox.last_code()},
    )
    assert res_ver.status_code == 200

    profile = await client.get("/api/users/me/profile")
    assert profile.json()["phone_verified"] is True
    assert profile.json()["phone_masked"] == "+********3210"
    assert "9876543210" not in str(profile.json())


@pytest.mark.asyncio
async def test_google_only_user_can_link_mobile_with_fresh_google_token(client, sms_outbox, monkeypatch):
    monkeypatch.setattr(get_settings(), "GOOGLE_CLIENT_ID", TEST_CLIENT_ID)
    monkeypatch.setattr(
        "app.services.auth_service.google_id_token.verify_oauth2_token",
        lambda token, req, audience=None: _google_claims(sub="g-sub-1", email="g1@sangram.ai"),
    )
    assert (await client.post("/api/auth/google", json={"credential": "mock-google-token-1"})).status_code == 200

    # Wrong Google subject rejected
    monkeypatch.setattr(
        "app.services.auth_service.google_id_token.verify_oauth2_token",
        lambda token, req, audience=None: _google_claims(sub="other-sub", email="other@sangram.ai"),
    )
    wrong = await client.post(
        "/api/auth/mobile/link/send",
        json={"country_code": "+91", "number": "9155550101", "google_credential": "mock-google-token-other"},
    )
    assert wrong.status_code == 422

    # A valid but stale login token is not fresh confirmation.
    monkeypatch.setattr(
        "app.services.auth_service.google_id_token.verify_oauth2_token",
        lambda token, req, audience=None: {**_google_claims(sub="g-sub-1"), "iat": int(time.time()) - 600},
    )
    stale = await client.post(
        "/api/auth/mobile/link/send",
        json={"country_code": "+91", "number": "9155550101", "google_credential": "mock-google-token-stale"},
    )
    assert stale.status_code == 422
    assert not sms_outbox.sent

    # Matching Google subject succeeds
    monkeypatch.setattr(
        "app.services.auth_service.google_id_token.verify_oauth2_token",
        lambda token, req, audience=None: _google_claims(sub="g-sub-1", email="g1@sangram.ai"),
    )
    ok = await client.post(
        "/api/auth/mobile/link/send",
        json={"country_code": "+91", "number": "9155550101", "google_credential": "mock-google-token-match"},
    )
    assert ok.status_code == 200
    assert len(sms_outbox.sent) == 1


@pytest.mark.asyncio
async def test_duplicate_phone_number_rejected(client, client_b, outbox, sms_outbox):
    pw = await _register_and_verify(client, outbox, email="first_phone@sangram.ai")
    assert (
        await client.post(
            "/api/auth/mobile/link/send",
            json={"country_code": "+91", "number": "9999900001", "password": pw},
        )
    ).status_code == 200
    assert (
        await client.post(
            "/api/auth/mobile/link/verify",
            json={"country_code": "+91", "number": "9999900001", "code": sms_outbox.last_code()},
        )
    ).status_code == 200

    pw2 = await _register_and_verify(client_b, outbox, email="second_phone@sangram.ai")
    dup = await client_b.post(
        "/api/auth/mobile/link/send",
        json={"country_code": "+91", "number": "9999900001", "password": pw2},
    )
    assert dup.status_code == 409


@pytest.mark.asyncio
async def test_mobile_login_generic_for_unknown_and_no_account_created(client, db_factory, sms_outbox):
    res = await client.post("/api/auth/mobile/login/send", json={"country_code": "+91", "number": "9000000001"})
    assert res.status_code == 200
    assert "If this mobile number is linked" in res.json()["message"]
    assert len(sms_outbox.sent) == 0

    async with db_factory() as db_session:
        users = (await db_session.execute(select(User))).scalars().all()
        assert len(users) == 0


@pytest.mark.asyncio
async def test_mobile_login_full_lifecycle_wrong_expired_reused_resend_and_purpose(
    client, client_b, outbox, sms_outbox, db_factory, monkeypatch
):
    s = get_settings()
    monkeypatch.setattr(s, "SMS_RESEND_COOLDOWN_SECONDS", 0)
    monkeypatch.setattr(s, "SMS_PHONE_RATE_LIMIT_MAX", 20)
    monkeypatch.setattr(s, "SMS_IP_RATE_LIMIT_MAX", 20)

    pw = await _register_and_verify(client, outbox, email="login_otp@sangram.ai")
    await client.post(
        "/api/auth/mobile/link/send",
        json={"country_code": "+91", "number": "9876501234", "password": pw},
    )
    link_code = sms_outbox.last_code()

    # Purpose binding: phone_link code cannot log in
    bad_purpose = await client_b.post(
        "/api/auth/mobile/login/verify",
        json={"country_code": "+91", "number": "9876501234", "code": link_code},
    )
    assert bad_purpose.status_code == 422

    # Finish linking
    assert (
        await client.post(
            "/api/auth/mobile/link/verify",
            json={"country_code": "+91", "number": "9876501234", "code": link_code},
        )
    ).status_code == 200

    # Send login OTP #1, then resend OTP #2 -> OTP #1 must be invalidated
    assert (await client_b.post("/api/auth/mobile/login/send", json={"country_code": "+91", "number": "9876501234"})).status_code == 200
    code1 = sms_outbox.last_code()
    assert (await client_b.post("/api/auth/mobile/login/send", json={"country_code": "+91", "number": "9876501234"})).status_code == 200
    code2 = sms_outbox.last_code()

    if code1 != code2:
        superseded = await client_b.post(
            "/api/auth/mobile/login/verify",
            json={"country_code": "+91", "number": "9876501234", "code": code1},
        )
        assert superseded.status_code == 422

    # Wrong code increments attempts
    wrong = "000000" if code2 != "000000" else "999999"
    assert (
        await client_b.post(
            "/api/auth/mobile/login/verify",
            json={"country_code": "+91", "number": "9876501234", "code": wrong},
        )
    ).status_code == 422

    # Valid code signs in and sets HttpOnly cookies
    ok = await client_b.post(
        "/api/auth/mobile/login/verify",
        json={"country_code": "+91", "number": "9876501234", "code": code2},
    )
    assert ok.status_code == 200
    assert ok.json()["refresh_token"] is None
    assert "sangram_session" in ok.cookies
    assert "sangram_refresh" in ok.cookies

    # Reused code rejected
    reused = await client_b.post(
        "/api/auth/mobile/login/verify",
        json={"country_code": "+91", "number": "9876501234", "code": code2},
    )
    assert reused.status_code == 422

    # Expired code rejected
    assert (await client_b.post("/api/auth/mobile/login/send", json={"country_code": "+91", "number": "9876501234"})).status_code == 200
    code3 = sms_outbox.last_code()
    async with db_factory() as db_session:
        await db_session.execute(
            update(OtpChallenge)
            .where(OtpChallenge.purpose == "phone_login")
            .values(expires_at=utcnow() - timedelta(minutes=1))
        )
        await db_session.commit()
    expired = await client_b.post(
        "/api/auth/mobile/login/verify",
        json={"country_code": "+91", "number": "9876501234", "code": code3},
    )
    assert expired.status_code == 422


@pytest.mark.asyncio
async def test_mobile_login_attempt_limit_and_disabled_account(
    client, client_b, outbox, sms_outbox, db_factory, monkeypatch
):
    s = get_settings()
    monkeypatch.setattr(s, "SMS_RESEND_COOLDOWN_SECONDS", 0)
    monkeypatch.setattr(s, "SMS_OTP_MAX_ATTEMPTS", 2)

    pw = await _register_and_verify(client, outbox, email="limit_otp@sangram.ai")
    await client.post("/api/auth/mobile/link/send", json={"country_code": "+91", "number": "9811122233", "password": pw})
    await client.post(
        "/api/auth/mobile/link/verify",
        json={"country_code": "+91", "number": "9811122233", "code": sms_outbox.last_code()},
    )

    await client_b.post("/api/auth/mobile/login/send", json={"country_code": "+91", "number": "9811122233"})
    real_code = sms_outbox.last_code()
    wrong = "111111" if real_code != "111111" else "222222"

    assert (await client_b.post("/api/auth/mobile/login/verify", json={"country_code": "+91", "number": "9811122233", "code": wrong})).status_code == 422
    assert (await client_b.post("/api/auth/mobile/login/verify", json={"country_code": "+91", "number": "9811122233", "code": wrong})).status_code == 422
    # Even the real code is blocked once max attempts reached
    locked = await client_b.post(
        "/api/auth/mobile/login/verify",
        json={"country_code": "+91", "number": "9811122233", "code": real_code},
    )
    assert locked.status_code == 422
    assert "invalid" in locked.json()["message"].lower()

    # Fresh code, then account disabled before verify
    await client_b.post("/api/auth/mobile/login/send", json={"country_code": "+91", "number": "9811122233"})
    code_before_disable = sms_outbox.last_code()
    async with db_factory() as db_session:
        await db_session.execute(
            update(User).where(User.email == "limit_otp@sangram.ai").values(is_active=False)
        )
        await db_session.commit()

    disabled = await client_b.post(
        "/api/auth/mobile/login/verify",
        json={"country_code": "+91", "number": "9811122233", "code": code_before_disable},
    )
    assert disabled.status_code == 401


@pytest.mark.asyncio
async def test_mobile_otp_cooldown_per_number_and_per_ip_throttling(client, sms_outbox, monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "SMS_RESEND_COOLDOWN_SECONDS", 60)
    monkeypatch.setattr(s, "SMS_PHONE_RATE_LIMIT_MAX", 2)
    monkeypatch.setattr(s, "SMS_IP_RATE_LIMIT_MAX", 3)

    # Cooldown enforced even for unknown number
    assert (await client.post("/api/auth/mobile/login/send", json={"country_code": "+91", "number": "9000011111"})).status_code == 200
    cool = await client.post("/api/auth/mobile/login/send", json={"country_code": "+91", "number": "9000011111"})
    assert cool.status_code == 429

    # Disable cooldown to test per-number & per-IP rolling limits
    monkeypatch.setattr(s, "SMS_RESEND_COOLDOWN_SECONDS", 0)
    assert (await client.post("/api/auth/mobile/login/send", json={"country_code": "+91", "number": "9000011111"})).status_code == 200
    per_num = await client.post("/api/auth/mobile/login/send", json={"country_code": "+91", "number": "9000011111"})
    assert per_num.status_code == 429
    assert "this number" in per_num.json()["message"].lower()

    # Different number still hits IP limit (already at 2 events from this IP)
    assert (await client.post("/api/auth/mobile/login/send", json={"country_code": "+91", "number": "9000022222"})).status_code == 200
    per_ip = await client.post("/api/auth/mobile/login/send", json={"country_code": "+91", "number": "9000033333"})
    assert per_ip.status_code == 429
    assert "this network" in per_ip.json()["message"].lower()


def test_alembic_migration_upgrade_and_downgrade():
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as database:
        path = Path(database.name)
    try:
        _check_migrations(path)
    finally:
        path.unlink(missing_ok=True)


def _check_migrations(db_path):
    backend_dir = Path(__file__).resolve().parent.parent
    env = {"DATABASE_URL": f"sqlite+aiosqlite:///{db_path.as_posix()}"}
    import os

    full_env = {**os.environ, **env}
    for args in (["upgrade", "head"], ["downgrade", "f4ee12002601"], ["upgrade", "head"]):
        proc = subprocess.run(
            [sys.executable, "-m", "alembic", *args],
            cwd=str(backend_dir),
            env=full_env,
            capture_output=True,
            text=True,
        )
        assert proc.returncode == 0, f"alembic {args} failed:\n{proc.stdout}\n{proc.stderr}"
