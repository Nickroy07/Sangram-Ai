"""Tests for hardened Google Sign-In and explicit account linking."""

import time
import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.proposals.entities import Profile, User

TEST_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com"


def _claims(**overrides):
    base = {
        "iss": "https://accounts.google.com",
        "aud": TEST_CLIENT_ID,
        "sub": "google-sub-12345",
        "email": "new_google_user@sangram.ai",
        "email_verified": True,
        "name": "Arya Stark",
        "picture": "https://example.com/photo.jpg",
        "exp": int(time.time()) + 3600,
    }
    base.update(overrides)
    return base


@pytest.mark.asyncio
async def test_google_login_rejects_empty_payload(client):
    response = await client.post("/api/auth/google", json={})
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_google_login_rejects_missing_client_id_config(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "GOOGLE_CLIENT_ID", "")
    response = await client.post("/api/auth/google", json={"credential": "some-google-id-token"})
    assert response.status_code == 503
    assert "not configured" in response.json()["message"].lower()


@pytest.mark.asyncio
async def test_google_login_rejects_invalid_token_signature(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "GOOGLE_CLIENT_ID", TEST_CLIENT_ID)

    def _bad_verify(token, req, audience=None):
        raise ValueError("Invalid token signature")

    monkeypatch.setattr("app.services.auth_service.google_id_token.verify_oauth2_token", _bad_verify)

    response = await client.post("/api/auth/google", json={"credential": "invalid-token-12345"})
    assert response.status_code == 401
    assert "Invalid or expired token" in response.json()["message"]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "override",
    [
        {"iss": "https://evil.example.com"},
        {"aud": "other-app.apps.googleusercontent.com"},
        {"sub": ""},
        {"email": ""},
        {"email_verified": False},
        {"email_verified": "true"},
        {"exp": int(time.time()) - 10},
    ],
)
async def test_google_login_rejects_invalid_claims(client, monkeypatch, override):
    monkeypatch.setattr(get_settings(), "GOOGLE_CLIENT_ID", TEST_CLIENT_ID)
    monkeypatch.setattr(
        "app.services.auth_service.google_id_token.verify_oauth2_token",
        lambda token, req, audience=None: _claims(**override),
    )

    response = await client.post("/api/auth/google", json={"credential": "bad-claims-token"})
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_google_login_creates_new_user_and_sets_cookies(client, db_factory, monkeypatch):
    monkeypatch.setattr(get_settings(), "GOOGLE_CLIENT_ID", TEST_CLIENT_ID)
    monkeypatch.setattr(
        "app.services.auth_service.google_id_token.verify_oauth2_token",
        lambda token, req, audience=None: _claims(),
    )

    response = await client.post("/api/auth/google", json={"credential": "valid-simulated-token"})
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["refresh_token"] is None
    assert "sangram_session" in response.cookies
    assert "sangram_refresh" in response.cookies

    async with db_factory() as db_session:
        user = (
            await db_session.execute(select(User).where(User.email == "new_google_user@sangram.ai"))
        ).scalar_one_or_none()
        assert user is not None
        assert user.google_sub == "google-sub-12345"
        assert user.is_verified is True
        assert user.is_active is True

        profile = (await db_session.execute(select(Profile).where(Profile.user_id == user.id))).scalar_one_or_none()
        assert profile is not None
        assert profile.name == "Arya Stark"
        assert profile.avatar_url == "https://example.com/photo.jpg"


@pytest.mark.asyncio
async def test_google_returning_user_matches_by_subject_id(client, db_factory, monkeypatch):
    monkeypatch.setattr(get_settings(), "GOOGLE_CLIENT_ID", TEST_CLIENT_ID)
    monkeypatch.setattr(
        "app.services.auth_service.google_id_token.verify_oauth2_token",
        lambda token, req, audience=None: _claims(sub="stable-sub-999", email="first@sangram.ai"),
    )
    first = await client.post("/api/auth/google", json={"credential": "token-first-login"})
    assert first.status_code == 200

    # Same Google subject ID, different email claim -> resolves the SAME user.
    monkeypatch.setattr(
        "app.services.auth_service.google_id_token.verify_oauth2_token",
        lambda token, req, audience=None: _claims(sub="stable-sub-999", email="renamed@sangram.ai"),
    )
    second = await client.post("/api/auth/google", json={"credential": "token-second-login"})
    assert second.status_code == 200

    async with db_factory() as db_session:
        users = (await db_session.execute(select(User))).scalars().all()
        assert len(users) == 1
        assert users[0].google_sub == "stable-sub-999"


