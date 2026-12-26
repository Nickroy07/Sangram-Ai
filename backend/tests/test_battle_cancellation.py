"""Exercise the persisted worker with real quota receipts and no network."""

import asyncio

import pytest
from sqlalchemy import func, select

from app.core.errors import ForbiddenError, NotFoundError
from app.proposals.entities import Battle, BattleMessage, BattleRoundSummary, FreeBudgetEvent, User
from app.services import battle_service, free_budget
from app.services.battle_service import BattleService
from app.services.model_gateway import ModelGatewayService


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "stop,requests,rounds",
    [("pending", 0, 0), ("opening", 2, 0),
     ("synthesis", 9, 4),
     ("late_error", 9, 4), ("after_completion", 9, 4)],
)
async def test_cancel_worker(db_factory, monkeypatch, stop, requests, rounds):
    monkeypatch.setattr(battle_service, "get_session_factory", lambda: db_factory)
    monkeypatch.setattr(free_budget, "get_session_factory", lambda: db_factory)
    async with db_factory() as db:
        db.add(User(id="owner", email="test@example.org", password_hash="unused", is_verified=True))
        await db.flush()
        await free_budget.reserve_battle(db, "owner", await free_budget.lock_budget(db))
        db.add(Battle(id="run", user_id="owner", question="Tea or coffee?",
                      model_a="gemma", model_b="nemotron_lightning"))
        await db.commit()
        worker = BattleService(db)
        monkeypatch.setattr(worker.gateway.settings, "FREE_ONLY", True)
        monkeypatch.setattr(worker.gateway.settings, "ENVIRONMENT", "test")
        monkeypatch.setattr(worker.gateway.settings, "INTERNAL_FREE_TRIAL_ENABLED", True)
        monkeypatch.setattr(worker.gateway.settings, "OPENROUTER_API_KEY", "test-only")

    # The SQLite fixture shares one connection across the two speaker tasks.
    charge = battle_service.charge_dispatch
    lock = asyncio.Lock()

    async def serialized_charge(*args):
        async with lock:
            return await charge(*args)

    monkeypatch.setattr(battle_service, "charge_dispatch", serialized_charge)

    async def cancel(owner="owner"):
        async with db_factory() as db:
            return await BattleService(db).cancel_battle("run", owner)

    calls = []
    both_started = asyncio.Event()

    async def respond(self, model, *args):
        calls.append(model)
        if stop == "opening" and len(calls) <= 2:
            if len(calls) == 2:
                await cancel()
                both_started.set()
            await asyncio.wait_for(both_started.wait(), timeout=3)
        if len(calls) == 9 and stop in {"synthesis", "late_error"}:
            await cancel()
            if stop == "late_error":
                raise TimeoutError
        return "answer"

    monkeypatch.setattr(ModelGatewayService, "complete", respond)
    with pytest.raises(NotFoundError):
        await cancel("another-user")
    if stop == "pending":
        await cancel()
    await worker._execute("run")
    await cancel()  # repeated cancellation or a late click must be harmless
    with pytest.raises(ForbiddenError):
        await free_budget.charge_dispatch("run")  # queued dispatch after termination
    await worker._execute("run")  # stale delivery must not restart a terminal run

    async with db_factory() as db:
        row = await db.get(Battle, "run")
        assert len(calls) == requests
        if stop == "after_completion":
            assert (row.status, row.final_answer) == ("completed", "answer")
        else:
            assert row.status == "failed"
            assert "cancel" in row.final_answer.lower()
        assert await db.scalar(select(func.count()).select_from(BattleMessage)) == 2 * rounds
        assert await db.scalar(select(func.count()).select_from(BattleRoundSummary)) == rounds
        receipts = (await db.scalars(select(FreeBudgetEvent.kind))).all()
        assert receipts.count("battle") == 1
        assert receipts.count("request") == requests
