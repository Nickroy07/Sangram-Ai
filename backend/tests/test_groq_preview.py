"""No outside traffic, real credentials or production databases."""
import asyncio
import json
import time
import uuid
from urllib.parse import urlunsplit

import httpx
import pytest
from pydantic import SecretStr

from app.api.deps import get_db_session
from app.core.config import get_settings, Settings
from app.core.errors import ForbiddenError, ServiceUnavailableError
from app.main import create_app
from app.services import battle_service, free_budget, groq_preview as groq
from app.services.model_gateway import ModelGatewayService

SITE = "https://sangramai.tech"
CLIENT = "fixture.apps.googleusercontent.com"
CONFIG = dict(ENVIRONMENT="production", PUBLIC_PREVIEW=True, PREVIEW_GOOGLE_ACCOUNTS=True,
              GOOGLE_CLIENT_ID=CLIENT, FRONTEND_URL=SITE, ALLOWED_ORIGINS=[SITE], COOKIE_SECURE=True,
              EMAIL_BACKEND="paused", GROQ_PREVIEW_MODE="live", GROQ_PREVIEW_KEY=SecretStr("gsk_fixture"),
              OPENROUTER_API_KEY="", INTERNAL_FREE_TRIAL_ENABLED=False, PUBLIC_FREE_BATTLES_ENABLED=False,
              FREE_ONLY=True)


@pytest.fixture
def calls(monkeypatch):
    for key, value in CONFIG.items():
        monkeypatch.setattr(get_settings(), key, value)
    monkeypatch.setattr(groq, "_held", False)
    monkeypatch.setattr(groq, "_unavailable", set())
    monkeypatch.setattr(groq, "check_status", "pending")
    sent = []

    async def intercept(self, request):
        assert str(request.url) == "https://api.groq.com/openai/v1/chat/completions"
        assert request.headers["authorization"] == "Bearer gsk_fixture"
        body = json.loads(request.content)
        assert body["model"] in groq.MODELS.values()
        if body["model"] == "qwen/qwen3.8-27b":
            assert body["reasoning_effort"] == "none" and "include_reasoning" not in body
        else:
            assert body["reasoning_effort"] == "low" and body["include_reasoning"] is False
        assert not {"tools", "service_tier", "user"}.intersection(body)
        assert "@gmail.com" not in str(body)
        sent.append(body)
        return httpx.Response(200, headers={"x-ratelimit-limit-requests": "100", "x-ratelimit-limit-tokens": "8000"},
                              json={"model": body["model"], "choices": [
                                  {"finish_reason": "stop", "message": {"content": "Fixture reply."}}]})

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", intercept)
    return sent


def test_explicit_configuration():
    # Validate the Atlas URL format without storing credentials or connecting.
    authority = f"test:{uuid.uuid4().hex}@example.mongodb.net"
    atlas_url = urlunsplit(("mongodb+srv", authority, "/", "", ""))
    args = dict(CONFIG, DATABASE_URL=atlas_url, SECRET_KEY="x" * 48)
    assert Settings(_env_file=None, **args).GROQ_PREVIEW_MODE == "live"
    for change in ({"PREVIEW_GOOGLE_ACCOUNTS": False}, {"GROQ_PREVIEW_KEY": ""},
                   {"FREE_ONLY": False}, {"OPENROUTER_API_KEY": "fixture"}, {"INTERNAL_FREE_TRIAL_ENABLED": True}):
        with pytest.raises(ValueError):
            Settings(_env_file=None, **(args | change))


async def test_check_mode_never_opens_routes(calls):
    settings = get_settings()
    settings.GROQ_PREVIEW_MODE = "check"
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=create_app()), base_url=SITE) as client:
        assert (await client.post("/api/battles", json={})).status_code == 404
        with pytest.raises(ForbiddenError):
            ModelGatewayService().provider_for("oss20")
        await groq.check_pair(settings)
        assert len(calls) == 9 and groq.check_status == "passed"
        assert {call["model"] for call in calls} == set(groq.MODELS.values())
        assert not (await client.get("/api/auth/config")).json()["free_battles"]


