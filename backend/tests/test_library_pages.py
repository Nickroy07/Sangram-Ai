import json
from datetime import datetime, timezone, timedelta
from secrets import token_urlsafe

import pytest
from sqlalchemy import select

from app.proposals.entities import Battle, SavedAnswer, User


@pytest.mark.asyncio
async def test_owner_paging_and_repeat_save(client, client_b, db_factory, outbox):
    now = datetime.now(timezone.utc)
    for c, owner in ((client,"east"), (client_b,"west")):
        email = owner+"@example.org"
        assert (await c.post("/api/auth/register",json={"email":email,"name":"Fixture","password":"Qa9!"+token_urlsafe(14)})).is_success
        assert (await c.post("/api/auth/verify-email",json={"code":outbox.last_code()})).is_success
        async with db_factory.begin() as db:
            uid = await db.scalar(select(User.id).where(User.email==email))
            for i in range(75):
                dt = now - timedelta(minutes=i)
                bid = f"{owner}-{i}"
                title = "निर्णय परीक्षण" if i in (34,74) else "Shared test question"
                db.add(Battle(id=bid,user_id=uid,status="completed",model_a="gemma",model_b="nemotron_lightning",
                              question=title,final_answer=bid,created_at=dt))
                if i<35:
                    db.add(SavedAnswer(id=bid,user_id=uid,battle_id=bid,question=title,created_at=dt,
                                       final_answer=bid,fighters=json.dumps(["gemma","nemotron_lightning"])))
    for c, owner in ((client,"east"),(client_b,"west")):
        for path,n,title in (("saved",35,"question"),("battles",75,"title")):
            rows = []
            for p in range(1,(n+19)//20+1):
                data = (await c.get(f"/api/{path}?page={p}&page_size=20")).json()
                assert data["total"] == n
                rows.extend(data["items"])
            assert [r["id"] for r in rows] == [f"{owner}-{i}" for i in range(n)]
            assert rows[-1][title]=="निर्णय परीक्षण"
        body = dict(battleId=owner+"-74",question="Shared test question",finalAnswer="ignored",fighters=["a","b"])
        first = (await c.post("/api/saved",json=body)).json()
        assert (await c.get("/api/saved")).json()["total"]==36
        second = (await c.post("/api/saved",json=body)).json()
        assert first["id"] == second["id"]
        assert (await c.get("/api/saved")).json()["total"]==36

    path = "/api/saved/east-0/journal"
    entry = dict(decision="Choose option A",zone="Asia/Kolkata",review="2027-01-01",outcome="")
    assert (await client.put(path,json={"entry":entry})).json()["entry"] == entry
    assert (await client_b.put(path,json={"entry":entry})).status_code == 404
    assert (await client.put(path,json={"entry":{**entry,"zone":"missing/invalid"}})).status_code in (400,422)
    entry["outcome"] = "Completed locally"
    assert (await client.put(path,json={"entry":entry})).json()["entry"] == entry
    assert "Completed locally" in (await client.get("/api/users/me/export")).text
    assert "Completed locally" not in (await client_b.get("/api/users/me/export")).text
    assert (await client.put(path,json={"entry":None})).json()["entry"] is None
    assert "Completed locally" not in (await client.get("/api/users/me/export")).text
    assert (await client.get("/api/saved")).json()["total"]==36
