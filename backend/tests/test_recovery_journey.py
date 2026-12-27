"""Recovery journeys with captured mail, isolated SQLite and two cookie jars."""
from datetime import datetime, timedelta, timezone
from secrets import token_urlsafe

import pytest
from sqlalchemy import update

from app.db.auth_models import EmailVerification
from app.api.v1.auth import get_sms_sender


@pytest.mark.asyncio
async def test_recovery_after_rejected_and_expired_code(client, client_b, db_factory, outbox):
    email = "journey@example.org"
    original = "Ab9!" + token_urlsafe(16)
    changed = "Xy7!" + token_urlsafe(16)
    signup = await client.post("/api/auth/register", json={"email": email, "name": "Journey", "password": original})
    assert signup.is_success
    code = outbox.last_code()
    wrong = str((int(code[0])+1) % 10) + code[1:]
    rejected = await client.post("/api/auth/verify-email", json={"code":wrong})
    assert rejected.status_code in (400,422)
    assert "try again" in rejected.text.lower()
    async with db_factory.begin() as db:
        past = datetime.now(timezone.utc)-timedelta(days=2)
        await db.execute(update(EmailVerification).values(created_at=past, expires_at=past+timedelta(hours=1)))
    expired = await client.post("/api/auth/verify-email", json={"code":code})
    assert expired.status_code in (400,422)
    assert "expired" in expired.text.lower() and "request" in expired.text.lower()
    assert (await client.post("/api/auth/resend-verification")).is_success
    assert (await client.post("/api/auth/verify-email",json={"code":outbox.last_code()})).json()["verified"]
    assert (await client.get("/api/saved")).status_code == 200
    assert (await client_b.post("/api/auth/forgot-password",json={"email":email})).is_success
    token = outbox.last_reset_token()
    payload = {"token":token, "newPassword":changed}
    assert (await client_b.post("/api/auth/reset-password",json=payload)).is_success
    assert (await client_b.post("/api/auth/reset-password",json=payload)).status_code in (400,422)
    assert (await client.get("/api/saved")).status_code == 401
    assert (await client_b.post("/api/auth/login",json={"email":email,"password":original})).status_code in (400,401,403)
    assert (await client_b.post("/api/auth/login",json={"email":email,"password":changed})).is_success
    assert (await client_b.get("/api/saved")).status_code == 200
    assert (await client_b.post("/api/auth/logout")).is_success
    assert (await client_b.get("/api/saved")).status_code == 401


@pytest.mark.asyncio
async def test_disabled_sms_is_advertised_as_unavailable(client, real_app):
    class Disabled:
        enabled = False

    real_app.dependency_overrides[get_sms_sender] = Disabled
    assert (await client.get("/api/auth/config")).json()["sms_enabled"] is False
