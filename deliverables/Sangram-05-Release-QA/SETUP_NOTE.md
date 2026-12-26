# Task 05 · reproduce the release checks

Use disposable Linux worktrees with Git, Bash, Python 3.12, Node 22, npm, installed Chrome and matching ChromeDriver, Docker, OpenSSL, curl, fontconfig and a Hindi-capable font. Follow FREE_BETA.md. Use only a clean, authorized runner without provider credentials, inherited database URLs, .env files, shared volumes or serving traffic. Keep output outside the checkout. Dependency setup needs package access. Browser journeys and backend tests use local fixtures.

## 1 · Pin inputs

Use a private, clean clone of Nickroy07/Sangram-Ai with the public beta-qa-local snapshot fetched. Set BACKUPS to a local checkout of quantumcoder-3000/Sangram-Ai at `6336abd1a6585f0c843025ebee1eefb372010c8d` containing the earlier delivery folders. Set HANDOFF to this extracted Task 05 folder. Use absolute paths. Start at the root of the source clone.

```bash
set -euo pipefail
base=649d22e7c6fc0e893208f14dbccde0ef2e2d6556
test -f "$HANDOFF/05-release-qa.patch"
test "$(git -C "$BACKUPS" rev-parse HEAD)" = 6336abd1a6585f0c843025ebee1eefb372010c8d
work=$(mktemp -d)
git worktree add --detach "$work/original" "$base"
git worktree add --detach "$work/candidate" "$base"
patch="$HANDOFF/05-release-qa.patch"
git -C "$work/original" apply --check "$patch"
sha256sum "$patch" "$BACKUPS"/deliverables/Sangram-0[1234]*/*.patch
node -v
npm -v
python -V
google-chrome --version
```

## 2 · Baseline first

Use fresh Python environments for the two worktrees. GitHub Actions used clean runners and installed only the declared backend requirements. These are version ranges. The frontend uses package-lock.json and npm ci. Obtain owner approval before installing software elsewhere.

```bash
(
  cd "$work/original"
  python -m venv "$work/original-py"
  source "$work/original-py/bin/activate"
  python -m pip install -r backend/requirements.txt
  (cd frontend && npm ci --no-audit --no-fund && npm test && npm run build)
  cd backend
  python - <<'PY'
import pytest, socket
def offline(*args, **kwargs):
    raise AssertionError("offline baseline")
socket.socket.connect = socket.socket.connect_ex = offline
raise SystemExit(pytest.main(["-q", "--tb=short"]))
PY
  (
    POSTGRES_PASSWORD=$(openssl rand -hex 20)
    export POSTGRES_PASSWORD
    ctr=$(docker run --rm -d -p 127.0.0.1::5432 -e POSTGRES_DB=qa05_test -e POSTGRES_PASSWORD postgres:16)
    trap 'docker stop "$ctr" >/dev/null' EXIT
    port=$(docker port "$ctr" 5432/tcp | cut -d: -f2)
    for i in {1..40}; do
      if docker exec "$ctr" pg_isready -h 127.0.0.1 -U postgres -d qa05_test >/dev/null; then break; fi
      sleep 1
    done
    export DATABASE_URL="postgresql+asyncpg://postgres:$POSTGRES_PASSWORD@127.0.0.1:$port/qa05_test"
    python -m alembic upgrade head
    python -m alembic check
    python -m alembic current
  )
)
```

## 3 · Assemble the candidate

Keep the snapshot's integrated Arena, local demo and Google/mobile work. The older Task 01 patch targets the stand-alone auth handoff and cannot be overlaid cleanly. Only 02, 03 and 04 are additional product patches. Do not apply any fix to the product to make this suite pass.

```bash
cd "$work/candidate"
for i in 2 3 4; do
  git apply --check "$BACKUPS"/deliverables/Sangram-0$i*/*.patch
  git apply "$BACKUPS"/deliverables/Sangram-0$i*/*.patch
done
git add --force frontend/.smoke
git add -A
test "$(git write-tree)" = 07b4a55f2449108e234814f025bf43a5e96ed68d
git apply --check "$patch"
git apply --whitespace=error "$patch"
git diff --exit-code -- frontend backend .github
python -m venv "$work/candidate-py"
source "$work/candidate-py/bin/activate"
python -m pip install -r backend/requirements.txt
(cd frontend && npm ci --no-audit --no-fund && npm test)
```

## 4 · Run each check and record its exit status

The wrapper preserves each exit code so the backend and database checks still run if the browser exits with an error. A nonzero exit is a failed run. Run from the candidate root, with ports 4175, 4176, 8105 and 9515 unused. Stop on a busy port. Keep production and test machines separate.

```bash
run_qa05_check() {
  local label=$1 rc=0
  shift
  "$@" || rc=$?
  printf '%s exit=%s\n' "$label" "$rc" | tee -a "$work/results.txt"
}
export QA05_OUT="$work/screens"
run_qa05_check browser bash qa05/hindi.sh
(
  cd backend
  run_qa05_check lint python -m ruff check ../qa05
  run_qa05_check controls python ../qa05/controls.py
  run_qa05_check auth python ../qa05/offline.py tests/test_auth_google.py tests/test_auth_mobile.py
  run_qa05_check hold python ../qa05/offline.py -s tests/test_generation_hold.py
  run_qa05_check backend python ../qa05/offline.py
)
run_qa05_check replay bash qa05/replay.sh
run_qa05_check postgres bash qa05/postgres.sh
cat "$work/results.txt"
if grep -qv ' exit=0$' "$work/results.txt"; then
  echo "At least one check failed. Keep HOLD and inspect the first failed assertion."
fi
```

- The Hindi wrapper can unpack the distribution's Noto Devanagari files into temporary scratch when the runner lacks Hindi coverage. With installed Hindi fonts, `bash qa05/browser.sh` runs directly. Keep the default production hold enabled outside the isolated fixture.
- The journeys permit only the test frontend and loopback API. A fresh profile and test database are used per fixture. The Vite dev demo is first. Two Vite production builds follow, including a deliberately named local-demo mode to test the DEV guard. The API UI run uses loopback HTTP, SQLite, captured verification, dummy settings and intercepted HTTP responses. The guarded PostgreSQL tests use a separate, random, newly provisioned PG16 container.
- The 02 compatibility runner copies only test fixtures to scratch, checks the synthetic label on the fixture's own visible report, and leaves source and the earlier handoff unchanged. It exercises burst, native stream, paced, pinned, duplicate, disconnect, navigation, failure, stored and four round views. The Task 05 browser separately checks the product's actual demo notice.
- The proposal `qa05/readiness-job.yml` belongs under the existing jobs map in .github/workflows/readiness.yml for owner review. It was parsed with the snapshot workflow. It was never activated on a shared branch. The actual runs used an isolated personal QA workflow.

## 5 · Roll back and retain evidence

```bash
git apply -R --check "$patch"
git apply -R "$patch"
git diff --exit-code
git diff --cached --stat
```

The staged candidate remains intact. Vite builds and dependency directories are disposable and ignored by Git. The prior tasks are deliberately staged only in the disposable worktree. No Task 05 migration, infrastructure rollback or shared configuration change is needed. Keep the reviewed screenshots and sanitized counts. Dispose of the test environments and unredacted scratch per local policy. Do not reuse credentials, fixture stores, profiles, tokens or databases. Staging rollback is a separate owner exercise.