@pytest.mark.asyncio
async def test_google_login_rejects_disabled_returning_user(client, db_factory, monkeypatch):
    monkeypatch.setattr(get_settings(), "GOOGLE_CLIENT_ID", TEST_CLIENT_ID)
    monkeypatch.setattr(
        "app.services.auth_service.google_id_token.verify_oauth2_token",
        lambda token, req, audience=None: _claims(sub="disabled-sub", email="disabled@sangram.ai"),
    )
    async with db_factory() as db_session:
        u = User(email="disabled@sangram.ai", password_hash="dummy", is_active=False, is_verified=True, google_sub="disabled-sub")
        db_session.add(u)
        await db_session.flush()
        db_session.add(Profile(user_id=u.id, name="Disabled User"))
        await db_session.commit()

    response = await client.post("/api/auth/google", json={"credential": "token-for-disabled"})
    assert response.status_code == 401
    assert "disabled" in response.json()["message"].lower()


@pytest.mark.asyncio
async def test_google_login_does_not_auto_link_or_verify_existing_email_account(client, db_factory, monkeypatch):
    monkeypatch.setattr(get_settings(), "GOOGLE_CLIENT_ID", TEST_CLIENT_ID)
    existing_email = "preexisting@sangram.ai"

    reg = await client.post(
        "/api/auth/register",
        json={"name": "Existing User", "email": existing_email, "password": "StrongPassword!1"},
    )
    assert reg.status_code == 201

    monkeypatch.setattr(
        "app.services.auth_service.google_id_token.verify_oauth2_token",
        lambda token, req, audience=None: _claims(email=existing_email, sub="google-uid-67890"),
    )

    response = await client.post("/api/auth/google", json={"credential": "token-for-existing"})
    assert response.status_code == 409
    assert response.json()["details"]["reason"] == "ACCOUNT_LINK_REQUIRED"

    async with db_factory() as db_session:
        user = (await db_session.execute(select(User).where(User.email == existing_email))).scalar_one()
        assert user.is_verified is False
        assert user.google_sub is None


@pytest.mark.asyncio
async def test_google_link_requires_password_proof_then_enables_google_login(client, client_b, db_factory, monkeypatch):
    monkeypatch.setattr(get_settings(), "GOOGLE_CLIENT_ID", TEST_CLIENT_ID)
    email = "owner@sangram.ai"
    password = "OwnerPassword!1"

    reg = await client.post("/api/auth/register", json={"name": "Owner", "email": email, "password": password})
    assert reg.status_code == 201

    monkeypatch.setattr(
        "app.services.auth_service.google_id_token.verify_oauth2_token",
        lambda token, req, audience=None: _claims(email=email, sub="linked-sub-42"),
    )

    # Wrong password -> 422 (keeps session alive)
    bad = await client.post("/api/auth/google/link", json={"credential": "token-link", "password": "WrongPassword!9"})
    assert bad.status_code == 422

    # Correct password links google_sub
    ok = await client.post("/api/auth/google/link", json={"credential": "token-link", "password": password})
    assert ok.status_code == 200

    # Profile reflects google_linked=True while email_verified stays False until email is verified
    profile = await client.get("/api/users/me/profile")
    assert profile.status_code == 200
    assert profile.json()["google_linked"] is True
    assert profile.json()["email_verified"] is False

    # Now client_b can sign in with Google directly without a Sangram password
    login_res = await client_b.post("/api/auth/google", json={"credential": "token-link"})
    assert login_res.status_code == 200
    assert "sangram_session" in login_res.cookies
