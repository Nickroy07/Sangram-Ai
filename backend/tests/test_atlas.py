"""Exercise a real disposable local replica set. Never take production credentials."""
import os
import uuid

import pytest
from pymongo.errors import ConnectionFailure
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.config import Settings
from app.core.errors import ConflictError, ServiceUnavailableError
from app.db.atlas import AtlasStore
from app.proposals.entities import User, Profile


@pytest.mark.parametrize("target", [
    "mongodb://localhost:27017",
    "mongodb+srv://user:secret@example.invalid/",
    "mongodb+srv://user:secret@test.mongodb.net/?tls=false",
    "mongodb+srv://test.mongodb.net/",
    "mongodb+srv://user:secret@test.mongodb.net/other",
])
def test_atlas_production_contract(target):
    with pytest.raises(ValueError, match="Atlas"):
        Settings(_env_file=None, ENVIRONMENT="production", DATABASE_URL=target,
                 SECRET_KEY="x"*48, FRONTEND_URL="https://sangramai.tech",
                 ALLOWED_ORIGINS=["https://sangramai.tech"], COOKIE_SECURE=True,
                 EMAIL_BACKEND="resend", RESEND_API_KEY="fixture")


@pytest.fixture
async def replicas():
    port = os.environ.get("SANGRAM_TEST_MONGO_PORT")
    if not port:
        pytest.skip("Set SANGRAM_TEST_MONGO_PORT for the disposable localhost replica set")
    endpoint = f"mongodb://127.0.0.1:{int(port)}/?directConnection=true"
    name = "test_sangram_" + uuid.uuid4().hex
    stores = [AtlasStore(endpoint, name) for _ in range(2)]
    engines = [store.engine() for store in stores]
    factories = [async_sessionmaker(e, expire_on_commit=False) for e in engines]
    try:
        yield stores, engines, factories
    finally:
        for engine in engines:
            await engine.dispose()
        await stores[0].client.drop_database(name)
        for store in stores:
            await store.client.close()


async def test_durable_writes_conflicts_rollback_and_cascade(replicas, monkeypatch):
    stores, engines, (a, b) = replicas
    async with a.begin() as db:
        db.add(User(id="one", email="first@example.org", password_hash="fixture"))
        await db.flush()
        db.add(Profile(id="profile", user_id="one", name="Sangram"))
    await engines[0].dispose()
    async with a() as first, b() as second:
        original = await first.get(User, "one")
        other = await second.get(User, "one")
        assert original.email == other.email == "first@example.org"
        original.email = "updated@example.org"
        await first.commit()
        other.email = "stale@example.org"
        with pytest.raises(ConflictError):
            await second.commit()
    async with b() as db:
        user = await db.get(User, "one")
        assert user.email == "updated@example.org"
        user.email = "rollback@example.org"
        await db.flush()
        await db.rollback()
    async with b() as db:
        user = await db.get(User, "one")
        assert user.email == "updated@example.org"
        user.email = "failure@example.org"

        async def fail(*args, **kwargs):
            raise ConnectionFailure("offline")

        with monkeypatch.context() as patch:
            patch.setattr(type(stores[1].records), "bulk_write", fail)
            with pytest.raises(ServiceUnavailableError):
                await db.commit()
    async with b() as db:
        assert (await db.get(User, "one")).email == "updated@example.org"
    async with a.begin() as db:
        await db.execute(delete(User).where(User.id == "one"))
    await engines[1].dispose()
    async with b() as db:
        assert not await db.scalar(select(User))
        assert not await db.scalar(select(Profile))
    assert await stores[0].records.count_documents({}) == 1


@pytest.mark.parametrize("limit,expected", [("MAX_ROWS", 50_000), ("MAX_BYTES", 32*1024*1024)])
async def test_over_capacity_does_not_change_revision(replicas, monkeypatch, limit, expected):
    from app.db import atlas
    stores, engines, (a, b) = replicas
    assert getattr(atlas, limit) == expected
    async with a.begin() as db:
        db.add(User(id="one", email="one@example.invalid", password_hash="fixture"))
    state = await stores[0].records.find_one({"_id": atlas.META})
    with monkeypatch.context() as patch:
        patch.setattr(atlas, limit, state["count" if limit == "MAX_ROWS" else "size"])
        with pytest.raises(ServiceUnavailableError):
            async with a.begin() as db:
                db.add(User(id="two", email="two@example.invalid", password_hash="fixture"))
    assert await stores[0].records.find_one({"_id": atlas.META}) == state
    async with b() as db:
        assert await db.get(User, "one") is not None
        assert await db.get(User, "two") is None
