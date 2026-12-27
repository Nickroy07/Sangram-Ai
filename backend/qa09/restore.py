"""Disposable CI-only restore probe. No network target is accepted from the caller."""
import asyncio
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import sys

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.db.atlas import AtlasStore
from app.proposals.entities import User, Battle, BattleMessage, SavedAnswer, FreeBudgetEvent

MODELS = (User, Battle, BattleMessage, SavedAnswer, FreeBudgetEvent)


async def populate(factory):
    async with factory.begin() as db:
        for owner in ("one", "two"):
            db.add(User(id=owner, email=owner+"@example.invalid", password_hash="fixture"))
            await db.flush()
            db.add(Battle(id="b-"+owner, user_id=owner, question="Shared title",
                          model_a="a", model_b="b", status="completed", final_answer=owner))
            await db.flush()
            db.add(SavedAnswer(id="s-"+owner, user_id=owner, battle_id="b-"+owner,
                               question="Shared title", final_answer=owner, fighters="a,b"))
            for i in range(8):
                who = "AB"[i % 2]
                db.add(BattleMessage(id=f"{owner}-{i}", battle_id="b-"+owner,
                                     round=1+i//2, speaker=who, model_id=who, model_name=who,
                                     stage_key="demo", stage_label="demo", provider="mock",
                                     model_label=who, text=f"fixture-{owner}-{i}"))
            for kind in ["battle"] + ["request"]*9:
                db.add(FreeBudgetEvent(user_id=owner, kind=kind, at=datetime.now(timezone.utc)))
    # Flush an uncommitted change and lose the session. No saved copy or receipt may disappear.
    async with factory() as db:
        await db.delete(await db.get(SavedAnswer, "s-one"))
        await db.flush()


async def verify(factory):
    async with factory() as db:
        groups = [(await db.scalars(select(m).order_by(m.id))).all() for m in MODELS]
        assert [len(g) for g in groups] == [2,2,16,2,20]
        users, battles, messages, saved, receipts = groups
        assert {u.id for u in users} == {"one","two"}
        for user in users:
            uid = user.id
            assert [b.id for b in battles if b.user_id == uid] == ["b-"+uid]
            assert [(s.battle_id,s.final_answer) for s in saved if s.user_id == uid] == [("b-"+uid,uid)]
            assert [m.id for m in messages if m.battle_id == "b-"+uid] == [f"{uid}-{i}" for i in range(8)]
            assert sorted(r.kind for r in receipts if r.user_id==uid) == ["battle"]+["request"]*9
        rows = [[[getattr(r,c.key) for c in r.__table__.columns] for r in g] for g in groups]
        return hashlib.sha256(json.dumps(rows, default=str).encode()).hexdigest()


async def main():
    if not __debug__ or os.getenv("GITHUB_ACTIONS")!="true" or os.getenv("DATABASE_URL") or Path(".env").exists():
        raise SystemExit("Use the isolated restore workflow")
    backend, phase = sys.argv[1:]
    assert phase in ("seed","recover") and backend in ("mongo","pg")
    name = "qa09_"+phase
    store = None
    if backend=="pg":
        from qa04.run import validate
        url = os.environ["SANGRAM_PG_TEST_URL"]
        port, marker = validate(url)
        engine = create_async_engine(url.rsplit("/",1)[0]+"/"+name)
        async with engine.connect() as c:
            assert await c.scalar(text("SHOW cluster_name")) == marker
    else:
        store = AtlasStore("mongodb://127.0.0.1:27017/?directConnection=true",name)
        engine = store.engine()
    try:
        factory = async_sessionmaker(engine, expire_on_commit=False)
        if phase=="seed":
            await populate(factory)
        digest = await verify(factory)
        proof = Path(os.environ["RUNNER_TEMP"])/("qa09-"+backend)
        if phase=="seed":
            proof.write_text(digest)
        else:
            assert digest==proof.read_text()
            proof.unlink()
            print("PASS", backend, "restored accounts=2 battles=2 messages=16 saved=2 receipts=20 identical content and ownership")
    finally:
        await engine.dispose()
        if store:
            await store.client.close()


if __name__ == "__main__":
    asyncio.run(main())
