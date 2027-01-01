"""PostgreSQL transaction locks serialize spending across API workers."""
from datetime import datetime, timedelta, timezone
from math import ceil

from sqlalchemy import delete, func, select, text

from app.core.errors import ForbiddenError, RateLimitError
from app.core.config import get_settings
from app.db.session import get_session_factory
from app.proposals.entities import Battle, FreeBudgetEvent as Event, User


# A round may wait for a token window inside its 120s deadline. Leave
# another 60s for scheduling and checkpoint I/O before fencing the worker.
LEASE = timedelta(seconds=180)
DAY = timedelta(hours=24)
ACCOUNT_BATTLES = 2
CLOUD_BATTLES = 10
CALLS_PER_BATTLE = 9  # 4 rounds x 2 speakers, then one synthesis
CLOUD_CALLS = CLOUD_BATTLES * CALLS_PER_BATTLE
COOLDOWN = timedelta(seconds=65)


def utc(t):
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


async def cloud_capacity(db, user_id, now):
    """Read the same rolling receipts for the UI and atomic admission.

    GET never reserves a slot, expires a receipt or returns another user's ID.
    A delayed last dispatch may expire after the slot for its battle.
    """
    rows = (await db.execute(select(Event.kind, Event.user_id, Event.at).where(
        Event.at > now - DAY).order_by(Event.at))).all()
    slots = [utc(at) for kind, _, at in rows if kind == "battle"]
    mine = [utc(at) for kind, uid, at in rows if kind == "battle" and uid == user_id]
    calls = [utc(at) for kind, _, at in rows if kind == "request"]
    busy = bool(await db.scalar(select(Battle.id).where(
        Battle.status.in_(("pending", "running"))).limit(1)))
    personal = max(0, ACCOUNT_BATTLES - len(mine))
    shared = max(0, min(CLOUD_BATTLES - len(slots), (CLOUD_CALLS - len(calls)) // CALLS_PER_BATTLE))
    # Wait until ALL applicable constraints allow another full debate.
    waits = []
    if not personal:
        waits.append((mine[-ACCOUNT_BATTLES] + DAY, "account"))
    if len(slots) >= CLOUD_BATTLES:
        waits.append((slots[-CLOUD_BATTLES] + DAY, "shared"))
    if len(calls) > CLOUD_CALLS - CALLS_PER_BATTLE:
        waits.append((calls[-(CLOUD_CALLS - CALLS_PER_BATTLE + 1)] + DAY, "shared"))
    if calls and calls[-1] + COOLDOWN > now:
        waits.append((calls[-1] + COOLDOWN, "cooldown"))
    after, reason = max(waits, default=(now, None))
    if busy and reason in (None, "cooldown"):
        after, reason = now + timedelta(seconds=15), "busy"
    return {"accountLimit": ACCOUNT_BATTLES, "accountRemaining": personal,
            "siteLimit": CLOUD_BATTLES, "siteRemaining": shared,
            "reason": reason, "retryIn": max(0, ceil((after - now).total_seconds()))}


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


async def reserve_battle(db, user_id, now):
    if not await db.scalar(select(User.is_verified).where(User.id == user_id)):
        raise ForbiddenError("Verify your email before starting a free battle.")
    if get_settings().GROQ_PREVIEW_MODE == "live":
        state = await cloud_capacity(db, user_id, now)
        if state["reason"]:
            messages = {
                "account": "You’ve used both cloud battles in the last 24 hours.",
                "shared": "All shared cloud slots are in use.",
                "cooldown": "The free models are cooling down.",
                "busy": "Another cloud battle is running.",
            }
            raise RateLimitError(messages[state["reason"]], details=state)
    else:
        # The separate, disabled OpenRouter trial retains its original limits.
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
    live = get_settings().GROQ_PREVIEW_MODE == "live"
    if await db.scalar(calls) >= (CLOUD_CALLS if live else 36):
        raise RateLimitError("Free request allowance reached. Try again later.")
    if await db.scalar(calls.where(Event.at > now - timedelta(minutes=1))) >= (9 if live else 18):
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
