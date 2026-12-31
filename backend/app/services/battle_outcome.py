"""Consistent public text for battle detail, history and stream replay."""

CANCELLED = "Battle cancelled. The free beta slot remains used."
INTERRUPTED = "The debate was interrupted. It was not retried. The free beta slot remains used."
FAILED = "The debate could not finish. The free beta slot remains used."


def public_answer(status: str, stored: str | None) -> str:
    if status == "completed":
        return stored or ""
    if status == "failed":
        # Older rows can contain provider diagnostics in the answer column.
        # Match complete application messages only, never prefixes or fragments.
        if stored in (CANCELLED, INTERRUPTED, FAILED):
            return stored
        return "The debate could not finish. No synthesis is available."
    return ""
