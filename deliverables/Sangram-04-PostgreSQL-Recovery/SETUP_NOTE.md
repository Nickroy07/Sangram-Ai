# Task 04 · PostgreSQL recovery and quota safety

**For Nikhil and Task 05** · Apply only `04-postgres-recovery.patch` at the repository root. The two notes are evidence and instructions. No database, credentials, workflow or Task 03 code is in the patch.

## Apply

Use a clean, private worktree at the public `Nickroy07/Sangram-Ai` QA snapshot `beta-qa-local` (649d22e7c6fc0e893208f14dbccde0ef2e2d6556). This is the Google/OTP QA revision used for Task 03. Preserve any newer local edits separately. Stop on a failed preflight. The same patch also passed on this revision with the Task 03 generation hold applied first.

```bash
PATCH=/absolute/path/to/04-postgres-recovery.patch
git rev-parse HEAD
git apply --check "$PATCH"
git apply --whitespace=error "$PATCH"
cd backend
python -m ruff check app/services/battle_service.py app/services/free_budget.py app/main.py qa04
```

## Run offline

Use a fresh disposable Linux runner with Git, Docker, OpenSSL, Python 3.12, GNU timeout and the existing backend requirements. No .env, DATABASE_URL, live credentials, shared data or provider access. The isolated runners used `python -m pip install -q --disable-pip-version-check -r requirements.txt` in their throwaway environments. Obtain approval before installing anything on another machine.

Run the normal backend suite separately from PostgreSQL, from `backend/`.

```bash
python - <<'PY'
import socket, pytest
def offline(*a, **kw):
    raise AssertionError("offline regression only")
socket.socket.connect = socket.socket.connect_ex = offline
raise SystemExit(pytest.main(["-q","--tb=short"]))
PY
```

**Task 05 entry point** · `python qa04/run.py` from `backend/`. Run this Bash block in its own disposable shell for **each** repeat. The exit trap stops only the new container. Never reuse a URL or a database.

```bash
set -euo pipefail
db=sangram_test04_$(openssl rand -hex 8)
POSTGRES_PASSWORD=$(openssl rand -hex 20)
export POSTGRES_PASSWORD
ctr=$(docker run --rm -d -p 127.0.0.1::5432 -e POSTGRES_USER=sangram_test04 -e POSTGRES_DB="$db" -e POSTGRES_PASSWORD postgres:16 -c cluster_name="$db")
trap 'docker stop "$ctr" >/dev/null' EXIT
port=$(docker port "$ctr" 5432/tcp | cut -d: -f2)
for i in {1..40}; do
  if docker exec "$ctr" pg_isready -h 127.0.0.1 -U sangram_test04 -d "$db" >/dev/null; then break; fi
  sleep 1
done
export SANGRAM_PG_TEST_URL="postgresql+asyncpg://sangram_test04:$POSTGRES_PASSWORD@127.0.0.1:$port/$db"
timeout 120 python qa04/run.py
```

The harness requires a marked PostgreSQL 16 cluster, matching random database and cluster names, an explicit loopback test URL, no other sessions and an empty public schema. It verifies these before Alembic, runs the equivalents of `python -m alembic upgrade head` and `python -m alembic check` using the Alembic API, then runs only `qa04/cases.py`. It replaces gateway completion with fictional responses, limits socket connections to the disposable port and sets test mode, free-only and Task 03's internal opt-in for that process. Never copy these settings to a serving environment. Test setup clears fixtures inside the isolated database between cases.

## Recovery policy and startup coordination

- `app/main.py` starts one PostgreSQL-only recovery task per FastAPI lifespan and cancels it before engine disposal. Task 05 should retain this single hook when reconciling startup changes. No shared workflow edits, schema changes or migration branches. Existing Alembic head is `a7c3e91b2d04`.
- PostgreSQL time anchors the pending reservation, exclusive pending-to-running claim and each committed round. The last progress timestamp grants 180 seconds. A round and synthesis each have a 90-second timeout. An expired worker loses authority to dispatch, checkpoint or finish. The sweep locks expired pending/running rows with SKIP LOCKED and marks them failed. It never resends uncertain work. A fresh pending row remains eligible for its original worker.
- The sweep runs on startup, then sleeps 30 seconds after each attempt. At normal database latency expect about 180–210 seconds from last progress. Allow up to 230 seconds with a preceding and a following 10-second sweep budget, assuming responsive scheduling, successful sweeps and unlocked rows. Locks, a DB outage or no running workers defer closure until a successful unlocked scan. A long process suspension can end a real run. There is no claim that an external request already in flight can be recalled.
- An admitted attempt commits a receipt before provider I/O. The worker checks status again after commit. Cancellation and terminal writes serialize on the battle row. Late replies cannot replace a terminal answer. Receipts are independent of history, including failed attempts. A provider request already authorized at the cancellation boundary may still finish. No live billing or external exactly-once guarantee was tested.

## Roll back

Pause new admissions and drain or stop workers. From the repository root, with the same PATCH variable and no intervening edits to these files, run the following.

```bash
git apply -R --check "$PATCH"
git apply -R "$PATCH"
git status --short
```

Restart the prior application only after review. No downgrade is required. Previously closed rows stay failed and committed usage remains consumed. Do not retry ambiguous calls automatically. Keep the beta on hold pending the separate release gates in FREE_BETA.md.
