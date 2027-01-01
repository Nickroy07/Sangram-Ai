"""The preview exposes Google identity and host-only cookies with no paid providers."""

import time

import httpx
import pytest

from app.api.deps import get_db_session
from app.core.config import get_settings
from app.core.errors import ServiceUnavailableError
from app.services.email import build_email_sender
from app.site import create_site

ORIGIN = "https://sangramai.tech"
CLIENT = "test-preview.apps.googleusercontent.com"


async def test_wasm_and_weight_hosts_only_in_local_worker(tmp_path):
    files = ["index.html", "device-worker-test.js", "main-test.js", "model.wasm"]
    for name in files:
        (tmp_path / name).write_text("preview")
    app = create_site(str(tmp_path))
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=ORIGIN) as client:
        for name in files:
            result = await client.get("/" + name)
            policy = result.headers["content-security-policy"]
            assert ("wasm-unsafe-eval" in policy) == name.startswith("device-worker-")
            assert ("huggingface.co" in policy) == name.startswith("device-worker-")
            assert "'unsafe-eval'" not in policy


@pytest.mark.parametrize("path", ["/", "/auth/signup", "/auth/login"])
async def test_cached_account_pages_keep_security_headers(tmp_path, path):
    (tmp_path / "index.html").write_text("preview")
    app = create_site(str(tmp_path))
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=ORIGIN) as client:
        first = await client.get(path)
        cached = await client.get(path, headers={"If-None-Match": first.headers["etag"]})
        assert first.status_code == 200 and cached.status_code == 304
        assert "https://accounts.google.com/gsi/client" in first.headers["content-security-policy"]
        assert first.headers["referrer-policy"] == "strict-origin-when-cross-origin"
        for key in ("content-security-policy", "referrer-policy", "cross-origin-opener-policy", "cache-control"):
            assert cached.headers[key] == first.headers[key]


async def test_google_signup_and_returning_session(monkeypatch, tmp_path, db_factory):
    settings = get_settings()
    for k, value in {
        "PUBLIC_PREVIEW": True, "PREVIEW_GOOGLE_ACCOUNTS": True, "EMAIL_BACKEND": "paused",
        "GOOGLE_CLIENT_ID": CLIENT, "FRONTEND_URL": ORIGIN, "ALLOWED_ORIGINS": [ORIGIN],
        "COOKIE_SECURE": True, "ENVIRONMENT": "production",
    }.items():
        monkeypatch.setattr(settings, k, value)
    (tmp_path / "index.html").write_text("preview")
    app = create_site(str(tmp_path))

    async def session():
        async with db_factory() as db:
            yield db

    app.dependency_overrides[get_db_session] = session
    with pytest.raises(ServiceUnavailableError):
        await build_email_sender().send("test@example.com", "test", "test")

    def verify(token, request, audience=None):
        assert audience == CLIENT
        if token != "example-identity-token":
            raise ValueError("invalid token")
        return {"aud": CLIENT, "sub": "google-123", "iss": "https://accounts.google.com",
                "name": "Test Person", "email": "example@gmail.com", "email_verified": True,
                "exp": int(time.time()) + 3600}

    monkeypatch.setattr("app.services.auth_service.google_id_token.verify_oauth2_token", verify)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=ORIGIN) as client:
        config = (await client.get("/api/auth/config")).json()
        assert config["google_enabled"] and config["google_client_id"] == CLIENT
        assert config["email_delivery"] == "paused" and not config["sms_enabled"]
        assert not (await client.get("https://other.example/api/auth/config")).json()["google_enabled"]
        assert (await client.get("/auth/signup")).headers["cross-origin-opener-policy"] == "same-origin-allow-popups"
        endpoint = "/api/auth/google"
        credential = {"credential": "example-identity-token"}
        assert (await client.post(endpoint, json=credential)).status_code == 403
        client.headers["Origin"] = "https://other.example"
        assert (await client.post(endpoint, json=credential)).status_code == 403
        client.headers["Origin"] = ORIGIN
        assert (await client.post("https://other.example" + endpoint, json=credential)).status_code == 403
        assert (await client.post(endpoint, json={"credential": "invalid-token"})).status_code == 401
        profile = "/api/users/me/profile"
        assert (await client.get(profile)).status_code == 401
        response = await client.post(endpoint, json=credential)
        assert response.json() == {"success": True}
        cookies = response.headers.get_list("set-cookie")
        assert len(cookies) == 2 and all("Secure" in c and "HttpOnly" in c and "Domain=" not in c for c in cookies)
        assert (await client.get("/api/auth/config")).json()["check_session"]
        me = await client.get(profile)
        assert "no-store" in me.headers["cache-control"]
        assert me.json()["email"] == "example@gmail.com" and me.json()["google_linked"]
        refreshed = await client.post("/api/auth/refresh")
        assert refreshed.status_code == 200 and not {"access_token", "refresh_token"} & refreshed.json().keys()
        for path in ("auth/register", "auth/login", "auth/mobile/login/send", "battles", "billing/checkout"):
            assert (await client.post("/api/" + path, json={})).status_code in (404, 405)
        assert (await client.post("/api/auth/logout")).status_code == 200
        assert (await client.get(profile)).status_code == 401
        assert (await client.post(endpoint, json=credential)).status_code == 200
        assert (await client.get(profile)).json()["id"] == me.json()["id"]
