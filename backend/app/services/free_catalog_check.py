"""Unauthenticated, non-inference check for the pinned OpenRouter beta routes.

Run from backend: python -m app.services.free_catalog_check
Public catalog and endpoint metadata are not proof of account access or cost.
No key is read or sent. No model request is made.
"""
import asyncio
import logging
import time
from decimal import Decimal, InvalidOperation

import httpx

from app.services.model_gateway import FREE_MODELS, _PINNED_ROUTES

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
    if not isinstance(arch, dict) or not all(
        isinstance(arch.get(k), list) and "text" in arch[k] for k in ("input_modalities", "output_modalities")
    ):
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
    if not any(isinstance(e, dict) and type(e.get("status")) is int and e["status"] == 0
               and type(e.get("uptime_last_5m")) in (int, float, Decimal)
               and 0 < e["uptime_last_5m"] <= 100 and zero_pricing(e.get("pricing"))
               for e in endpoints):
        problems.append("no zero-priced endpoint reports healthy recent uptime")
    return problems


# Per worker, only an explicit public opt-in starts the monitor. An ambiguous
# inference receipt pauses this worker until the operator restarts it.
_verified_until = 0.0
_suspended = False


def pair_verified() -> bool:
    return not _suspended and time.monotonic() < _verified_until


def suspend_generation() -> None:
    global _suspended
    _suspended = True


async def refresh_pair() -> bool:
    global _verified_until
    try:
        async with httpx.AsyncClient(timeout=8, follow_redirects=False, trust_env=False) as client:
            async def read(url):
                response = await client.get(url)
                response.raise_for_status()
                return response.json(parse_float=Decimal)["data"]

            models = tuple(_PINNED_ROUTES.values())
            catalog, *details = await asyncio.gather(
                read(BASE_URL), *(read(f"{BASE_URL}/{model}/endpoints") for model in models)
            )
            valid = all(not check_model(model, catalog, data) for model, data in zip(models, details))
    except (httpx.HTTPError, KeyError, TypeError, ValueError, InvalidOperation):
        valid = False
    _verified_until = time.monotonic() + 300 if valid else 0.0
    return pair_verified()


async def monitor_pair() -> None:
    while not _suspended:
        if not await refresh_pair():
            logging.getLogger(__name__).warning("Free model verification failed. Holding generation.")
        await asyncio.sleep(180)


def main() -> int:
    try:
        with httpx.Client(timeout=15, follow_redirects=False) as client:
            res = client.get(BASE_URL)
            res.raise_for_status()
            catalog = res.json(parse_float=Decimal)["data"]
            failures = 0
            for alias, model in FREE_MODELS.items():
                res = client.get(f"{BASE_URL}/{model}/endpoints")
                if res.status_code != 200:
                    print(f"FAIL {alias}: {model} endpoint metadata HTTP {res.status_code}")
                    failures += 1
                    continue
                data = res.json(parse_float=Decimal)["data"]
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
