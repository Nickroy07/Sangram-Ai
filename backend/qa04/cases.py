"""Run only through qa04/run.py, separate from the SQLite tests."""
import asyncio
from collections import Counter
from datetime import timedelta

import pytest
import pytest_asyncio
from sqlalchemy import delete, func, select, text, update

from app.core.config import get_settings
from app.core.errors import ConflictError, ForbiddenError, RateLimitError
from app.db.session import close_db_engine, get_session_factory
from app.proposals.entities import Battle, BattleMessage, BattleRoundSummary, FreeBudgetEvent as Event, User
from app.schemas.battle import BattleCreateRequest
from app.services import battle_service as service, free_budget as budget
from app.services.battle_service import BattleService
from app.services.model_gateway import ModelGatewayService

pytestmark = pytest.mark.asyncio
execute = BattleService._execute


@pytest_asyncio.fixture
async def pg(request, monkeypatch):
    if getattr(request.config, "task04_url", None) != get_settings().DATABASE_URL:
        pytest.fail("Use the isolated qa04/run.py entry point.")
    factory = get_session_factory()
    calls, queued = [], []

    async def blocked(*args, **kwargs):
        pytest.fail("Unexpected provider request")

    async def enqueue(self, battle_id):
        queued.append(battle_id)

    monkeypatch.setattr(ModelGatewayService, "complete", blocked)
    monkeypatch.setattr(BattleService, "_execute", enqueue)
    try:
        async with factory.begin() as db:
            for model in (Event, BattleRoundSummary, BattleMessage, Battle, User):
                await db.execute(delete(model))
            db.add_all(User(id=str(i), email=f"fixture{i}@example.org", password_hash="unused",
                            is_verified=i != 5) for i in range(6))
        yield factory, calls, queued
    finally:
        await close_db_engine()


async def race(factory, n, action):
    gate = asyncio.Barrier(n)
    pids = set()

    async def attempt(i):
        async with factory() as db:
            pids.add(await db.scalar(text("SELECT pg_backend_pid()")))
            await gate.wait()
            try:
                value = await action(db, i)
                await db.commit()
                return value
            except (RateLimitError, ForbiddenError) as exc:
                await db.rollback()
                return type(exc).__name__

    async with asyncio.timeout(12):
        results = await asyncio.gather(*(attempt(i) for i in range(n)))
    assert len(pids) == n
    await asyncio.gather(*list(service._workers))
    return results


async def create(db, uid, key):
    payload = BattleCreateRequest(question="Which fictional garden plan is better?", modelA="gemma",
                                  modelB="nemotron_lightning", clientBattleId=key)
    return (await BattleService(db).create_battle(str(uid), payload)).battleId


async def ledger(factory, battles, requests, minute=None):
    async with factory() as db:
        events = (await db.scalars(select(Event))).all()
        now = await db.scalar(select(func.clock_timestamp()))
        owners = [e.user_id for e in events if e.kind == "battle"]
        assert len(owners) == len(set(owners)) == battles <= 4
        assert "5" not in owners
        assert Counter(e.kind for e in events) == Counter(battle=battles, request=requests)
        assert requests <= 36
        recent = sum(e.kind == "request" and e.at > now - timedelta(minutes=1) for e in events)
        assert recent == (requests if minute is None else minute) <= 18
        return set(owners)


@pytest.mark.parametrize("same", [True, False])
async def test_idempotency(pg, same):
    factory, _, queued = pg
    results = await race(factory, 10, lambda db, i: create(db, 0, "same" if same else f"id{i}"))
    assert results.count("RateLimitError") == (0 if same else 9)
    assert len(queued) == 1 and set(results) - {"RateLimitError"} == set(queued)
    async with factory() as db:
        assert (await db.scalars(select(Battle.id))).all() == queued
    assert await ledger(factory, 1, 0) == {"0"}
    print(f"CREATE same={same} sessions=10 identities=1 scheduled=1 slots=1 denied={results.count('RateLimitError')}")


