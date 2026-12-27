"""Ephemeral FastAPI fixture. Run only through qa05/browser.sh from a clean checkout."""
import asyncio
import json
import os
from pathlib import Path
import re
import secrets
import sys
import time
from datetime import datetime, timezone

import httpx
import uvicorn

root = Path(__file__).resolve().parents[1]
work = Path(sys.argv[1]).resolve(strict=True)
if (root / "backend/.env").exists() or any(work.iterdir()) or os.getenv("DATABASE_URL"):
    raise SystemExit("Refusing existing settings or a reused fixture directory.")
sys.path.insert(0, str(root / "backend"))
origin = "http://127.0.0.1:4176" if sys.argv[2] == "isolation" else "http://127.0.0.1:4175"
os.environ.update(ENVIRONMENT="test", FREE_ONLY="true", INTERNAL_FREE_TRIAL_ENABLED="true",
                  SECRET_KEY=secrets.token_hex(32), OPENROUTER_API_KEY="fixture-only",
                  FRONTEND_URL=origin, ALLOWED_ORIGINS=json.dumps([origin]),
                  DATABASE_URL="sqlite+aiosqlite:///" + (work / "qa.sqlite").as_posix(),
                  EMAIL_BACKEND="console", GOOGLE_CLIENT_ID="", DEBUG="false")


def guard(event, args):
    if event == "socket.connect":
        (work / "blocked").touch()
        raise RuntimeError("Backend egress is disabled")


from app.api.deps import get_email_sender, get_sms_sender  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import get_engine, get_session_factory  # noqa: E402
from app.proposals.entities import User, Profile  # noqa: E402
from app.services.auth_service import google_id_token  # noqa: E402
from app.main import create_app  # noqa: E402
from app.services.model_gateway import FREE_MODELS  # noqa: E402
import app.db.auth_models  # noqa: E402,F401


class CapturedSMS:
    enabled = True

    async def send_otp(self, to_e164, code, expires_minutes):
        assert to_e164 == "+919000000001"
        (work / "sms").write_text(code)


def fake_claims(token, request, audience=None):
    assert token == "test-fixture-only" and audience == "qa05.apps.example.org"
    return {"iss": "https://accounts.google.com", "aud": audience,
            "sub": "fictional-google-fixture", "exp": int(time.time()) + 300,
            "email": "google-fixture@example.org", "email_verified": True, "name": "QA Example"}


class Mailbox:
    async def send(self, recipient, subject, body):
        code = re.search(r"\b\d{6}\b", body)
        if not code or not recipient.endswith("@example.org"):
            raise RuntimeError("Expected captured test verification")
        (work / "mail").write_text(code.group())


async def intercept(self, request):
    body = json.loads(request.content)
    route = body.get("model")
    if (str(request.url) != "https://openrouter.ai/api/v1/chat/completions"
            or route not in FREE_MODELS.values() or not route.endswith(":free")
            or body["provider"]["allow_fallbacks"] is not False
            or body["provider"]["max_price"] != {"prompt": 0, "completion": 0, "request": 0}):
        (work / "blocked").touch()
        raise RuntimeError("Unexpected mock route")
    with (work / "calls").open("a") as f:
        f.write(route + "\n")
    n = len((work / "calls").read_text().splitlines())
    turn = (n - 1) % 9
    await asyncio.sleep(0.55)
    answer = ("Mock verdict: start with a small garden and review water use."
              if turn == 8 else f"Mock round {1 + turn // 2}, response {1 + turn % 2}. Test one garden plot first.")
    return httpx.Response(200, json={"choices": [{"message": {"content": answer}}], "usage": {"cost": 0}})


async def main():
    # Windows creates a local socket pair while initializing asyncio.
    # Deny connections once the loop exists, before starting any fixtures.
    sys.addaudithook(guard)
    httpx.AsyncHTTPTransport.handle_async_request = intercept
    auth_case = sys.argv[2] == "auth"
    if auth_case:
        from app.core.config import get_settings
        get_settings().GOOGLE_CLIENT_ID = "qa05.apps.example.org"
        google_id_token.verify_oauth2_token = fake_claims
    app = create_app()
    app.dependency_overrides[get_email_sender] = Mailbox
    async with get_engine().begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    if auth_case:
        app.dependency_overrides[get_sms_sender] = CapturedSMS
        async with get_session_factory().begin() as db:
            db.add(User(id="test-only", email="phone-fixture@example.org", password_hash="unused",
                        is_verified=True, phone_e164="+919000000001", phone_verified_at=datetime.now(timezone.utc),
                        profile=Profile(name="QA Example", onboarding_completed=True)))
    await uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=8105,
                                       access_log=False, log_level="warning")).serve()


if __name__ == "__main__":
    asyncio.run(main())
