"""Local FastAPI using disk SQLite and a private development mailbox, no external services."""

import os
from pathlib import Path
import subprocess
import sys


def main():
    os.chdir(Path(__file__).resolve().parent)
    data = Path.home() / ".sangram"
    data.mkdir(mode=0o700, parents=True, exist_ok=True)
    # Keep the local launcher isolated even if the shell has production settings.
    os.environ.update(
        ENVIRONMENT="development", DEBUG="false", COOKIE_SECURE="false", COOKIE_SAMESITE="lax",
        DATABASE_URL=f"sqlite+aiosqlite:///{(data / 'accounts.sqlite3').as_posix()}",
        EMAIL_BACKEND="file", LOCAL_MAIL_DIR=str(data / "mail"),
        FRONTEND_URL="http://localhost:5173", ALLOWED_ORIGINS='["http://localhost:5173","http://127.0.0.1:5173"]',
        SMS_BACKEND="disabled", GOOGLE_CLIENT_ID="", FREE_ONLY="true", OPENROUTER_API_KEY="",
    )
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True)
    print(f"Verification and reset messages: {data / 'mail'}", flush=True)
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, access_log=False)


if __name__ == "__main__":
    main()
