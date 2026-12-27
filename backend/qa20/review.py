"""Offline trial rehearsal only. This module cannot enable a provider or send a request."""
from dataclasses import dataclass, field

from app.core.errors import AppException
from app.services.model_gateway import FREE_MODELS, require_zero_reported_cost


@dataclass
class TrialReview:
    # Caller supplies independent synthetic records, never an API key.
    held: bool = True
    seen: set[str] = field(default_factory=set)

    def review(self, expected_id, expected_model, sent_at, now, records):
        if self.held:
            return False
        # Default to stopping even when malformed inputs raise.
        self.held = True
        if not isinstance(records, list) or len(records) != 1 or len(self.seen) >= 9:
            return False
        receipt = records[0]
        if not isinstance(receipt, dict) or not expected_id or expected_id in self.seen:
            return False
        stamp = receipt.get("created")
        if (receipt.get("id") != expected_id or expected_model not in FREE_MODELS.values()
                or receipt.get("model") != expected_model or type(stamp) is not int
                or not sent_at <= stamp <= now or now-sent_at > 90):
            return False
        try:
            require_zero_reported_cost(receipt)
        except AppException:
            return False
        self.seen.add(expected_id)
        self.held = len(self.seen) >= 9
        return True
