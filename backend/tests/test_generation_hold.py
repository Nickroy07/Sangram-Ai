"""Public preview must remain safe even with credentials present."""

from unittest.mock import AsyncMock

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.core.errors import ForbiddenError
from app.proposals.entities import Battle, FreeBudgetEvent
from app.services.battle_service import BudgetedGateway


async def test_key_alone_cannot_start_battle(client, outbox, db_factory, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "OPENROUTER_API_KEY", "test-only")
    models = (await client.get("/api/models")).json()
    assert {model["id"] for model in models} == {"ember", "nemotron"}
    assert not any(model["is_available"] for model in models)

    signup = await client.post("/api/auth/register", json={
        "name": "Preview Tester", "email": "preview@example.org", "password": "test-only-123",
    })
    assert signup.status_code == 201
    verified = await client.post("/api/auth/verify-email", json={"code": outbox.last_code()})
    assert verified.json()["verified"]

    response = await client.post("/api/battles", json={
        "modelA": "ember", "modelB": "nemotron", "question": "Which day is best for a walk?",
    })
    assert response.status_code == 403
    assert response.json()["retryable"] is False
    async with db_factory() as db:
        assert await db.scalar(select(Battle.id)) is None
        assert await db.scalar(select(FreeBudgetEvent.id)) is None


@pytest.mark.parametrize("free_only,model", [(True, "ember"), (True, "nemotron"), (False, "chatgpt")])
async def test_production_blocks_queued_dispatch(monkeypatch, free_only, model):
    gateway = BudgetedGateway("queued")
    monkeypatch.setattr(gateway.settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(gateway.settings, "FREE_ONLY", free_only)
    monkeypatch.setattr(gateway.settings, "INTERNAL_FREE_TRIAL_ENABLED", True)
    monkeypatch.setattr(gateway.settings, "OPENROUTER_API_KEY", "test-only")
    monkeypatch.setattr(gateway.settings, "OPENAI_API_KEY", "test-only")
    charge = AsyncMock()
    post = AsyncMock()
    monkeypatch.setattr("app.services.battle_service.charge_dispatch", charge)
    monkeypatch.setattr("httpx.AsyncClient.post", post)

    assert not any(m.is_available for m in await gateway.get_active_models())
    with pytest.raises(ForbiddenError):
        await gateway.complete(model, "system", "question")
    charge.assert_not_awaited()
    post.assert_not_awaited()