async def test_global_and_expiry(pg):
    factory, _, queued = pg
    async with factory() as db:
        with pytest.raises(ForbiddenError):
            await create(db, 5, "unverified")
    await ledger(factory, 0, 0)
    results = await race(factory, 5, lambda db, i: create(db, i, f"user{i}"))
    assert results.count("RateLimitError") == 1
    assert len(queued) == 4 and set(results) - {"RateLimitError"} == set(queued)
    owners = await ledger(factory, 4, 0)
    denied = str(results.index("RateLimitError"))
    assert owners == set("01234") - {denied}
    owner = min(owners)
    async with factory.begin() as db:
        await db.execute(update(Event).values(at=func.clock_timestamp() - timedelta(hours=23, minutes=59)))
    for uid in (owner, denied):
        async with factory() as db:
            with pytest.raises(RateLimitError):
                await create(db, uid, "early")
    await ledger(factory, 4, 0)
    async with factory.begin() as db:
        await db.execute(update(Event).where(Event.user_id == owner).values(
            at=func.clock_timestamp() - timedelta(hours=24, seconds=1)))
    async with factory() as db:
        await create(db, owner, "renewed")
    assert await ledger(factory, 4, 0) == owners
    async with factory.begin() as db:
        await db.execute(update(Event).where(Event.user_id != owner).values(
            at=func.clock_timestamp() - timedelta(hours=24, seconds=1)))
    async with factory() as db:
        await create(db, denied, "new")
    assert await ledger(factory, 2, 0) == {owner, denied}
    print("GLOBAL verified=5 admitted=4 denied=1 unverified_slots=0 before_expiry=4 after_renewal=2")


@pytest.mark.parametrize("base", [17, 35])
async def test_dispatch(pg, base, monkeypatch):
    factory, calls, _ = pg
    async with factory.begin() as db:
        now = await db.scalar(select(func.clock_timestamp()))
        db.add_all(Event(kind="request", at=now - timedelta(seconds=5 if base == 17 else 120))
                   for _ in range(base))
        for i in range(2):
            db.add(Battle(id=f"b{i}", user_id=str(i), status="running", question="A fictional garden?",
                          model_a="gemma", model_b="nemotron_lightning", updated_at=now))
    gate, pids = asyncio.Barrier(2), set()
    count = budget.count_dispatch

    async def sync(db):
        pids.add(await db.scalar(text("SELECT pg_backend_pid()")))
        await gate.wait()
        await count(db)

    async def reply(self, *args):
        calls.append(self.battle_id)
        return "ok"

    async def send(i):
        try:
            return await service.BudgetedGateway(f"b{i}").complete("gemma", "test", "garden")
        except RateLimitError:
            return "denied"

    monkeypatch.setattr(budget, "count_dispatch", sync)
    monkeypatch.setattr(ModelGatewayService, "complete", reply)
    results = await asyncio.wait_for(asyncio.gather(send(0), send(1)), 10)
    assert sorted(results) == ["denied", "ok"] and len(pids) == 2 and len(calls) == 1
    recent = 18 if base == 17 else 1
    await ledger(factory, 0, base + 1, recent)
    print(f"DISPATCH start={base} sessions=2 sent=1 denied=1 minute={recent} day={base+1}")


async def snapshot(factory, bid):
    async with factory() as db:
        row = await db.get(Battle, bid)
        counts = []
        for model in (BattleMessage, BattleRoundSummary):
            counts.append(await db.scalar(select(func.count()).select_from(model).where(model.battle_id == bid)))
        return row.status, row.final_answer, *counts, row.updated_at


async def start(factory, i=0):
    async with factory() as db:
        worker = BattleService(db)
        bid = await create(db, i, f"start{i}")
    await asyncio.gather(*list(service._workers))
    return worker, bid


