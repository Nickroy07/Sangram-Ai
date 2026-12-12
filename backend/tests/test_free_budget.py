from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import update

from app.core.errors import ForbiddenError, RateLimitError, ValidationError
from app.proposals.entities import FreeBudgetEvent, User
from app.services.free_budget import count_dispatch, lock_budget, reserve_battle
from app.services.battle_service import BudgetedGateway


@pytest.mark.asyncio
async def test_unapproved_routes_paused(monkeypatch):
    gateway = BudgetedGateway()
    monkeypatch.setattr(gateway.settings, "FREE_ONLY", True)
    with pytest.raises(ValidationError, match="Free routing"):
        await gateway.complete("chatgpt", "test", "test")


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
