from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import update

from app.core.errors import ForbiddenError, RateLimitError, ValidationError
from app.proposals.entities import FreeBudgetEvent, User
from app.services.free_budget import battle_capacity, count_dispatch, lock_budget, reserve_battle
from app.services.model_gateway import ModelGatewayService


@pytest.mark.asyncio
async def test_free_routes(monkeypatch):
    gateway = ModelGatewayService()
    monkeypatch.setattr(gateway.settings, "FREE_ONLY", True)
    monkeypatch.setattr(gateway.settings, "ENVIRONMENT", "test")
    monkeypatch.setattr(gateway.settings, "INTERNAL_FREE_TRIAL_ENABLED", True)
    monkeypatch.setattr(gateway.settings, "OPENROUTER_API_KEY", "")
    assert not any(m.is_available for m in await gateway.get_active_models())
    with pytest.raises(ValidationError):
        gateway.provider_for("gemma")
    monkeypatch.setattr(gateway.settings, "OPENROUTER_API_KEY", "test-only")
    models = await gateway.get_active_models()
    assert {m.id: m.apiModel for m in models} == {
        "gemma": "google/gemma-4-26b-a4b-it:free",
        "nemotron_lightning": "nvidia/nemotron-3.5-lightning:free",
    }
    for m in models:
        assert m.is_available and m.apiModel.endswith(":free")
        assert gateway.provider_for(m.id)[:2] == ("openrouter", m.apiModel)
    for name in ("chatgpt", "llama", "gemini", "openrouter/free", "ember", "nemotron",
                 "google/gemma-4-26b-a4b-it", "nvidia/nemotron-3.5-lightning"):
        with pytest.raises(ValidationError):
            gateway.provider_for(name)


@pytest.mark.asyncio
async def test_admission(db_factory):
    async with db_factory() as db:
        db.add_all([User(id=str(i), email=f"{i}@example.org", password_hash="unused",
                         is_verified=i != 5) for i in range(6)])
        await db.flush()
        now = await lock_budget(db)
        with pytest.raises(ForbiddenError):
            await reserve_battle(db, "5", now)
        await reserve_battle(db, "0", now)
        with pytest.raises(RateLimitError):
            await reserve_battle(db, "0", now)
        for i in range(1, 4):
            await reserve_battle(db, str(i), now)
        with pytest.raises(RateLimitError):
            await reserve_battle(db, "4", now)
        await db.execute(update(FreeBudgetEvent).values(at=now - timedelta(hours=25)))
        await reserve_battle(db, "0", await lock_budget(db))


@pytest.mark.asyncio
async def test_dispatch_limits(db_factory):
    async with db_factory() as db:
        for _ in range(18):
            await count_dispatch(db)
        with pytest.raises(RateLimitError, match="busy"):
            await count_dispatch(db)
        await db.execute(update(FreeBudgetEvent).values(
            at=datetime.now(timezone.utc) - timedelta(minutes=2)))
        for _ in range(18):
            await count_dispatch(db)
        with pytest.raises(RateLimitError, match="allowance"):
            await count_dispatch(db)


@pytest.mark.asyncio
async def test_zero_price_request(monkeypatch):
    from unittest.mock import AsyncMock, MagicMock
    from app.services.battle_service import BudgetedGateway
    gateway = BudgetedGateway("run")
    monkeypatch.setattr(gateway.settings, "FREE_ONLY", True)
    monkeypatch.setattr(gateway.settings, "ENVIRONMENT", "test")
    monkeypatch.setattr(gateway.settings, "INTERNAL_FREE_TRIAL_ENABLED", True)
    monkeypatch.setattr(gateway.settings, "OPENROUTER_API_KEY", "test-only")
    charge = AsyncMock()
    monkeypatch.setattr("app.services.battle_service.charge_dispatch", charge)
    response = MagicMock()
    response.json.return_value = {"choices": [{"message": {"content": "ok"}}], "usage": {"cost": 0}}
    post = AsyncMock(return_value=response)
    monkeypatch.setattr("httpx.AsyncClient.post", post)
    assert await gateway.complete("gemma", "system", "prompt") == "ok"
    charge.assert_awaited_once_with("run")
    body = post.await_args.kwargs["json"]
    assert body["model"].endswith(":free")
    assert body["provider"]["allow_fallbacks"] is False
    assert body["provider"]["max_price"] == {"prompt": 0, "completion": 0, "request": 0}


@pytest.mark.parametrize("usage", [None, {}, {"cost": "0.01"}, {"cost": "NaN"}, {"cost": -1}])
def test_free_provider_response_fails_closed_on_unproven_cost(usage):
    from app.core.errors import AppException
    from app.services.model_gateway import require_zero_reported_cost
    with pytest.raises(AppException) as exc:
        require_zero_reported_cost({"usage": usage})
    assert exc.value.retryable is False


@pytest.mark.parametrize("cost", [0, 0.0, "0", "0.000000"])
def test_free_provider_response_accepts_only_reported_zero(cost):
    from app.services.model_gateway import require_zero_reported_cost
    require_zero_reported_cost({"usage": {"cost": cost}})


@pytest.mark.asyncio
async def test_capacity_rolls_forward_without_reserving(db_factory):
    async with db_factory() as db:
        db.add_all([User(id=str(i), email=f"{i}@example.org", password_hash="unused",
                         is_verified=True) for i in range(5)])
        await db.flush()
        now = await lock_budget(db)
        for i in range(4):
            db.add(FreeBudgetEvent(kind="battle", user_id=str(i), at=now - timedelta(hours=23 - i)))
        await db.flush()
        full = {"reason": "site", "retryAt": (now + timedelta(hours=1)).isoformat()}
        assert await battle_capacity(db, "4", now) == full
        assert await battle_capacity(db, "3", now) == {
            "reason": "account", "retryAt": (now + timedelta(hours=4)).isoformat()}
        with pytest.raises(RateLimitError) as denied:
            await reserve_battle(db, "4", now)
        assert denied.value.details == full
        assert await battle_capacity(db, "4", now + timedelta(hours=1)) == {
            "reason": None, "retryAt": None}
        assert await battle_capacity(db, "4", now) == full

@pytest.mark.asyncio
async def test_no_slot_lost_while_waiting_for_dispatch_budget(db_factory, monkeypatch):
    from app.core.config import get_settings
    monkeypatch.setattr(get_settings(), "GROQ_PREVIEW_MODE", "live")
    async with db_factory() as db:
        now = await lock_budget(db)
        db.add(User(id="new", email="new@example.org", password_hash="unused", is_verified=True))
        for i in range(36):
            db.add(FreeBudgetEvent(kind="request", at=now - timedelta(hours=23) + timedelta(seconds=i)))
        await db.flush()
        ready = now + timedelta(hours=1, seconds=8)
        with pytest.raises(RateLimitError) as denied:
            await reserve_battle(db, "new", now)
        assert denied.value.details == {"reason": "requests", "retryAt": ready.isoformat()}
        assert (await battle_capacity(db, "new", ready - timedelta(seconds=1)))["reason"] == "requests"
        await reserve_battle(db, "new", ready)
        assert (await battle_capacity(db, "new", ready))["reason"] == "account"
