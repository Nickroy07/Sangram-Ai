"""Entry point from backend/: python qa04/run.py. Requires a fresh, marked PG16 cluster."""
import asyncio
import os
from pathlib import Path
import re
import sys

import asyncpg
from alembic import command
from alembic.config import Config
import pytest

URL = re.compile(
    r"postgresql\+asyncpg://sangram_test04:[A-Za-z0-9_-]{16,128}"
    r"@127\.0\.0\.1:([1-9][0-9]{3,4})/(sangram_test04_[a-f0-9]{16})"
)


def validate(value):
    match = URL.fullmatch(value)
    if not match or not 1024 <= int(match[1]) <= 65535:
        raise SystemExit("Expected an explicit disposable Task 04 test URL on loopback.")
    return int(match[1]), match[2]


async def check_server(url, marker, *, empty):
    conn = await asyncpg.connect(url.replace("+asyncpg", ""), timeout=5)
    try:
        identity = await conn.fetchrow("""
            SELECT current_database(), current_user, current_setting('cluster_name'),
                   current_setting('server_version_num')::integer, current_setting('server_version')
        """)
        if (tuple(identity[:3]) != (marker, "sangram_test04", marker)
                or not 160000 <= identity[3] < 170000
                or await conn.fetchval("SELECT count(*) FROM pg_stat_activity "
                                       "WHERE datname=current_database() AND pid<>pg_backend_pid()")):
            raise SystemExit("Refusing shared, unmarked or non-16 server.")
        if empty and await conn.fetchval(
            "SELECT EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace)"
        ):
            raise SystemExit("Refusing a nonempty database.")
        if empty:
            print("PostgreSQL", identity[4], "fresh isolated cluster verified", flush=True)
        else:
            print("Alembic head", await conn.fetchval("SELECT version_num FROM alembic_version"), flush=True)
    finally:
        await conn.close()


def main():
    if (Path(".env").exists() or os.getenv("DATABASE_URL") or not Path("alembic.ini").is_file()
            or not __debug__):
        raise SystemExit("Use a clean backend checkout without .env, DATABASE_URL or -O.")
    url = os.environ.get("SANGRAM_PG_TEST_URL", "")
    port, marker = validate(url)

    def offline(event, args):
        if event == "socket.connect" and args[1] != ("127.0.0.1", port):
            raise RuntimeError("Only the disposable PostgreSQL connection is allowed")

    sys.addaudithook(offline)
    os.environ.update(DATABASE_URL=url, ENVIRONMENT="test", FREE_ONLY="true",
                      INTERNAL_FREE_TRIAL_ENABLED="true", OPENROUTER_API_KEY="test-only")
    sys.path.insert(0, str(Path.cwd()))
    asyncio.run(check_server(url, marker, empty=True))
    from app.core.config import get_settings

    if get_settings().DATABASE_URL != url:
        raise SystemExit("Unexpected application database.")
    cfg = Config("alembic.ini")
    command.upgrade(cfg, "head")
    command.check(cfg)
    asyncio.run(check_server(url, marker, empty=False))
    print("PASS alembic upgrade head + alembic check", flush=True)
    # Do not let regular pytest collection or a stray DATABASE_URL activate these tests.
    class Isolated:
        def pytest_configure(self, config):
            config.task04_url = url

    return pytest.main(["-q", "-s", "--tb=short", "qa04/cases.py"], plugins=[Isolated()])


if __name__ == "__main__":
    sys.exit(main())
