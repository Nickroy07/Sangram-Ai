"""Task 03. Only ASGI, in-memory SQLite and intercepted provider transports."""
import asyncio
import json
from unittest.mock import AsyncMock

import httpx
import pytest
from sqlalchemy import select

from app.core.config import Settings, get_settings
from app.core.errors import AppException, ForbiddenError, ValidationError
from app.proposals.entities import Battle, BattleMessage, FreeBudgetEvent, User
from app.services import battle_service, free_budget, model_gateway
from app.services.battle_service import BattleService, BudgetedGateway
from app.services.model_gateway import ModelGatewayService, require_zero_reported_cost

ROUTES = {
    "gemma": "google/gemma-4-26b-a4b-it:free",
    "nemotron_lightning": "nvidia/nemotron-3.5-lightning:free",
}
QUESTION = "Should Luma open a reading room?"


@pytest.fixture
def hold(monkeypatch):
    """Shared recipe for 04/05. Record attempts without exposing headers or prompts."""
    settings = get_settings()
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "FREE_ONLY", True)
    monkeypatch.setattr(settings, "INTERNAL_FREE_TRIAL_ENABLED", True)
    monkeypatch.setattr(settings, "OPENROUTER_API_KEY", "fixture-only")
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "fixture-only")
    calls = []

    async def intercept(self, request):
        calls.append(str(request.url))
        pytest.fail("Unexpected provider dispatch")

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", intercept)
    return settings, calls


@pytest.fixture
def isolated(hold, monkeypatch):
    settings, calls = hold
    monkeypatch.setattr(settings, "ENVIRONMENT", "test")
    return settings, calls


async def seed(factory, owner, status, prior=False):
    async with factory() as db:
        db.add(User(id=owner, email="reader@example.org", password_hash="unused", is_verified=True))
        await db.flush()
        if prior:
            await free_budget.reserve_battle(db, owner, await free_budget.lock_budget(db))
            await free_budget.count_dispatch(db)
        db.add(Battle(id="story", user_id=owner, question=QUESTION, status=status,
                      model_a="gemma", model_b="nemotron_lightning"))
        await db.commit()


async def receipts(db):
    rows = await db.execute(select(FreeBudgetEvent.id, FreeBudgetEvent.kind).order_by(FreeBudgetEvent.id))
    return rows.all()


@pytest.mark.parametrize("has_key", [False, True])
async def test_production_create_and_retry(hold, has_key, auth_client, mock_principal,
                                           db_factory, monkeypatch):
    settings, calls = hold
    if not has_key:
        monkeypatch.setattr(settings, "OPENROUTER_API_KEY", "")
    await seed(db_factory, mock_principal.user_id, "failed")
    reserve = AsyncMock()
    monkeypatch.setattr(battle_service, "reserve_battle", reserve)
    catalog = (await auth_client.get("/api/models")).json()
    assert {m["id"]: m["apiModel"] for m in catalog} == ROUTES
    assert len(catalog) == 2 and all(m["is_available"] is False for m in catalog)
    for model in catalog:
        assert model["desc"] == model_gateway.HOLD_MESSAGE
    for alias in ROUTES:
        assert (await auth_client.get("/api/models/" + alias)).json()["is_available"] is False
    payload = {"question": QUESTION, "modelA": "gemma", "modelB": "nemotron_lightning"}
    for path, data in [("/api/battles", payload), ("/api/battles/story/retry", {})]:
        response = await auth_client.post(path, json=data)
        assert response.status_code == 403
        error = response.json()
        assert error["code"] == "FORBIDDEN" and error["retryable"] is False
        assert error["message"] == model_gateway.HOLD_MESSAGE
    reserve.assert_not_awaited()
    assert calls == []
    async with db_factory() as db:
        assert await receipts(db) == []
        assert (await db.scalars(select(Battle.id))).all() == ["story"]
    print(f"hold key_present={has_key} create=403 retry=403 reservations=0 outbound=0")


@pytest.mark.parametrize("environment,flag", [("development", True), ("test", False)])
async def test_closed_by_default(hold, monkeypatch, environment, flag):
    settings, calls = hold
    assert Settings.model_fields["INTERNAL_FREE_TRIAL_ENABLED"].default is False
    assert Settings.model_fields["FREE_ONLY"].default is True
    monkeypatch.setattr(settings, "ENVIRONMENT", environment)
    monkeypatch.setattr(settings, "INTERNAL_FREE_TRIAL_ENABLED", flag)
    gateway = ModelGatewayService()
    assert not any(m.is_available for m in await gateway.get_active_models())
    with pytest.raises(ForbiddenError):
        gateway.provider_for("gemma")
    assert not calls


