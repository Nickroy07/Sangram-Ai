"""Render entry point for the public examples. This process never mounts accounts."""

import json
import os
import secrets
from urllib.parse import urlsplit


def create_preview():
    origin = os.environ["RENDER_EXTERNAL_URL"].rstrip("/")
    parsed = urlsplit(origin)
    if (parsed.scheme != "https" or not parsed.hostname or parsed.netloc != parsed.hostname
            or not parsed.hostname.endswith(".onrender.com") or parsed.path or parsed.query or parsed.fragment):
        raise RuntimeError("Expected a Render HTTPS origin.")
    if any(os.getenv(k) for k in ("DATABASE_URL", "OPENROUTER_API_KEY", "RESEND_API_KEY", "GOOGLE_CLIENT_ID")):
        raise RuntimeError("This preview accepts no external storage or provider configuration.")
    os.environ.update(
        ENVIRONMENT="production", DEBUG="false", COOKIE_SECURE="true",
        PUBLIC_PREVIEW="true", EMAIL_BACKEND="paused", SMS_BACKEND="disabled",
        FREE_ONLY="true", PUBLIC_FREE_BATTLES_ENABLED="false", INTERNAL_FREE_TRIAL_ENABLED="false",
        FRONTEND_URL=origin, ALLOWED_ORIGINS=json.dumps([origin]),
        DATABASE_URL="sqlite+aiosqlite:///:memory:", SECRET_KEY=secrets.token_hex(48),
    )
    from app.site import create_site
    from app.core.config import get_settings

    settings = get_settings()
    if not settings.PUBLIC_PREVIEW or settings.DATABASE_URL != "sqlite+aiosqlite:///:memory:":
        raise RuntimeError("Refusing to run outside the stateless preview.")
    site = create_site()
    if any(set(getattr(route, "methods", ()) or ()) - {"GET", "HEAD", "OPTIONS"} for route in site.routes):
        raise RuntimeError("Unexpected writable route.")
    return site
