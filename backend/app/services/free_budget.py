"""PostgreSQL transaction locks serialize spending across API workers."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, select, text

from app.core.errors import ForbiddenError, RateLimitError
from app.db.session import get_session_factory
from app.proposals.entities import Battle, FreeBudgetEvent as Event, User


async def lock_budget(db):
    if db.get_bind().dialect.name == "postgresql":
        await db.execute(text("SELECT pg_advisory_xact_lock(90871226)"))
        now = await db.scalar(select(func.clock_timestamp()))
    else:  # Single-process SQLite tests
        now = datetime.now(timezone.utc)
    await db.execute(delete(Event).where(Event.at <= now - timedelta(hours=24)))
    return now


async def reserve_battle(db, user_id, now):
    if not await db.scalar(select(User.is_verified).where(User.id == user_id)):
        raise ForbiddenError("Verify your email before starting a free battle.")
    users = (await db.scalars(select(Event.user_id).where(Event.kind == "battle"))).all()
    if user_id in users:
        raise RateLimitError("Free beta allows one battle per account every 24 hours.")
    if len(users) >= 4:
        raise RateLimitError("All four free beta slots are in use. Try again later.")
    db.add(Event(kind="battle", user_id=user_id, at=now))
    await db.flush()


async def count_dispatch(db):
    now = await lock_budget(db)
    calls = select(func.count()).select_from(Event).where(Event.kind == "request")
    if await db.scalar(calls) >= 36:
        raise RateLimitError("Free request allowance reached. Try again later.")
    if await db.scalar(calls.where(Event.at > now - timedelta(minutes=1))) >= 18:
        raise RateLimitError("Free models are busy. Please wait a minute.")
    db.add(Event(kind="request", at=now))
    await db.flush()


async def charge_dispatch(battle_id: str):
    # Commit before network I/O so failures and timeouts still consume budget.
    async with get_session_factory()() as db:
        async with db.begin():
            # Cancellation and request admission must agree across workers.
            status = await db.scalar(select(Battle.status).where(
                Battle.id == battle_id
            ).with_for_update())
            if status != "running":
                raise ForbiddenError("This battle is no longer running.")
            await count_dispatch(db)