async def delete_history(factory, bid, requests):
    async with factory() as db:
        assert await BattleService(db).delete_battle(bid, "0")
    async with factory() as db:
        assert await db.get(Battle, bid) is None
        with pytest.raises(RateLimitError):
            await create(db, 0, "after-delete")
    await ledger(factory, 1, requests)


@pytest.mark.parametrize("stop", [2, 4, 9])
async def test_late_reply(pg, monkeypatch, stop):
    factory, calls, _ = pg
    worker, bid = await start(factory)
    paused, release = asyncio.Event(), asyncio.Event()

    async def reply(self, model, *args):
        calls.append(model)
        if len(calls) == stop:
            paused.set()
        if len(calls) >= (stop - 1 if stop in (2, 4) else 9):
            await release.wait()
        return "late fictional answer"

    monkeypatch.setattr(ModelGatewayService, "complete", reply)
    async with asyncio.timeout(15):
        task = asyncio.create_task(execute(worker, bid))
        try:
            await paused.wait()
            await ledger(factory, 1, stop)
            async with factory() as db:
                # Must not block behind either provider I/O or a budget transaction.
                assert await db.scalar(text("SELECT pg_try_advisory_xact_lock(90871226)"))
                await db.execute(text("SET LOCAL lock_timeout = '1s'"))
                assert await BattleService(db).cancel_battle(bid, "0")
            before = await snapshot(factory, bid)
            assert before[0] == "failed" and "cancel" in before[1].lower()
            assert before[2:4] == {2:(0, 0), 4:(2, 1), 9:(8, 4)}[stop]
        finally:
            release.set()
            await task
    assert await snapshot(factory, bid) == before
    with pytest.raises(ForbiddenError):
        await budget.charge_dispatch(bid)
    await execute(worker, bid)
    assert len(calls) == stop
    await delete_history(factory, bid, stop)
    print(f"CANCEL at={stop} calls={stop} messages={before[2]} summaries={before[3]} late_writes=0 "
          f"new_calls=0 after_delete=1/{stop}")


async def test_failed_attempt(pg, monkeypatch):
    factory, calls, _ = pg
    worker, bid = await start(factory)
    both = asyncio.Barrier(2)

    async def fail(self, model, *args):
        calls.append(model)
        await both.wait()
        raise TimeoutError("fictional failure")

    monkeypatch.setattr(ModelGatewayService, "complete", fail)
    await asyncio.wait_for(execute(worker, bid), 10)
    status, explanation, msgs, rounds, _ = await snapshot(factory, bid)
    assert status == "failed" and "fictional" not in explanation
    assert (msgs, rounds, len(calls)) == (0, 0, 2)
    await ledger(factory, 1, 2)
    await delete_history(factory, bid, 2)
    print("FAILURE calls=2 slots=1 messages=0 refunds=0")


async def age(factory, *ids):
    async with factory.begin() as db:
        await db.execute(update(Battle).where(Battle.id.in_(ids)).values(
            updated_at=func.clock_timestamp() - budget.LEASE - timedelta(seconds=1)))


async def sweep(db, index):
    return await service.recover_abandoned(db)


