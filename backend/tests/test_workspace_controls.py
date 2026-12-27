"""Two real test cookie jars and an isolated database. No external services."""
from datetime import datetime, timezone
import secrets

import pytest
from sqlalchemy import select

from app.core.errors import RateLimitError
from app.db.auth_models import UserSession
from app.proposals.entities import Battle, BattleMessage, SavedAnswer, User, FreeBudgetEvent
from app.services.free_budget import reserve_battle


@pytest.mark.asyncio
async def test_workspace_controls(client, client_b, db_factory, outbox):
    password = "By8!" + secrets.token_urlsafe(14)
    path = "/api/users/me/export"
    assert (await client.get(path)).status_code == 401
    owners = {}
    for c, label in [(client, "first"), (client_b, "second")]:
        email = label+"@example.org"
        assert (await c.post("/api/auth/register", json=dict(email=email, name="Fixture", password=password))).is_success
        assert (await c.post("/api/auth/verify-email",json={"code":outbox.last_code()})).is_success
        async with db_factory.begin() as db:
            uid = await db.scalar(select(User.id).where(User.email==email))
            owners[label] = uid
            db.add(Battle(id=label,user_id=uid,question="Same title",model_a="a",model_b="b",
                          status="completed",final_answer=label,client_battle_id="private-reference"))
            await db.flush()
            db.add(BattleMessage(id=label,battle_id=label,round=1,stage_key="intro",stage_label="Intro",
                                 speaker="A",model_id="a",model_name="A",provider="mock",model_label="A",text=label))
            db.add(SavedAnswer(id=label,user_id=uid,battle_id=label,question="Same title",fighters="a,b",final_answer=label))
            db.add(FreeBudgetEvent(id=label,user_id=uid,kind="battle",at=datetime.now(timezone.utc)))
    for c, label, other in [(client, "first","second"), (client_b,"second","first")]:
        r = await c.get(path)
        assert r.status_code == 200 and "no-store" in r.headers["cache-control"]
        assert all(x not in r.text for x in (other, password,"password_hash","private-reference","token","session","google_sub"))
        data = r.json()
        assert data["profile"]["email"] == label+"@example.org"
        assert [x["id"] for x in data["battles"]] == [label]
        assert [x["text"] for x in data["messages"]] == [label]
        assert [x["final_answer"] for x in data["saved"]] == [label]
    assert (await client.delete("/api/battles/second")).status_code in (403,404)
    assert (await client.delete("/api/battles/first")).is_success
    after = (await client.get(path)).json()
    assert not after["battles"] and not after["messages"] and len(after["saved"])==1
    async with db_factory() as db:
        with pytest.raises(RateLimitError):
            await reserve_battle(db, owners["first"], datetime.now(timezone.utc))
    assert (await client.request("DELETE","/api/users/me",json={"password":"wrong"})).status_code in (400,422)
    assert (await client.get(path)).status_code==200
    assert (await client.request("DELETE","/api/users/me",json={"password":password})).is_success
    assert (await client.get(path)).status_code==401
    assert (await client_b.get(path)).json()["saved"][0]["final_answer"]=="second"
    async with db_factory() as db:
        assert not await db.get(User,owners["first"])
        assert not await db.get(SavedAnswer,"first")
        assert not await db.scalar(select(UserSession).where(UserSession.user_id==owners["first"]))
        assert (await db.get(FreeBudgetEvent,"first")).user_id is None
