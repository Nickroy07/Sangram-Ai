"""Pure synthetic ledger. An actual provider trial remains blocked."""
import pytest

from app.services.model_gateway import FREE_MODELS
from qa20.review import TrialReview


def receipt(index):
    return {"id":f"fixture-{index}", "model":list(FREE_MODELS.values())[index%2],
            "created":101, "usage":{"cost":0}}


@pytest.mark.parametrize("problem", ["missing","stale","ambiguous","paid","wrong-model","unknown-cost","duplicate","future"])
def test_bad_evidence_stops_next_synthetic_dispatch(problem):
    gate = TrialReview(held=False)
    attempts = []
    for index in range(9):
        if gate.held:
            break
        attempts.append(index)
        row = receipt(index)
        evidence = [row.copy()]
        if index == 1:
            if problem == "missing": evidence = []
            if problem == "ambiguous": evidence.append(row.copy())
            if problem == "stale": evidence[0]["created"] = 99
            if problem == "future": evidence[0]["created"] = 104
            if problem == "paid": evidence[0]["usage"] = {"cost":"0.0001"}
            if problem == "wrong-model": evidence[0]["model"] = "other"
            if problem == "unknown-cost": evidence[0].pop("usage")
            if problem == "duplicate": evidence[0]["id"] = "fixture-0"
        gate.review(row["id"],row["model"],100,102,evidence)
    assert attempts == [0,1] and gate.held and len(gate.seen) == 1


def test_initial_hold_and_nine_unique_mock_receipts():
    gate = TrialReview()
    assert not gate.review("x","x",100,102,[])
    assert not gate.seen
    gate = TrialReview(held=False)
    for index in range(9):
        row = receipt(index)
        assert gate.review(row["id"],row["model"],100,102,[row])
    assert gate.held and len(gate.seen)==9
