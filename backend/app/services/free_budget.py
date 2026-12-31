"""PostgreSQL transaction locks serialize spending across API workers."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, select, text

from app.core.errors import ForbiddenError, RateLimitError
from app.core.config import get_settings
from app.db.session import get_session_factory
from app.proposals.entities import Battle, FreeBudgetEvent as Event, User


# A round (including admission) or synthesis has a 90s deadline. Give a
# worker another 90s for scheduling and checkpoint I/O before fencing it.
LEASE = timedelta(seconds=180)
DAILY_REQUESTS = 36
CALLS_PER_BATTLE = 9


def live_checkpoint(db):
    if db.get_bind().dialect.name == "postgresql":
        return Battle.updated_at > func.clock_timestamp() - LEASE
    if getattr(db.get_bind().dialect, "sangram_atlas", False):
        return Battle.updated_at > datetime.now(timezone.utc) - LEASE
    return True  # Isolated SQLite fixtures have no recovery loop.


async def lock_budget(db):
    if db.get_bind().dialect.name == "postgresql":
        await db.execute(text("SELECT pg_advisory_xact_lock(90871226)"))
        now = await db.scalar(select(func.clock_timestamp()))
    else:  # Single-process SQLite tests
        now = datetime.now(timezone.utc)
    await db.execute(delete(Event).where(Event.at <= now - timedelta(hours=24)))
    return now


async def battle_capacity(db, user_id, now=None):
    """Read-only hint. Only reserve_battle, under the existing lock, grants a slot."""
    if now is None:
        now = (await db.scalar(select(func.clock_timestamp()))
               if db.get_bind().dialect.name == "postgresql" else datetime.now(timezone.utc))
    window = timedelta(hours=24)
    rows = (await db.execute(select(Event.user_id, Event.at).where(
        Event.kind == "battle", Event.at > now - window
    ).order_by(Event.at))).all()

    def blocked(reason, when):
        # SQLite returns naive UTC timestamps. Don't expose account or event IDs.
        if when.tzinfo is None:
            when = when.replace(tzinfo=timezone.utc)
        return {"reason": reason, "retryAt": when.isoformat()}

    personal = [at for owner, at in rows if owner == user_id]
    if personal:
        return blocked("account", personal[-1] + window)
    if len(rows) >= 4:
        return blocked("site", rows[-4].at + window)
    if get_settings().GROQ_PREVIEW_MODE == "live":
        # A slot can reopen before the last dispatch of yesterday's run
        # expires. Do not spend it on a run that cannot fit all nine calls.
        requests = (await db.scalars(select(Event.at).where(
            Event.kind == "request", Event.at > now - window
        ).order_by(Event.at))).all()
        if len(requests) > DAILY_REQUESTS - CALLS_PER_BATTLE:
            return blocked("requests", requests[-(DAILY_REQUESTS - CALLS_PER_BATTLE + 1)] + window)
        busy = await db.scalar(select(Battle.id).where(Battle.status.in_(("pending", "running"))).limit(1))
        recent = await db.scalar(select(func.max(Event.at)).where(
            Event.kind == "request", Event.at > now - timedelta(minutes=1)))
        if busy or recent:
            return blocked("busy", (now if busy else recent) + timedelta(minutes=1))
    return {"reason": None, "retryAt": None}


async def reserve_battle(db, user_id, now):
    if not await db.scalar(select(User.is_verified).where(User.id == user_id)):
        raise ForbiddenError("Verify your email before starting a free battle.")
    limit = await battle_capacity(db, user_id, now)
    if limit["reason"] == "account":
        raise RateLimitError("Free beta allows one battle per account every 24 hours.", details=limit)
    if limit["reason"] == "site":
        raise RateLimitError("All four free beta slots are in use. Try again later.", details=limit)
    if limit["reason"] == "requests":
        raise RateLimitError("The daily model request budget cannot fit another full debate.", details=limit)
    if limit["reason"] == "busy":
        raise RateLimitError("The arena is busy. Please wait a minute and try again.", details=limit)
    db.add(Event(kind="battle", user_id=user_id, at=now))
    await db.flush()


async def count_dispatch(db):
    now = await lock_budget(db)
    calls = select(func.count()).select_from(Event).where(Event.kind == "request")
    if await db.scalar(calls) >= DAILY_REQUESTS:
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
                Battle.id == battle_id, live_checkpoint(db)
            ).with_for_update())
            if status != "running":
                raise ForbiddenError("This battle is no longer running.")
            await count_dispatch(db)
        # Recheck after commit in case cancellation won while releasing
        # the transaction. A committed attempt is never refunded.
        if db.get_bind().dialect.name == "postgresql" or getattr(db.get_bind().dialect, "sangram_atlas", False):
            active = await db.scalar(select(Battle.id).where(
                Battle.id == battle_id, Battle.status == "running", live_checkpoint(db)
            ))
            if not active:
                raise ForbiddenError("This battle is no longer running.")
