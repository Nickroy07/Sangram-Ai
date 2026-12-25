from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import update

from app.core.errors import ForbiddenError, RateLimitError, ValidationError
from app.proposals.entities import FreeBudgetEvent, User
from app.services.free_budget import count_dispatch, lock_budget, reserve_battle
from app.services.model_gateway import ModelGatewayService


@pytest.mark.asyncio
async def test_free_routes(monkeypatch):
    gateway = ModelGatewayService()
    monkeypatch.setattr(gateway.settings, "FREE_ONLY", True)
    monkeypatch.setattr(gateway.settings, "INTERNAL_FREE_TRIAL_ENABLED", True)
    monkeypatch.setattr(gateway.settings, "OPENROUTER_API_KEY", "")
    assert not any(m.is_available for m in await gateway.get_active_models())
    with pytest.raises(ValidationError):
        gateway.provider_for("ember")
    monkeypatch.setattr(gateway.settings, "OPENROUTER_API_KEY", "test-only")
    models = await gateway.get_active_models()
    assert len({m.apiModel for m in models}) == 2
    for m in models:
        assert m.is_available and m.apiModel.endswith(":free")
        assert gateway.provider_for(m.id)[:2] == ("openrouter", m.apiModel)
    for name in ("chatgpt", "llama", "gemini", "openrouter/free"):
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
    monkeypatch.setattr(gateway.settings, "INTERNAL_FREE_TRIAL_ENABLED", True)
    monkeypatch.setattr(gateway.settings, "OPENROUTER_API_KEY", "test-only")
    charge = AsyncMock()
    monkeypatch.setattr("app.services.battle_service.charge_dispatch", charge)
    response = MagicMock()
    response.json.return_value = {"choices": [{"message": {"content": "ok"}}]}
    post = AsyncMock(return_value=response)
    monkeypatch.setattr("httpx.AsyncClient.post", post)
    assert await gateway.complete("ember", "system", "prompt") == "ok"
    charge.assert_awaited_once_with("run")
    body = post.await_args.kwargs["json"]
    assert body["model"].endswith(":free")
    assert body["provider"]["allow_fallbacks"] is False
    assert body["provider"]["max_price"] == {"prompt": 0, "completion": 0, "request": 0}
