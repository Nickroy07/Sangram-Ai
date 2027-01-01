"""No outside traffic, real credentials or production databases."""
import asyncio
import hashlib
import secrets
import json
import time
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock
from urllib.parse import urlunsplit

import httpx
import pytest
from pydantic import SecretStr

from app.api.deps import get_db_session
from app.core.config import get_settings, Settings
from app.core.errors import ForbiddenError, RateLimitError, ServiceUnavailableError
from app.proposals.entities import FreeBudgetEvent, User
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
                              json={"model": body["model"], "usage": {"total_tokens": 450}, "choices": [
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


def test_long_transcripts_keep_both_speakers_and_all_rounds():
    lines = [f"Round {i} {s}: " + "उदाहरण " * 200 for i in range(1, 5) for s in "AB"]
    fitted = groq.fit_transcript(lines)
    assert len("\n\n".join(fitted).encode()) <= 3300
    assert len(fitted) == 8
    assert all(short.startswith(long[:16]) and short.endswith("…") for short, long in zip(fitted, lines))
    assert groq.fit_transcript(["short"]) == ["short"]


async def test_second_then_third_and_rolling_expiry(calls, db_factory):
    now = datetime.now(timezone.utc)
    async with db_factory() as db:
        user = User(email="quota@example.test", password_hash="-", is_verified=True)
        db.add(user)
        await db.flush()
        await free_budget.reserve_battle(db, user.id, now)
        db.add(FreeBudgetEvent(kind="request", at=now))
        await db.flush()
        with pytest.raises(RateLimitError):
            await free_budget.reserve_battle(db, user.id, now + timedelta(seconds=64))
        await free_budget.reserve_battle(db, user.id, now + timedelta(seconds=65))
        later = now + timedelta(minutes=5)
        with pytest.raises(RateLimitError):
            await free_budget.reserve_battle(db, user.id, later)
        left = await free_budget.cloud_capacity(db, user.id, later)
        assert left["accountRemaining"] == 0 and left["reason"] == "account"
        assert left["siteRemaining"] == 8 and left["retryIn"] == 86100
        await free_budget.reserve_battle(db, user.id, now + timedelta(days=1))
        assert not calls


async def test_dispatches_outliving_slots_block_partial_battle(calls, db_factory):
    now = datetime.now(timezone.utc)
    async with db_factory() as db:
        db.add_all(FreeBudgetEvent(kind="request", at=now - timedelta(minutes=3)) for _ in range(81))
        await db.flush()
        assert (await free_budget.cloud_capacity(db, "x", now))["siteRemaining"] == 1
        for i in range(9):
            await free_budget.count_dispatch(db)
        left = await free_budget.cloud_capacity(db, "x", now + timedelta(seconds=66))
        assert left["reason"] == "shared" and left["siteRemaining"] == 0
        with pytest.raises(RateLimitError):
            await free_budget.count_dispatch(db)
        assert not calls


async def test_shared_slots_without_any_dispatch(calls, db_factory):
    now = datetime.now(timezone.utc)
    async with db_factory() as db:
        db.add_all(FreeBudgetEvent(kind="battle", at=now) for _ in range(10))
        await db.flush()
        left = await free_budget.cloud_capacity(db, "x", now)
        assert left["reason"] == "shared" and left["retryIn"] == 86400
        assert left["siteRemaining"] == 0 and left["accountRemaining"] == 2


async def test_token_and_model_guards_run_before_dispatch(monkeypatch):
    sleep, charge = AsyncMock(), AsyncMock()
    monkeypatch.setattr(groq.asyncio, "sleep", sleep)
    budget = groq.TurnBudget(charge)
    with pytest.raises(ServiceUnavailableError):
        await budget.reserve("oss120", "", "न" * 3000)
    charge.assert_not_awaited()
    await budget.reserve("oss120", "", "question")
    budget.record("oss120", {"usage": {"total_tokens": 3200}}, {"x-ratelimit-remaining-tokens": "80"})
    await budget.reserve("oss20", "", "question")
    sleep.assert_not_awaited()
    await budget.reserve("oss120", "", "question")
    assert 60 < sleep.await_args.args[0] <= 62
    for _ in range(3):
        await budget.reserve("oss120", "", "question")
    with pytest.raises(ServiceUnavailableError):
        await budget.reserve("oss120", "", "question")
    assert charge.await_count == 6
    for _ in range(2):
        await budget.reserve("oss20", "", "long")
        budget.record("oss20", {"usage": {"total_tokens": 6600}}, {})
    with pytest.raises(ServiceUnavailableError):
        await budget.reserve("oss20", "", "question")
    assert charge.await_count == 8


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
        initial = await c.get(path + "/capacity")
        assert initial.json() == dict(accountLimit=2, accountRemaining=2, siteLimit=10, siteRemaining=10,
                                      reason=None, retryIn=0)
        assert "no-store" in initial.headers["cache-control"]
        assert (await c.post(path, json=body)).status_code == 422
        body["consent"] = "groq-v1"
        assert (await c.post(path, json=body | {"modelB": "gemma"})).status_code == 403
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
        remaining = (await c.get(path + "/capacity")).json()
        assert remaining["accountRemaining"] == 1 and remaining["siteRemaining"] == 9
        assert remaining["reason"] == "cooldown" and 0 < remaining["retryIn"] <= 65
        assert (await c.post(path, json=body | {"clientBattleId": str(uuid.uuid4())})).status_code == 429
        assert (await c.post("/api/billing/checkout", json={})).status_code == 404
        c.cookies.clear()
        assert (await c.post(login, json={"credential": "example-test-two"})).status_code == 200
        assert (await c.get(url)).status_code == 403
        assert (await c.get(path)).json()["items"] == []
        assert (await c.post(path, json=body)).status_code == 429
        assert len(calls) == 9


async def test_desktop_free_uses_same_account_budget_and_never_charges(calls, db_factory, monkeypatch):
    async def db():
        async with db_factory() as session:
            yield session

    def verify(token, request, audience=None):
        return {"aud": CLIENT, "sub": token, "iss": "https://accounts.google.com", "name": "Tester",
                "email": token+"@gmail.com", "email_verified": True, "exp": int(time.time())+3000}

    monkeypatch.setattr("app.services.auth_service.google_id_token.verify_oauth2_token", verify)
    for module in (battle_service, free_budget):
        monkeypatch.setattr(module, "get_session_factory", lambda: db_factory)
    app = create_app()
    app.dependency_overrides[get_db_session] = db
    transport = httpx.ASGITransport(app=app)
    prefix = "/api/desktop"
    async with (httpx.AsyncClient(transport=transport, base_url=SITE, headers={"Origin":SITE}) as browser,
                httpx.AsyncClient(transport=transport, base_url=SITE) as pc):
        async def pair(enable):
            verifier = secrets.token_hex(32)
            code = (await pc.post(prefix+"/pair", json={"challenge":hashlib.sha256(verifier.encode()).hexdigest()})).json()
            assert (await browser.post(prefix+"/approve", json=code | {"allowFreeBattles":enable})).status_code == 200
            token = (await pc.post(prefix+"/exchange", json={"id":code["id"],"verifier":verifier})).json()["token"]
            pc.headers["Authorization"] = "Bearer "+token
            assert (await pc.get(prefix+"/account")).json()["freeArena"] is enable

        assert (await browser.post("/api/auth/google", json={"credential":"desktop-first-user"})).status_code == 200
        assert (await browser.get(prefix+"/capacity")).status_code == 401
        await pair(False)
        assert (await pc.get(prefix+"/capacity")).status_code == 403
        await pair(True)
        assert (await pc.get(prefix+"/capacity")).json()["accountRemaining"] == 2
        assert (await pc.get("/api/battles")).status_code == 401
        body = dict(question="Which plant grows best here?", context="Kitchen garden, indirect sun.",
                    modelA="qwen27", modelB="oss120", archetypeA="logician", archetypeB="visionary",
                    clientBattleId=str(uuid.uuid4()))
        path = prefix+"/battles"
        assert (await pc.post(path, json=body)).status_code == 422
        body["consent"] = "groq-v1"
        assert (await pc.post(path, json=body | {"modelA":"gemma"})).status_code == 403
        assert (await pc.post(path, json=body | {"context":"a"*1600})).status_code in (400, 422)
        assert not calls
        created = await pc.post(path, json=body)
        assert created.status_code == 201
        await asyncio.gather(*battle_service._workers)
        url = path+"/"+created.json()["battleId"]
        result = (await pc.get(url)).json()
        assert result["status"] == "completed" and len(result["messages"]) == 8 and result["finalAnswer"]
        assert len(calls) == 9 and calls[-1]["model"] == groq.MODELS["qwen27"]
        assert "Kitchen garden" in str(calls)
        assert (await pc.post(path, json=body)).json() == created.json()
        assert (await browser.get("/api/battles/capacity")).json()["accountRemaining"] == 1
        assert (await browser.post("/api/battles", json=body | {"clientBattleId":str(uuid.uuid4())})).status_code == 429
        assert (await pc.post(prefix+"/checkout",json={})).status_code == 403
        assert (await pc.post(prefix+"/generate",json={})).status_code == 403
        assert (await browser.post("/api/auth/logout",json={})).status_code == 200
        assert (await pc.get(url)).status_code == 401
        assert (await browser.post("/api/auth/google", json={"credential":"desktop-second-user"})).status_code == 200
        await pair(True)
        assert (await pc.get(url)).status_code == 403
        assert (await pc.post(url+"/cancel",json={})).status_code == 404
        monkeypatch.setattr(groq,"_held",True)
        assert (await pc.post(path, json=body)).status_code == 403
        assert len(calls) == 9
