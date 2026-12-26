"""MongoDB is authoritative. Materialize a bounded relational view in RAM for the beta.

Each domain record lives in its own BSON document. One connection per process
serializes local transactions, including quota checks. A MongoDB transaction
checks the current revision and atomically persists only modified records.
No data file, deferred write-behind, background backup or SQL server is required.
"""
import asyncio
from collections import defaultdict
from uuid import uuid4

from bson import BSON
from pymongo import AsyncMongoClient, DeleteOne, ReplaceOne
from pymongo.errors import PyMongoError
from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern
from sqlalchemy import event
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import AsyncAdaptedQueuePool
from sqlalchemy.schema import CreateIndex, CreateTable

from app.core.errors import ConflictError, ServiceUnavailableError
from app.db.base import Base
import app.db.auth_models  # noqa: F401
import app.proposals.entities  # noqa: F401

# Leave headroom for Python, indexes, a cold reload and the web server on Render Free.
MAX_BYTES = 32 * 1024 * 1024
MAX_ROWS = 50_000
META = "_state"
SCHEMA = 1


def unavailable():
    return ServiceUnavailableError("The Atlas store could not be verified. Try again later.")


async def one(db, sql, params=()):
    async with db.execute(sql, params) as cursor:
        return await cursor.fetchone()