async def test_worker_restart(pg, monkeypatch):
    factory, calls, queued = pg
    worker, pending = await start(factory)
    _, stopped = await start(factory, 1)
    _, healthy = await start(factory, 2)
    _, fresh = await start(factory, 3)
    paused = {bid: asyncio.Event() for bid in (stopped, healthy)}
    release = asyncio.Event()

    async def reply(self, model, *args):
        bid = self.battle_id
        calls.append(bid)
        if calls.count(bid) == 2:
            paused[bid].set()
        await release.wait()
        return "fictional response"

    monkeypatch.setattr(ModelGatewayService, "complete", reply)
    async with asyncio.timeout(25):
        lost = asyncio.create_task(execute(worker, stopped))
        await paused[stopped].wait()
        lost.cancel()
        with pytest.raises(asyncio.CancelledError):
            await lost
        assert (await snapshot(factory, stopped))[0] == "running"
        live = asyncio.create_task(execute(worker, healthy))
        try:
            await paused[healthy].wait()
            await age(factory, stopped, pending)
            active = await snapshot(factory, healthy)
            assert active[0] == "running"
            await ledger(factory, 4, 4)
            await execute(worker, pending)  # delayed delivery after lease expiry
            with pytest.raises(ForbiddenError):
                await budget.charge_dispatch(stopped)
            assert sum(await race(factory, 2, sweep)) == 2
            await ledger(factory, 4, 4)
            for bid in (pending, stopped):
                assert (await snapshot(factory, bid))[:4] == ("failed", service.INTERRUPTED, 0, 0)
                await execute(worker, bid)
            assert await snapshot(factory, healthy) == active
            assert (await snapshot(factory, fresh))[0] == "pending"
            assert sum(await race(factory, 2, sweep)) == 0
            await ledger(factory, 4, 4)
            assert len(queued) == 4 and len(calls) == 4
        finally:
            release.set()
            await live
    assert (await snapshot(factory, healthy))[:4] == ("completed", "fictional response", 8, 4)
    assert Counter(calls) == Counter({stopped: 2, healthy: 9})
    await ledger(factory, 4, 11)
    print("RESTART workers=2 closed_pending=1 closed_running=1 repeat=0 replays=0 "
          "fresh_pending=1 healthy_completed=1 final_slots=4 final_requests=11")


async def test_concurrent_claim(pg, monkeypatch):
    factory, calls, _ = pg
    worker, bid = await start(factory)

    async def reply(self, *args):
        calls.append(self.battle_id)
        return "done"

    monkeypatch.setattr(ModelGatewayService, "complete", reply)

    async def compete(db, i):
        await execute(worker, bid)

    await race(factory, 2, compete)
    assert (await snapshot(factory, bid))[:4] == ("completed", "done", 8, 4)
    assert calls == [bid] * 9
    await ledger(factory, 1, 9)
    print("CLAIM workers=2 completed=1 messages=8 summaries=4 requests=9")


async def test_lifespan_sweep(pg, monkeypatch):
    from app import main
    factory, calls, _ = pg
    _, bid = await start(factory)
    await age(factory, bid)
    monkeypatch.setattr(service, "SWEEP_SECONDS", 0.05)
    async with asyncio.timeout(8):
        async with main.lifespan(main.app):
            while (await snapshot(factory, bid))[0] != "failed":
                await asyncio.sleep(0.02)
            _, second = await start(factory, 1)
            await age(factory, second)
            while (await snapshot(factory, second))[0] != "failed":
                await asyncio.sleep(0.02)
        assert not any(t.get_name() == "battle-recovery" for t in asyncio.all_tasks())
    assert not calls
    await ledger(factory, 2, 0)
    print("LIFESPAN startup_closed=1 periodic_closed=1 calls=0 clean_shutdown=1")


async def test_skip_locked_then_recheck(pg):
    factory, calls, _ = pg
    _, bid = await start(factory)
    await age(factory, bid)
    async with factory.begin() as writer:
        row = await writer.scalar(select(Battle).where(Battle.id == bid).with_for_update())
        async with asyncio.timeout(3):
            assert sum(await race(factory, 2, sweep)) == 0
        await ledger(factory, 1, 0)
        # A legitimate checkpoint became visible before the next sweep.
        row.updated_at = func.clock_timestamp()
    assert sum(await race(factory, 2, sweep)) == 0
    await ledger(factory, 1, 0)
    assert (await snapshot(factory, bid))[0] == "pending"
    await age(factory, bid)
    assert sum(await race(factory, 2, sweep)) == 1
    assert (await snapshot(factory, bid))[:2] == ("failed", service.INTERRUPTED)
    assert not calls
    await ledger(factory, 1, 0)
    print("LOCKED skipped=1 refreshed_preserved=1 expired_closed=1 calls=0")