@pytest.mark.parametrize("env", ["production", "test"])
async def test_direct_mode_never_dispatches(hold, monkeypatch, env):
    settings, calls = hold
    monkeypatch.setattr(settings, "ENVIRONMENT", env)
    monkeypatch.setattr(settings, "FREE_ONLY", False)
    charge = AsyncMock()
    monkeypatch.setattr(battle_service, "charge_dispatch", charge)
    gateway = BudgetedGateway("story")
    assert not any(m.is_available for m in await gateway.get_active_models())
    for alias in model_gateway.MODEL_MAP:
        with pytest.raises(ForbiddenError):
            await gateway.complete(alias, "system", QUESTION)
    charge.assert_not_awaited()
    assert not calls
    print(f"direct env={env} blocked={len(model_gateway.MODEL_MAP)} charges=0 outbound=0")


@pytest.mark.parametrize("has_key", [False, True])
async def test_budgeted_dispatch_held(hold, has_key, monkeypatch):
    settings, calls = hold
    if not has_key:
        monkeypatch.setattr(settings, "OPENROUTER_API_KEY", "")
    gateway = BudgetedGateway("story")
    charge = AsyncMock()
    monkeypatch.setattr(battle_service, "charge_dispatch", charge)
    for alias in ROUTES:
        with pytest.raises(ForbiddenError):
            await gateway.complete(alias, "system", QUESTION)
    charge.assert_not_awaited()
    assert not calls
    print(f"dispatch key_present={has_key} blocked=2 charges=0 outbound=0")


async def test_queued_after_hold(hold, db_factory, monkeypatch):
    settings, calls = hold
    monkeypatch.setattr(settings, "ENVIRONMENT", "test")
    monkeypatch.setattr(battle_service, "get_session_factory", lambda: db_factory)
    monkeypatch.setattr(free_budget, "get_session_factory", lambda: db_factory)
    await seed(db_factory, "reader", "pending", prior=True)
    async with db_factory() as db:
        worker = BattleService(db)
        assert worker.gateway.provider_for("gemma")[1] == ROUTES["gemma"]
        before = await receipts(db)
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    charge = AsyncMock(wraps=battle_service.charge_dispatch)
    monkeypatch.setattr(battle_service, "charge_dispatch", charge)
    tried = []
    original = BudgetedGateway.complete

    async def track(self, model_id, *args):
        tried.append(model_id)
        return await original(self, model_id, *args)

    monkeypatch.setattr(BudgetedGateway, "complete", track)
    await worker._execute("story")
    charge.assert_not_awaited()
    assert not calls and sorted(tried) == sorted(ROUTES)
    async with db_factory() as db:
        assert (await db.get(Battle, "story")).status == "failed"
        assert await db.scalar(select(BattleMessage.id)) is None
        assert sorted(kind for _, kind in before) == ["battle", "request"]
        assert await receipts(db) == before
    print("queued status=failed blocked=2 new_charges=0 outbound=0 synthesis=0 prior_battle=1 prior_request=1")


async def test_only_exact_alias_pairs(isolated, monkeypatch):
    settings, calls = isolated
    gateway = ModelGatewayService()
    assert {m.id: m.apiModel for m in await gateway.get_active_models() if m.is_available} == ROUTES
    for alias, route in ROUTES.items():
        assert gateway.provider_for(alias)[:2] == ("openrouter", route)
    for bad in ("ember", "nemotron", "openrouter/free", "gemma:free", "chatgpt", *ROUTES.values()):
        with pytest.raises(ValidationError):
            gateway.provider_for(bad)
    for alias, date in [("gemma", "20260403"), ("nemotron_lightning", "20260807")]:
        base = ROUTES[alias].removesuffix(":free")
        other = next(value for key, value in ROUTES.items() if key != alias)
        for wrong in (other, base, base + "-" + date, base + "-" + date + ":free",
                      "openrouter/free", "meta/muse-ember-1.1:free", "unknown:free"):
            with monkeypatch.context() as patch:
                patch.setitem(model_gateway.FREE_MODELS, alias, wrong)
                with pytest.raises(ValidationError):
                    gateway.provider_for(alias)
                assert not next(m for m in await gateway.get_active_models() if m.id == alias).is_available
    monkeypatch.setattr(settings, "OPENROUTER_API_KEY", "  ")
    assert not any(m.is_available for m in await gateway.get_active_models())
    with pytest.raises(ValidationError):
        gateway.provider_for("gemma")
    assert not calls


@pytest.mark.parametrize("provider,route", [
    ("openrouter", ROUTES["nemotron_lightning"]),
    ("google", ROUTES["gemma"]),
    ("openrouter", "unlisted:free"),
])
async def test_dispatch_rejects_stale_resolution(isolated, provider, route, monkeypatch):
    gateway = ModelGatewayService()
    monkeypatch.setattr(gateway, "provider_for", lambda _: (provider, route, "fixture-only"))
    with pytest.raises(ValidationError):
        await gateway.complete("gemma", "system", QUESTION)
    assert not isolated[1]


