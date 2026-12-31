"""Free beta through the ASGI app, with captured email and no outbound HTTP."""
import asyncio
import json

import httpx
import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.proposals.entities import FreeBudgetEvent
from app.services import battle_service, battle_stream_service, free_budget
from app.services.model_gateway import FREE_MODELS


@pytest.mark.parametrize("synthesis_finish", ["stop", "length"])
async def test_verified_free_battle(client, client_b, outbox, db_factory, monkeypatch, synthesis_finish):
    monkeypatch.setattr(get_settings(), "FREE_ONLY", True)
    monkeypatch.setattr(get_settings(), "ENVIRONMENT", "test")
    monkeypatch.setattr(get_settings(), "INTERNAL_FREE_TRIAL_ENABLED", True)
    monkeypatch.setattr(get_settings(), "OPENROUTER_API_KEY", "test-only")
    for module in (battle_service, battle_stream_service, free_budget):
        monkeypatch.setattr(module, "get_session_factory", lambda: db_factory)

    # The in-memory SQLite fixture shares one connection across speaker tasks.
    lock = asyncio.Lock()

    async def charge(battle_id):
        async with lock:
            await free_budget.charge_dispatch(battle_id)

    monkeypatch.setattr(battle_service, "charge_dispatch", charge)
    calls = []
    verdict = "Take the train for a predictable arrival. Use the bus if the line closes."

    async def provider(self, request):
        assert str(request.url) == "https://openrouter.ai/api/v1/chat/completions"
        body = json.loads(request.content)
        assert body["model"] in FREE_MODELS.values()
        assert body["provider"]["allow_fallbacks"] is False
        assert body["provider"]["max_price"] == {"prompt": 0, "completion": 0, "request": 0}
        calls.append(body)
        answer = verdict if len(calls) == 9 else f"argument-{len(calls)}"
        choice = {"finish_reason": synthesis_finish if len(calls) == 9 else "stop",
                  "message": {"content": answer}}
        return httpx.Response(200, json={"choices": [choice], "usage": {"cost": 0}})

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", provider)

    # Wait for the actual background worker before replaying persisted events.
    finished = asyncio.Event()
    execute = battle_service.BattleService._execute

    async def tracked(self, battle_id):
        await execute(self, battle_id)
        finished.set()

    monkeypatch.setattr(battle_service.BattleService, "_execute", tracked)

    account = {"name": "Beta Tester", "email": "beta@example.org", "password": "test-only-123"}
    assert (await client.post("/api/auth/register", json=account)).status_code == 201
    payload = {"modelA": "gemma", "modelB": "nemotron_lightning", "clientBattleId": "first",
               "question": "Should I take the train or the bus?", "context": "Arrival time matters."}
    assert (await client.post("/api/battles", json=payload)).status_code == 403
    assert not calls
    verified = await client.post("/api/auth/verify-email", json={"code": outbox.last_code()})
    assert verified.json()["verified"] is True
    assert (await client.get("/api/users/me/profile")).json()["email_verified"] is True
    catalog = (await client.get("/api/models")).json()
    assert {m["id"]: m["apiModel"] for m in catalog if m["is_available"]} == FREE_MODELS
    lenses = (await client.get("/api/archetypes")).json()
    payload.update(archetypeA=lenses[0]["id"], archetypeB=lenses[1]["id"])
    onboarding = await client.put("/api/users/me/onboarding", json={
        "occupation": "Student", "models": list(FREE_MODELS), "archetype": payload["archetypeA"],
    })
    assert onboarding.json()["onboarding_completed"] is True

    created = await client.post("/api/battles", json=payload)
    assert created.status_code == 201
    await asyncio.wait_for(finished.wait(), timeout=10)
    path = "/api/battles/" + created.json()["battleId"]
    result = (await client.get(path)).json()
    assert len(calls) == 9
    prompts = [call["messages"][-1]["content"] for call in calls]
    assert prompts[0] == prompts[1] and "argument-" not in prompts[0]
    assert payload["question"] in prompts[0] and payload["context"] in prompts[0]
    for i in range(0, 8, 2):
        assert {call["model"] for call in calls[i:i + 2]} == set(FREE_MODELS.values())
    for prompt in prompts[2:4]:
        assert "argument-1" in prompt and "argument-2" in prompt and "argument-3" not in prompt
    for n in range(1, 9):
        assert prompts[-1].count(f"argument-{n}") == 1
    assert "Opening Arguments" in result["roundSummaries"][0]
    assert "argument-1" in result["roundSummaries"][0]
    assert "argument-2" in result["roundSummaries"][0]
    assert all(m["challenges"] is None for m in result["messages"][:2])
    assert {m["challenges"] for m in result["messages"][2:4]} == {"argument-1", "argument-2"}
    assert len(result["messages"]) == 8 and len(result["roundSummaries"]) == 4
    events = await asyncio.wait_for(client.get(created.json()["streamUrl"]), timeout=5)
    history = (await client.get("/api/battles")).json()["items"][0]
    saved = await client.post("/api/saved", json={
        "battleId": created.json()["battleId"], "question": "stale text",
        "finalAnswer": "stale text", "fighters": [],
    })
    if synthesis_finish == "length":
        # Even plausible text can be cut off. Never publish or save it as a verdict.
        assert result["status"] == history["status"] == "failed"
        assert result["finalAnswer"] == history["summary"]
        assert "slot remains used" in result["finalAnswer"]
        assert verdict not in result["finalAnswer"] and verdict not in history["summary"]
        assert "event: battle.error\n" in events.text and "event: battle.final\n" not in events.text
        assert verdict not in events.text
        assert saved.status_code == 422
        assert not (await client.get("/api/saved")).json()["items"]
    else:
        assert result["status"] == "completed" and result["finalAnswer"] == verdict
        assert events.text.count("event: battle.final\n") == 1 and verdict in events.text
        assert history["summary"] == verdict
        assert saved.is_success, saved.text
        record = (await client.get("/api/saved")).json()["items"][0]
        assert record["question"] == payload["question"] and record["finalAnswer"] == verdict
        assert record["fighters"] == [payload["modelA"], payload["modelB"]]

    other = {**account, "email": "other@example.org"}
    assert (await client_b.post("/api/auth/register", json=other)).status_code == 201
    assert not (await client_b.get("/api/battles")).json()["items"]
    for url in (path, created.json()["streamUrl"]):
        denied = await client_b.get(url)
        assert denied.status_code in (403, 404) and verdict not in denied.text

    replay = await client.post("/api/battles", json=payload)
    assert replay.json() == created.json()
    assert (await client.delete(path)).status_code == 200
    assert (await client.post("/api/battles", json={**payload, "clientBattleId": "next"})).status_code == 429
    async with db_factory() as db:
        receipts = (await db.scalars(select(FreeBudgetEvent.kind))).all()
        assert receipts.count("battle") == 1 and receipts.count("request") == 9