async def test_recovered_synthesis_cannot_publish(pg, monkeypatch):
    factory, calls, _ = pg
    worker, bid = await start(factory)
    paused, release = asyncio.Event(), asyncio.Event()

    async def reply(self, model, *args):
        calls.append(model)
        if len(calls) == 9:
            paused.set()
            await release.wait()
        return "fictional result"

    monkeypatch.setattr(ModelGatewayService, "complete", reply)
    async with asyncio.timeout(15):
        task = asyncio.create_task(execute(worker, bid))
        try:
            await paused.wait()
            await age(factory, bid)  # simulate a process suspended beyond its lease
            assert sum(await race(factory, 2, sweep)) == 1
            before = await snapshot(factory, bid)
            assert before[:4] == ("failed", service.INTERRUPTED, 8, 4)
            await ledger(factory, 1, 9)
        finally:
            release.set()
            await task
    assert await snapshot(factory, bid) == before
    assert len(calls) == 9
    await ledger(factory, 1, 9)
    print("FENCED recovered=1 late_completions=0 calls=9 slots=1")


@pytest.mark.parametrize("count,period,reason", [(18, 5, "minute"), (36, 120, "requests")])
async def test_no_start_when_dispatch_budget_exhausted(pg, count, period, reason):
    factory, calls, queued = pg
    async with factory.begin() as db:
        now = await db.scalar(select(func.clock_timestamp()))
        db.add_all(Event(kind="request", at=now-timedelta(seconds=period)) for _ in range(count))
    async with factory() as db:
        with pytest.raises(RateLimitError) as exc:
            await create(db, 0, "no-room")
        assert exc.value.details["scope"] == reason
    assert not queued and not calls
    await ledger(factory, 0, count, minute=count if period < 60 else 0)


async def test_personal_window_and_hold(pg, monkeypatch):
    factory, calls, queued = pg
    async with factory.begin() as db:
        now = await db.scalar(select(func.clock_timestamp()))
        prior = now - timedelta(hours=23)
        db.add(Event(kind="battle", user_id="0", at=prior))
    async with factory() as db:
        with pytest.raises(RateLimitError) as exc:
            await create(db, 0, "wait")
        assert exc.value.details == {"scope":"personal", "retry_at":(prior+timedelta(hours=24)).isoformat()}
    monkeypatch.setattr(get_settings(), "INTERNAL_FREE_TRIAL_ENABLED", False)
    async with factory() as db:
        with pytest.raises(ForbiddenError):
            await create(db, 1, "held")
    assert not calls and not queued
    await ledger(factory, 1, 0)


async def test_request_identity_and_explicit_retry(pg, monkeypatch):
    factory, calls, queued = pg
    _, bid = await start(factory)
    async with factory() as db:
        with pytest.raises(ConflictError):
            await BattleService(db).create_battle("0", BattleCreateRequest(
                question="A different fictional decision?", modelA="gemma",
                modelB="nemotron_lightning", clientBattleId="start0"))
    async with factory() as db:
        with pytest.raises(ConflictError):
            await BattleService(db).retry_battle(bid, "0")
    async with factory() as db:
        assert await BattleService(db).cancel_battle(bid,"0")
    async with factory() as db:
        with pytest.raises(RateLimitError):
            await BattleService(db).retry_battle(bid, "0")
    async with factory.begin() as db:
        await db.execute(update(Event).values(at=func.clock_timestamp()-timedelta(hours=25)))
    with monkeypatch.context() as patch:
        patch.setattr(get_settings(), "INTERNAL_FREE_TRIAL_ENABLED", False)
        async with factory() as db:
            with pytest.raises(ForbiddenError):
                await BattleService(db).retry_battle(bid, "0")
    assert queued == [bid] and not calls
    async with factory() as db:
        new = await BattleService(db).retry_battle(bid, "0")
    await asyncio.gather(*list(service._workers))
    assert new.battleId != bid and queued == [bid, new.battleId]
    await ledger(factory, 1, 0)
    print("PASS identity conflict, pending refusal, cancel, quota, hold and explicit new attempt")
