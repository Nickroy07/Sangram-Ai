"""Unauthenticated, non-inference check for the pinned OpenRouter beta routes.

Run from backend: python -m app.services.free_catalog_check
Public catalog and endpoint metadata are not proof of account access or cost.
No key is read or sent. No model request is made.
"""
from decimal import Decimal, InvalidOperation

import httpx

from app.services.model_gateway import FREE_MODELS

BASE_URL = "https://openrouter.ai/api/v1/models"


def zero_pricing(pricing: dict) -> bool:
    """Require explicit zero text token prices and zero for any other listed fee."""
    if not isinstance(pricing, dict) or not {"prompt", "completion"} <= pricing.keys():
        return False
    try:
        return all(
            Decimal(str(value)).is_finite() and Decimal(str(value)) == 0
            for name, value in pricing.items() if name != "discount"
        )
    except (InvalidOperation, TypeError, ValueError):
        return False


def check_model(model_id: str, catalog: list, details: dict) -> list[str]:
    problems = []
    if not model_id.endswith(":free"):
        problems.append("not an explicit :free request ID")
    if not isinstance(catalog, list) or not isinstance(details, dict):
        return problems + ["malformed public metadata"]
    matches = [row for row in catalog if isinstance(row, dict) and row.get("id") == model_id]
    if len(matches) != 1:
        return problems + ["exact request ID missing or ambiguous in public catalog"]
    row = matches[0]
    if not zero_pricing(row.get("pricing")):
        problems.append("catalog pricing is not explicitly zero")
    arch = row.get("architecture") or {}
    if "text" not in arch.get("input_modalities", []) or "text" not in arch.get("output_modalities", []):
        problems.append("text input/output not listed")
    if details.get("id") != model_id:
        problems.append("endpoint metadata does not match exact request ID")
    endpoints = details.get("endpoints")
    if not isinstance(endpoints, list) or not endpoints:
        return problems + ["no listed endpoint"]
    if any(not isinstance(e, dict) or not zero_pricing(e.get("pricing")) for e in endpoints):
        problems.append("at least one endpoint is not explicitly zero-priced")
    # The provider reports these health values in the public endpoint response.
    # Treat missing/zero recent uptime as unverified, not as a usable route.
    if not any(isinstance(e, dict) and e.get("status") == 0
               and isinstance(e.get("uptime_last_5m"), (int, float))
               and e["uptime_last_5m"] > 0 and zero_pricing(e.get("pricing"))
               for e in endpoints):
        problems.append("no zero-priced endpoint reports healthy recent uptime")
    return problems


def main() -> int:
    try:
        with httpx.Client(timeout=15, follow_redirects=False) as client:
            res = client.get(BASE_URL)
            res.raise_for_status()
            catalog = res.json()["data"]
            failures = 0
            for alias, model in FREE_MODELS.items():
                res = client.get(f"{BASE_URL}/{model}/endpoints")
                if res.status_code != 200:
                    print(f"FAIL {alias}: {model} endpoint metadata HTTP {res.status_code}")
                    failures += 1
                    continue
                data = res.json()["data"]
                issues = check_model(model, catalog, data)
                failures += bool(issues)
                print(f"{'FAIL ' + '; '.join(issues) if issues else 'PASS public metadata'} {alias}: {model}")
                if not issues:
                    for endpoint in data["endpoints"]:
                        print(f"  {endpoint.get('name')}: status={endpoint.get('status')}, "
                              f"5m uptime={endpoint.get('uptime_last_5m')}%")
            print("Public metadata only. No inference, key, or billing verification performed.")
            return int(failures != 0)
    except (httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
        print(f"FAIL public metadata unavailable ({type(exc).__name__})")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
