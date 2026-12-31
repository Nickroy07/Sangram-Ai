"""Replay persisted failures with a real owner session and no provider."""
import asyncio
import json

import pytest
from sqlalchemy import select

from app.proposals.entities import Battle, FreeBudgetEvent, User
from app.services import battle_service, battle_stream_service, free_budget


@pytest.mark.parametrize("case", ["legacy", "cancel", "interrupted", "disconnect"])
async def test_failure_replay(auth_client, mock_principal, db_factory, monkeypatch, case):
    monkeypatch.setattr(battle_stream_service, "get_session_factory", lambda: db_factory)
    owner = mock_principal.user_id
    marker = "synthetic-private-diagnostic"
    stored = {
        "legacy": battle_service.INTERRUPTED + " " + marker,
        "interrupted": battle_service.INTERRUPTED,
    }.get(case)
    async with db_factory() as db:
        db.add(User(id=owner, email="reader@example.org", password_hash="unused", is_verified=True))
        await db.flush()
        await free_budget.reserve_battle(db, owner, await free_budget.lock_budget(db))
        db.add(Battle(id="story", user_id=owner, question="Which train should we take?",
                      model_a="gemma", model_b="nemotron_lightning",
                      status="failed" if stored else "running", final_answer=stored))
        await db.commit()

    path = "/api/battles/story"
    if case == "cancel":
        assert (await auth_client.post(path + "/cancel")).status_code == 200
    if case == "disconnect":
        def unavailable():
            raise RuntimeError(marker)

        monkeypatch.setattr(battle_stream_service, "get_session_factory", unavailable)

    detail = await auth_client.get(path)
    history = await auth_client.get("/api/battles")
    stream = await asyncio.wait_for(auth_client.get(path + "/events"), timeout=5)
    for response in (detail, history, stream):
        assert response.status_code == 200
        assert marker not in response.text

    events = [line for line in stream.text.splitlines() if line.startswith("event: ")]
    assert events == ["event: battle.error", "event: battle.done"]
    error = json.loads(next(line[6:] for line in stream.text.splitlines() if line.startswith("data: ")))
    if case == "disconnect":
        assert error["code"] == "STREAM_ERROR" and error["retryable"] is True
        assert detail.json()["status"] == "running"
    else:
        assert error["retryable"] is False
        assert detail.json()["status"] == "failed"
        assert error["message"] == detail.json()["finalAnswer"] == history.json()["items"][0]["summary"]
        if case == "cancel":
            assert "cancelled" in error["message"] and "slot remains used" in error["message"]
        elif case == "interrupted":
            assert error["message"] == battle_service.INTERRUPTED
        else:
            assert error["message"] and "interrupted" not in error["message"]

    async with db_factory() as db:
        assert (await db.scalars(select(FreeBudgetEvent.kind))).all() == ["battle"]
