"""Read-only deployment check. Reports configuration and schema, never secret values."""

import asyncio
import sys

from alembic.config import Config
from alembic.script import ScriptDirectory
from pydantic import ValidationError
from sqlalchemy import text

from app.core.config import get_settings
from app.db.session import close_db_engine, get_engine
from app.services.auth_service import google_available
from app.services.sms import build_sms_sender
from app.services.model_gateway import ModelGatewayService, FREE_MODELS


def capabilities():
    settings = get_settings()
    return {
        "production settings": settings.ENVIRONMENT == "production",
        "PostgreSQL": settings.DATABASE_URL.startswith("postgresql+asyncpg://"),
        "SMTP": settings.EMAIL_BACKEND == "smtp" and bool(settings.SMTP_HOST.strip()),
        "Google": google_available() and settings.GOOGLE_CLIENT_ID.strip().endswith(".apps.googleusercontent.com"),
        "SMS": build_sms_sender().enabled,
        "generation hold settings": (
            settings.FREE_ONLY and not settings.INTERNAL_FREE_TRIAL_ENABLED
            and not settings.OPENROUTER_API_KEY.strip()
        ),
    }


async def main():
    try:
        checks = capabilities()
        models = await ModelGatewayService().get_active_models()
        checks["both free routes blocked"] = (
            {m.id: m.apiModel for m in models} == FREE_MODELS and not any(m.is_available for m in models)
        )
    except ValidationError as exc:
        for problem in exc.errors(include_input=False, include_context=False):
            print("Invalid setting", ".".join(map(str, problem["loc"])), problem["msg"])
        return 1
    try:
        head = ScriptDirectory.from_config(Config("alembic.ini")).get_current_head()
        async with get_engine().connect() as conn:
            versions = (await conn.execute(text("SELECT version_num FROM alembic_version"))).scalars().all()
            checks["database at migration head"] = versions == [head]
    except Exception as exc:
        print("Database check failed:", type(exc).__name__)
        checks["database at migration head"] = False
    finally:
        await close_db_engine()
    for name, ok in checks.items():
        print("OK" if ok else "MISSING", name)
    print("HOLD: This release does not enable live AI generation.")
    print("No external provider was tested. Verify delivery, sign-in, inference and billing separately.")
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
