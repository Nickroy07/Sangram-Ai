from copy import deepcopy

from app.services.free_catalog_check import check_model
from app.services.model_gateway import FREE_MODELS

MODEL = FREE_MODELS["gemma"]
CATALOG = [{"id": MODEL, "architecture": {"input_modalities": ["text"], "output_modalities": ["text"]},
            "pricing": {"prompt": "0", "completion": "0"}}]
DETAILS = {"id": MODEL, "endpoints": [
    {"pricing": {"prompt": "0", "completion": "0", "discount": 0}, "status": 0, "uptime_last_5m": 100}
]}


def test_metadata_accepts_exact_free_healthy_endpoint():
    assert check_model(MODEL, CATALOG, DETAILS) == []


def test_metadata_rejects_paid_or_missing_variant():
    assert check_model(MODEL, [], DETAILS)
    catalog = deepcopy(CATALOG)
    catalog[0]["pricing"]["prompt"] = "0.00001"
    assert check_model(MODEL, catalog, DETAILS)
    catalog[0]["pricing"] = {"prompt": "0"}
    assert check_model(MODEL, catalog, DETAILS)


def test_metadata_rejects_unhealthy_or_wrong_endpoint():
    details = deepcopy(DETAILS)
    details["endpoints"][0]["uptime_last_5m"] = 0
    assert check_model(MODEL, CATALOG, details)
    details["endpoints"][0]["uptime_last_5m"] = 100
    details["endpoints"][0]["pricing"]["request"] = "0.1"
    assert check_model(MODEL, CATALOG, details)
    assert check_model(MODEL, CATALOG, {**DETAILS, "id": MODEL.removesuffix(":free")})
