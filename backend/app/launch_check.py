"""Deployment check. Atlas can initialize the empty metadata record. Reports configuration and schema, never secret values."""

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
        "production database": settings.DATABASE_URL.startswith(("postgresql+asyncpg://", "mongodb+srv://")),
        "email or explicit preview": settings.PUBLIC_PREVIEW or (settings.EMAIL_BACKEND == "smtp" and bool(settings.SMTP_HOST.strip()))
                 or (settings.EMAIL_BACKEND == "resend" and bool(settings.RESEND_API_KEY.get_secret_value().strip())),
        "Google or explicit preview": settings.PUBLIC_PREVIEW or (
            google_available() and settings.GOOGLE_CLIENT_ID.strip().endswith(".apps.googleusercontent.com")
        ),
        "SMS disabled or configured": settings.SMS_BACKEND == "disabled" or build_sms_sender().enabled,
        "generation hold settings": (
            settings.FREE_ONLY and not settings.PUBLIC_FREE_BATTLES_ENABLED and not settings.INTERNAL_FREE_TRIAL_ENABLED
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
        async with get_engine().connect() as conn:
            if get_settings().DATABASE_URL.startswith("mongodb+srv://"):
                checks["Atlas records and schema loaded"] = (await conn.scalar(text("SELECT count(*) FROM _local"))) == 1
            else:
                head = ScriptDirectory.from_config(Config("alembic.ini")).get_current_head()
                versions = (await conn.execute(text("SELECT version_num FROM alembic_version"))).scalars().all()
                checks["database at migration head"] = versions == [head]
    except Exception as exc:
        print("Database check failed:", type(exc).__name__)
        checks["database at migration head"] = False
    finally:
        await close_db_engine()
    for name, ok in checks.items():
        print("OK" if ok else "MISSING", name)
    print("SMS:", "configured for India" if build_sms_sender().enabled else "disabled")
    print("This check targets the initial deployment with public generation disabled.")
    print("No external provider was tested. Verify delivery, sign-in, inference and billing separately.")
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