async def test_hold_after_admission(isolated, monkeypatch):
    settings, calls = isolated

    async def pause(_):
        monkeypatch.setattr(settings, "INTERNAL_FREE_TRIAL_ENABLED", False)

    monkeypatch.setattr(battle_service, "charge_dispatch", pause)
    with pytest.raises(ForbiddenError):
        await BudgetedGateway("story").complete("gemma", "system", QUESTION)
    assert not calls


@pytest.mark.parametrize("cost", [0, 0.0, "0", "0.000", "0e-8"])
def test_zero(cost):
    require_zero_reported_cost({"usage": {"cost": cost}})


@pytest.mark.parametrize("data", [
    {}, {"usage": None}, {"usage": {}},
    *[{"usage": {"cost": cost}} for cost in (
        None, False, True, "", " 0", "0_0", "free", [], {}, "NaN", "Infinity",
        "-Infinity", float("nan"), float("inf"), -1, 0.001, "1e-500", "-0.01",
    )],
])
def test_unverified_cost_aborts(data):
    with pytest.raises(AppException) as exc:
        require_zero_reported_cost(data)
    assert exc.value.status_code == 502 and not exc.value.retryable


@pytest.mark.parametrize("bad_cost", [
    "missing", "null", '"bad"', '"NaN"', "-1", "0.001", "1e-500", "false", "0",
])
async def test_cost_at_worker_boundary(isolated, db_factory, monkeypatch, bad_cost):
    # Serialize the in-memory SQLite connection, not the two provider tasks.
    for module in (battle_service, free_budget):
        monkeypatch.setattr(module, "get_session_factory", lambda: db_factory)
    await seed(db_factory, "reader", "pending")
    lock = asyncio.Lock()

    async def charge(battle_id):
        async with lock:
            await free_budget.charge_dispatch(battle_id)

    calls = []
    arrived = asyncio.Event()

    async def intercepted(self, request):
        payload = json.loads(request.content)
        calls.append((request.method, str(request.url), payload))
        if len(calls) == 2:
            arrived.set()
        await asyncio.wait_for(arrived.wait(), timeout=5)
        cost = bad_cost if payload["model"] == ROUTES["gemma"] else "0"
        usage = "{}" if cost == "missing" else '{"cost":' + cost + '}'
        body = '{"choices":[{"finish_reason":"stop","message":{"content":"A fictional answer."}}],"usage":' + usage + '}'
        return httpx.Response(200, content=body.encode())

    monkeypatch.setattr(battle_service, "charge_dispatch", charge)
    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", intercepted)
    async with db_factory() as db:
        await BattleService(db)._execute("story")
    valid = bad_cost == "0"
    expected = 9 if valid else 2
    assert len(calls) == expected
    for method, url, body in calls:
        assert method == "POST" and url == "https://openrouter.ai/api/v1/chat/completions"
        assert body["model"] in ROUTES.values()
        assert body["provider"]["allow_fallbacks"] is False
        assert body["provider"]["max_price"] == {"prompt": 0, "completion": 0, "request": 0}
        assert "models" not in body
    for index in range(0, expected - 1, 2):
        assert {c[2]["model"] for c in calls[index:index+2]} == set(ROUTES.values())
    synthesis = sum("neutral synthesis editor" in c[2]["messages"][0]["content"] for c in calls)
    assert synthesis == int(valid)
    async with db_factory() as db:
        result = await db.get(Battle, "story")
        assert result.status == ("completed" if valid else "failed")
        assert len((await db.scalars(select(BattleMessage.id))).all()) == (8 if valid else 0)
        assert [kind for _, kind in await receipts(db)] == ["request"] * expected
    print(f"cost_case={bad_cost} status={result.status} intercepted={expected} synthesis={synthesis}")


@pytest.mark.parametrize("choice", [
    {}, {"finish_reason": None}, {"finish_reason": "length"}, {"finish_reason": "content_filter"},
    {"finish_reason": "error"}, {"finish_reason": "tool_calls"}, {"finish_reason": "unknown"},
    {"finish_reason": "stop", "error": {"message": "private diagnostic"}},
    {"finish_reason": "stop", "message": {"content": "partial", "refusal": "declined"}},
    {"finish_reason": "stop", "message": {"content": "partial", "tool_calls": [{}]}},
    {"finish_reason": "stop", "message": {"content": "  "}},
])
def test_reject_incomplete_answer(choice):
    data = {"choices": [{"message": {"content": "partial"}, **choice}]}
    with pytest.raises(AppException) as exc:
        model_gateway.completed_answer(data)
    assert exc.value.status_code == 502 and not exc.value.retryable
    assert "partial" not in str(exc.value) and "private diagnostic" not in str(exc.value)
