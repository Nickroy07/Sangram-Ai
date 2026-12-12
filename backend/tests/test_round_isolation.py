"""No credentials or network required."""
import asyncio
from types import SimpleNamespace

import pytest

from app.services.battle_service import collect_round


@pytest.mark.asyncio
@pytest.mark.parametrize("prior", [[], ["A: earlier", "B: earlier"]])
@pytest.mark.parametrize("pair", [("one", "two"), ("two", "one")])
async def test_equal_context_and_stable_slot_order(prior, pair):
    seen = {}
    second_finished = asyncio.Event()

    async def complete(model, system, question, history):
        seen[model] = (question, history)
        if model == pair[0]:
            await second_finished.wait()
        else:
            second_finished.set()
        return model

    result = await asyncio.wait_for(
        collect_round(SimpleNamespace(complete=complete), pair, ["A", "B"], "Q", prior),
        timeout=2,
    )
    assert result == list(pair)
    assert seen == {m: ("Q", "\n\n".join(prior)) for m in pair}


@pytest.mark.asyncio
async def test_provider_failure_stops_sibling():
    started = asyncio.Event()
    stopped = asyncio.Event()

    async def complete(model, *_):
        if model == "bad":
            await started.wait()
            raise RuntimeError("test failure")
        started.set()
        try:
            await asyncio.Event().wait()
        finally:
            stopped.set()

    with pytest.raises(ExceptionGroup) as failure:
        await asyncio.wait_for(
            collect_round(SimpleNamespace(complete=complete), ["bad", "slow"], ["A", "B"], "Q", []),
            timeout=2,
        )
    assert failure.value.subgroup(RuntimeError)
    assert stopped.is_set()
