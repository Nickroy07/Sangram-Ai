"""Contract tests for the existing Stripe-shaped billing stub.

No live transport, key or public billing endpoint. Synthetic signals can only
issue internal-test grants in this object, never write a real subscription.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
from hashlib import sha256
import hmac
import json
import secrets
import time

from fastapi import APIRouter, Depends, Header, HTTPException, Request

from app.core.config import get_settings
from app.services.desktop_access import Grant


@dataclass(frozen=True)
class Offer:
    price_id: str
    minor: int
    currency: str
    interval: str
    quota: int


class SandboxBilling:
    def __init__(self, offer, signing_secret, adapter):
        if (get_settings().ENVIRONMENT != "test" or not signing_secret or len(signing_secret) < 32
                or not offer.price_id.startswith("price_") or offer.minor < 1 or offer.quota < 1
                or len(offer.currency) != 3 or offer.interval not in {"month", "year"}):
            raise HTTPException(403, "Sandbox billing is disabled")
        self.offer = offer
        self.secret = signing_secret
        self.adapter = adapter
        self.sessions = {}
        self.keys = {}
        self.events = set()
        self.grants = {}
        self.subscriptions = {}

    def checkout(self, owner, request_id):
        key = (owner, request_id)
        if not owner or not request_id:
            raise HTTPException(400, "Account and idempotency key required")
        if key in self.keys:
            return self.keys[key]
        session = self.adapter.create_session({
            "mode": "subscription", "client_reference_id": owner,
            "line_items": [{"price": self.offer.price_id, "quantity": 1}],
        }, idempotency_key=sha256(json.dumps(key).encode()).hexdigest())
        sid = session.get("id", "")
        if session.get("livemode") is not False or not sid.startswith("cs_test_") or sid in self.sessions:
            raise HTTPException(403, "Unexpected checkout session")
        self.keys[key] = sid
        self.sessions[sid] = owner
        return sid

    def receive(self, raw, signature):
        try:
            values = [item.split("=", 1) for item in signature.split(",")]
            stamp = int(next(v for k, v in values if k == "t"))
            expected = hmac.new(self.secret, str(stamp).encode()+b"."+raw, sha256).hexdigest()
            if len(raw) > 65536 or abs(time.time()-stamp) > 300 or not any(
                    k == "v1" and secrets.compare_digest(expected, v) for k, v in values):
                raise ValueError
            evt = json.loads(raw)
            if evt["livemode"] is not False or not evt["id"].startswith("evt_"):
                raise ValueError
            if evt["id"] in self.events:
                return False
            item = evt["data"]["object"]
            if evt["type"] == "customer.subscription.deleted":
                sid = item["id"]
                owner = self.subscriptions[sid]
                if self.grants[owner][0] != sid:
                    raise ValueError
                self.grants[owner] = (sid, Grant(owner, "cancelled", None, None))
            elif evt["type"] == "checkout.session.completed":
                owner = self.sessions[item["id"]]
                sub = item["subscription"]
                if (item["client_reference_id"] != owner or item["mode"] != "subscription"
                        or item["payment_status"] != "paid" or item["amount_total"] != self.offer.minor
                        or item["currency"].upper() != self.offer.currency or not sub.startswith("sub_")
                        or sub in self.subscriptions):
                    raise ValueError
                # Read the provider snapshot instead of trusting a client redirect.
                snap = self.adapter.subscription(sub)
                if (snap["status"] != "active" or snap["livemode"] is not False or snap["customer"] != item["customer"]
                        or snap["price_id"] != self.offer.price_id or snap["interval"] != self.offer.interval
                        or snap["current_period_end"] <= time.time()):
                    raise ValueError
                until = datetime.fromtimestamp(snap["current_period_end"], timezone.utc)
                self.subscriptions[sub] = owner
                self.grants[owner] = (sub, Grant(owner, "internal-test", until, self.offer.quota))
                del self.sessions[item["id"]]
            else:
                raise ValueError
            self.events.add(evt["id"])
            return True
        except (ValueError, TypeError, AttributeError, KeyError, StopIteration, OverflowError, OSError) as exc:
            raise HTTPException(400, "Invalid test webhook") from exc


def test_checkout_router(billing: SandboxBilling, principal):
    """Only mount in an isolated ASGI test. Never included in create_app."""
    if get_settings().ENVIRONMENT != "test":
        raise HTTPException(403, "Test environment required")
    router = APIRouter(prefix="/sandbox")

    @router.post("/checkout")
    async def checkout(user=Depends(principal), idempotency_key: str = Header(min_length=8, max_length=128)):
        if get_settings().ENVIRONMENT != "test" or not user.is_verified:
            raise HTTPException(403, "Verified test account required")
        # No body fields, URLs, amount or customer identifiers from the client.
        return {"session": billing.checkout(user.user_id, idempotency_key)}

    @router.post("/webhook")
    async def webhook(request: Request, stripe_signature: str = Header(max_length=1024)):
        if get_settings().ENVIRONMENT != "test":
            raise HTTPException(403, "Test environment required")
        raw = bytearray()
        async for part in request.stream():
            if len(raw) + len(part) > 65536:
                raise HTTPException(413, "Event too large")
            raw.extend(part)
        return {"processed": billing.receive(bytes(raw), stripe_signature)}

    return router
