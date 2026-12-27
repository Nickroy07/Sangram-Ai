"""In-process release checks on dummy production settings. No serving traffic."""
import asyncio
import json
import os
from pathlib import Path
import secrets
import sys

import httpx

if Path(".env").exists() or os.getenv("DATABASE_URL"):
    raise SystemExit("Run only on an empty fixture environment")
sys.path.insert(0, str(Path.cwd()))
origin = "https://front.example.org"
os.environ.update(ENVIRONMENT="production", FREE_ONLY="true", INTERNAL_FREE_TRIAL_ENABLED="true",
                  OPENROUTER_API_KEY="dummy", DATABASE_URL="postgresql+asyncpg://db.example.org/checks",
                  SECRET_KEY=secrets.token_hex(32), COOKIE_SECURE="true", EMAIL_BACKEND="smtp",
                  SMTP_HOST="smtp.example.org", FRONTEND_URL=origin, ALLOWED_ORIGINS=json.dumps([origin]))


def guard(event, args):
    if event == "socket.connect":
        raise RuntimeError("No network in control checks")



from app.api.v1 import health  # noqa: E402
from app.core.config import Settings  # noqa: E402
from app.db.session import close_db_engine  # noqa: E402
from app.main import create_app  # noqa: E402
from app.api.v1.auth import _set_auth_cookies  # noqa: E402
from app.schemas.auth import TokenResponse  # noqa: E402
from fastapi import Response  # noqa: E402
from pydantic import ValidationError  # noqa: E402


async def main():
    # Windows initializes an internal socket pair before this coroutine runs.
    sys.addaudithook(guard)
    for bad in (dict(FREE_ONLY=False), dict(COOKIE_SECURE=False),
                dict(EMAIL_BACKEND="console"), dict(DATABASE_URL="sqlite+aiosqlite://"), dict(ALLOWED_ORIGINS=["*"])):
        try:
            Settings(**bad)
        except ValidationError:
            continue
        raise AssertionError("production configuration was accepted")
    response = Response()
    _set_auth_cookies(response, TokenResponse(access_token="dummy", refresh_token="dummy",
                                             expires_in=300, token_type="bearer"))
    cookies = response.headers.getlist("set-cookie")
    assert len(cookies) == 2
    assert all(all(x in c.lower() for x in ("secure", "httponly", "samesite=lax")) for c in cookies)
    print("QA05 PASS prod negative controls=5 secure_httponly_lax=2")
    app = create_app()
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="https://api.example.org") as client:
        for site, expected in ((origin, 200), ("https://other.example.org", 400)):
            preflight = await client.options("/api/models", headers={
                "origin": site, "access-control-request-method": "GET"})
            assert preflight.status_code == expected
            allowed = preflight.headers.get("access-control-allow-origin")
            assert allowed == (origin if expected == 200 else None)
        async def up():
            return True, 0, None

        health.check_database_health = up
        assert (await client.get("/health/live")).status_code == 200
        assert (await client.get("/health/ready")).status_code == 200

        async def down():
            return False, 0, "fixture"

        health.check_database_health = down
        assert (await client.get("/health/ready")).status_code == 503
        assert (await client.get("/health/live")).status_code == 200
        health.check_database_health = up
        assert (await client.get("/health/ready")).status_code == 200
        assert (await client.get("/health/live")).status_code == 200
        print("QA05 PASS CORS=200/400 probes=200/200 simulated_down=200/503 recovered=200/200")
    await close_db_engine()


asyncio.run(main())