class AtlasStore:
    def __init__(self, uri, database="sangramai"):
        self.client = AsyncMongoClient(
            uri, appname="sangramai", serverSelectionTimeoutMS=5000,
            connectTimeoutMS=5000, socketTimeoutMS=10000, maxPoolSize=4,
        )
        self.records = self.client[database].get_collection(
            "records", write_concern=WriteConcern("majority"), read_concern=ReadConcern("majority")
        )
        self.tables = {table.name: table for table in Base.metadata.sorted_tables}

    async def setup(self, db, dialect):
        await db.execute("PRAGMA foreign_keys=ON")
        await db.execute("PRAGMA temp_store=MEMORY")
        await db.execute("CREATE TABLE _local (rev TEXT, size INTEGER, count INTEGER)")
        await db.execute("CREATE TABLE _dirty (name TEXT, id TEXT, PRIMARY KEY(name,id))")
        for name, table in self.tables.items():
            await db.execute(str(CreateTable(table).compile(dialect=dialect)))
            for index in table.indexes:
                await db.execute(str(CreateIndex(index).compile(dialect=dialect)))
            for action, ref in (("INSERT", "NEW"), ("UPDATE", "NEW"), ("DELETE", "OLD")):
                await db.execute(
                    f'CREATE TRIGGER "{name}_{action}" AFTER {action} ON "{name}" '
                    f"BEGIN INSERT OR IGNORE INTO _dirty VALUES ('{name}',{ref}.id); END"
                )
        await db.commit()

    async def refresh(self, db):
        """Check Atlas on every checkout. Never use cached users after an outage."""
        local = await one(db, "SELECT rev FROM _local")
        state = await self.records.find_one({"_id": META})
        if state is None:
            if local or await self.records.find_one({}, {"_id": 1}):
                raise unavailable()
            await self.records.update_one({"_id": META}, {"$setOnInsert": {
                "rev": uuid4().hex, "schema": SCHEMA, "size": 0, "count": 0,
            }}, upsert=True)
            state = await self.records.find_one({"_id": META})
        if not state or state.get("schema") != SCHEMA:
            raise unavailable()
        if local and local[0] == state["rev"]:
            return
        # Stage the reload in one SQL transaction. Detect a concurrent writer
        # by checking the non-repeating revision again after the last batch.
        await db.execute("BEGIN")
        try:
            for name in reversed(self.tables):
                await db.execute(f'DELETE FROM "{name}"')
            await db.execute("PRAGMA defer_foreign_keys=ON")
            size = count = 0
            batches = defaultdict(list)
            async for doc in self.records.find({"_id": {"$ne": META}}):
                name = doc["table"]
                row = doc["row"]
                if name not in self.tables or doc["_id"] != f"{name}:{row['id']}":
                    raise unavailable()
                size += len(BSON.encode(doc))
                count += 1
                if size > MAX_BYTES or count > MAX_ROWS:
                    raise unavailable()
                if set(row) != set(self.tables[name].columns.keys()):
                    raise unavailable()
                batches[name].append(tuple(row[c.name] for c in self.tables[name].columns))
            if (size, count) != (state["size"], state["count"]) or not await self.records.find_one(
                {"_id": META, "rev": state["rev"]}, {"_id": 1}
            ):
                raise unavailable()
            for name, table in self.tables.items():
                if batches[name]:
                    marks = ",".join("?" for _ in table.columns)
                    await db.executemany(f'INSERT INTO "{name}" VALUES ({marks})', batches.pop(name))
            await db.execute("DELETE FROM _dirty")
            await db.execute("DELETE FROM _local")
            await db.execute("INSERT INTO _local VALUES (?,?,?)", (state["rev"], size, count))
            await db.commit()
        except BaseException:
            await db.rollback()
            raise

    async def persist(self, db):
        async with db.execute("SELECT name,id FROM _dirty") as cursor:
            dirty = await cursor.fetchall()
        if not dirty:
            return
        rev, size, count = await one(db, "SELECT rev,size,count FROM _local")
        next_rev = uuid4().hex
        changes = {}
        for name, key in dirty:
            table = self.tables[name]
            row = await one(db, f'SELECT * FROM "{name}" WHERE id=?', (key,))
            uid = f"{name}:{key}"
            changes[uid] = None if row is None else {
                "_id": uid, "table": name, "row": dict(zip(table.columns.keys(), row, strict=True))
            }
        async with self.client.start_session() as session:
            async with await session.start_transaction(
                read_concern=ReadConcern("snapshot"), write_concern=WriteConcern("majority")
            ):
                result = await self.records.update_one(
                    {"_id": META, "rev": rev, "schema": SCHEMA},
                    {"$set": {"rev": next_rev}}, session=session,
                )
                if result.matched_count != 1:
                    raise ConflictError("The data changed during this request. Please refresh.")
                async for old in self.records.find({"_id": {"$in": list(changes)}}, session=session):
                    size -= len(BSON.encode(old))
                    count -= 1
                ops = []
                for uid, doc in changes.items():
                    if doc is None:
                        ops.append(DeleteOne({"_id": uid}))
                    else:
                        size += len(BSON.encode(doc))
                        count += 1
                        ops.append(ReplaceOne({"_id": uid}, doc, upsert=True))
                if size > MAX_BYTES or count > MAX_ROWS:
                    raise ServiceUnavailableError("Beta storage capacity reached.")
                await self.records.bulk_write(ops, session=session)
                await self.records.update_one(
                    {"_id": META}, {"$set": {"size": size, "count": count}}, session=session,
                )
        # If the local commit fails, a different revision on checkout forces a reload.
        await db.execute("UPDATE _local SET rev=?,size=?,count=?", (next_rev, size, count))
        await db.execute("DELETE FROM _dirty")

    def engine(self):
        engine = create_async_engine(
            "sqlite+aiosqlite:///:memory:", poolclass=AsyncAdaptedQueuePool,
            pool_size=1, max_overflow=0, pool_timeout=10, hide_parameters=True,
        )
        engine.sync_engine.dialect.sangram_atlas = True

        @event.listens_for(engine.sync_engine, "connect")
        def connect(raw, _):
            raw.run_async(lambda db: self.setup(db, engine.sync_engine.dialect))

        @event.listens_for(engine.sync_engine, "checkout")
        def refresh(raw, *_):
            try:
                raw.run_async(self.refresh)
            except (PyMongoError, TimeoutError):
                raise unavailable() from None

        @event.listens_for(engine.sync_engine, "commit")
        def commit(conn):
            raw = conn.connection.dbapi_connection
            try:
                raw.run_async(self.persist)
            except BaseException as exc:
                raw.rollback()
                if isinstance(exc, (PyMongoError, asyncio.TimeoutError)):
                    raise unavailable() from None
                raise

        return engine