async def test_drift_stops_dispatch(calls, monkeypatch):
    async def drift(self, request):
        calls.append(1)
        return httpx.Response(200, headers={"x-ratelimit-limit-requests": "10000"})

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", drift)
    gateway = ModelGatewayService()
    with pytest.raises(ServiceUnavailableError):
        await gateway.complete("oss20", "test", "example")
    with pytest.raises(ForbiddenError):
        await gateway.complete("oss120", "test", "example")
    assert len(calls) == 1


async def test_restricted_model_does_not_reroute(calls, monkeypatch):
    async def blocked(self, request):
        calls.append(json.loads(request.content)["model"])
        return httpx.Response(403)

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", blocked)
    gateway = ModelGatewayService()
    with pytest.raises(ServiceUnavailableError):
        await gateway.complete("qwen27", "test", "example")
    with pytest.raises(ForbiddenError):
        gateway.provider_for("qwen27")
    assert calls == ["qwen/qwen3.8-27b"]
    assert [m.id for m in await gateway.get_active_models() if m.is_available] == ["oss120", "oss20"]


@pytest.mark.parametrize("first,second", [("oss120", "oss20"), ("oss20", "qwen27"), ("qwen27", "oss120")])
async def test_preview_battle_account_and_budget(calls, db_factory, monkeypatch, first, second):
    async def db():
        async with db_factory() as session:
            yield session

    def verify(token, request, audience=None):
        return {"aud": CLIENT, "sub": token, "iss": "https://accounts.google.com", "name": "Tester",
                "email": token + "@gmail.com", "email_verified": True, "exp": int(time.time()) + 3000}

    monkeypatch.setattr("app.services.auth_service.google_id_token.verify_oauth2_token", verify)
    for module in (battle_service, free_budget):
        monkeypatch.setattr(module, "get_session_factory", lambda: db_factory)
    monkeypatch.setattr("app.services.battle_stream_service.get_session_factory", lambda: db_factory)
    app = create_app()
    app.dependency_overrides[get_db_session] = db
    path = "/api/battles"
    body = dict(question="Should we grow herbs or tomatoes?", modelA=first, modelB=second,
                archetypeA="logician", archetypeB="visionary", clientBattleId=str(uuid.uuid4()))
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=SITE) as c:
        assert (await c.get("/api/auth/config")).json()["free_battles"]
        catalog = await c.get("/api/models")
        assert "gsk_" not in catalog.text
        assert {m["id"]: m["apiModel"] for m in catalog.json() if m["is_available"]} == groq.MODELS
        assert (await c.post(path, json=body)).status_code == 403
        c.headers["Origin"] = SITE
        assert (await c.get(path)).status_code == 401
        assert (await c.get(path + "/capacity")).status_code == 401
        login = "/api/auth/google"
        assert (await c.post(login, json={"credential": "example-test-one"})).status_code == 200
        assert (await c.post(path, json=body)).status_code == 422
        body["consent"] = "groq-v1"
        assert (await c.post(path, json=body | {"modelB": "gemma"})).status_code == 403
        assert not calls
        status = await c.get(path + "/capacity")
        assert status.json() == {"reason": None, "retryAt": None}
        assert "no-store" in status.headers["cache-control"]
        assert not calls
        created = await c.post(path, json=body)
        assert created.status_code == 201
        await asyncio.gather(*battle_service._workers)
        url = path + "/" + created.json()["battleId"]
        result = (await c.get(url)).json()
        assert result["status"] == "completed" and len(result["messages"]) == 8 and len(calls) == 9
        assert [call["model"] for call in calls].count(groq.MODELS[first]) == 5
        assert [call["model"] for call in calls].count(groq.MODELS[second]) == 4
        assert calls[-1]["model"] == groq.MODELS[first]
        assert "battle.final" in (await c.get(url + "/events")).text
        assert (await c.post(path, json=body)).json()["battleId"] == result["id"]
        denied = await c.post(path, json=body | {"clientBattleId": str(uuid.uuid4())})
        assert denied.status_code == 429
        hint = (await c.get(path + "/capacity")).json()
        assert hint["reason"] == "account" and hint["retryAt"]
        assert denied.json()["details"] == hint
        assert (await c.post("/api/billing/checkout", json={})).status_code == 404
        c.cookies.clear()
        assert (await c.post(login, json={"credential": "example-test-two"})).status_code == 200
        assert (await c.get(url)).status_code == 403
        assert (await c.get(path)).json()["items"] == []
        assert (await c.post(path, json=body)).status_code == 429
        assert len(calls) == 9
