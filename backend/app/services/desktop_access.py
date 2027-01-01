"""Desktop-only reservations and entitlements. No provider keys or dispatches."""
from dataclasses import dataclass, field
from datetime import datetime
from threading import Lock
from time import monotonic

from fastapi import HTTPException
from sqlalchemy import select

from app.core.config import get_settings
from app.proposals.entities import Subscription
from app.services.common import aware, utcnow

PLAN_ID = "desktop-founder-v1"


@dataclass(frozen=True)
class Grant:
    owner: str
    state: str
    until: datetime | None
    quota: int | None

    def status(self):
        if self.state in {"cancelled", "canceled"}:
            return "cancelled"
        if self.state not in {"active", "trial", "internal-test"}:
            return "inactive"
        return self.state if self.until and aware(self.until) > utcnow() else "expired"


async def entitlement(db, owner):
    row = await db.scalar(select(Subscription).where(
        Subscription.user_id == owner, Subscription.plan_id == PLAN_ID))
    if not row or aware(row.current_period_start) > utcnow():
        return Grant(owner, "inactive", None, None)
    status = "trial" if row.status == "trialing" else row.status
    return Grant(owner, status, row.current_period_end, get_settings().DESKTOP_PERIOD_QUOTA)


def describe(grant, used=None):
    # No commercial usage ledger exists yet. Do not display an invented zero.
    s = get_settings()
    return dict(name=s.DESKTOP_PLAN_NAME, status=grant.status(), limit=grant.quota, used=used,
                renews=aware(grant.until).isoformat() if grant.until else None,
                price=s.DESKTOP_PRICE_MINOR, currency=s.DESKTOP_CURRENCY,
                interval=s.DESKTOP_RENEWAL, checkout=False, generation=False)


@dataclass(frozen=True)
class Limits:
    # Prices are integer micro-units per token, rounded up by the operator.
    input_price: int
    output_price: int
    max_input: int
    max_output: int
    retries: int = 0

    def worst(self, count):
        if min(self.input_price, self.output_price, self.max_input, self.max_output) <= 0 or not 0 <= self.retries <= 2:
            raise HTTPException(403, "Unpriced route")
        return count * (1 + self.retries) * (
            self.input_price * self.max_input + self.output_price * self.max_output)


@dataclass
class TestBudget:
    """One-process sandbox reservation. No production dispatch uses this memory ledger."""
    remaining: int
    routes: dict[str, Limits]
    usage: dict = field(default_factory=dict)
    busy: set = field(default_factory=set)
    next_request: dict = field(default_factory=dict)
    lock: Lock = field(default_factory=Lock)

    def reserve(self, grant, owner, pair, body_bytes):
        if grant.owner != owner or grant.status() not in {"trial", "internal-test", "active"} or not grant.quota:
            raise HTTPException(403, "An active entitlement is required")
        if len(pair) != 2 or len(set(pair)) != 2 or any(m not in self.routes for m in pair):
            raise HTTPException(403, "No approved model pair")
        if not 1 <= body_bytes <= min(1600, *(self.routes[m].max_input for m in pair)):
            raise HTTPException(422, "Request too large")
        required = self.routes[pair[0]].worst(5) + self.routes[pair[1]].worst(4)
        with self.lock:
            key = (owner, grant.until)
            if (self.busy or self.next_request.get(owner, 0) > monotonic()
                    or self.usage.get(key, 0) >= grant.quota or self.remaining < required):
                raise HTTPException(429, "No capacity for a complete debate")
            self.remaining -= required
            self.usage[key] = self.usage.get(key, 0) + 1
            self.next_request[owner] = monotonic() + 65
            self.busy.add(owner)
            return required

    def finish(self, owner):
        with self.lock:
            self.busy.discard(owner)
