#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../backend"
db=sangram_test04_$(openssl rand -hex 8)
POSTGRES_PASSWORD=$(openssl rand -hex 20)
export POSTGRES_PASSWORD
if [[ "${GITHUB_ACTIONS:-}" == true ]]; then echo "::add-mask::$POSTGRES_PASSWORD"; fi
ctr=$(docker run --rm -d -p 127.0.0.1::5432 -e POSTGRES_USER=sangram_test04 -e POSTGRES_DB="$db" -e POSTGRES_PASSWORD postgres:16 -c cluster_name="$db")
trap 'docker stop "$ctr" >/dev/null' EXIT
port=$(docker port "$ctr" 5432/tcp | cut -d: -f2)
for i in {1..40}; do
  if docker exec "$ctr" pg_isready -h 127.0.0.1 -U sangram_test04 -d "$db" >/dev/null; then break; fi
  sleep 1
done
export SANGRAM_PG_TEST_URL="postgresql+asyncpg://sangram_test04:$POSTGRES_PASSWORD@127.0.0.1:$port/$db"
timeout 120 python qa04/run.py

if [[ "${1:-}" == --restore-check ]]; then
  # Both targets are created inside the random, disposable PG16 container above.
  pg() { docker exec -i "$ctr" "$@"; }
  pg createdb -U sangram_test04 qa09_seed
  pg pg_dump -U sangram_test04 --schema-only "$db" | pg psql -q -v ON_ERROR_STOP=1 -U sangram_test04 qa09_seed
  python -m qa09.restore pg seed
  pg createdb -U sangram_test04 qa09_recover
  pg pg_dump -U sangram_test04 -Fc qa09_seed | pg pg_restore --exit-on-error -U sangram_test04 -d qa09_recover
  python -m qa09.restore pg recover
fi
