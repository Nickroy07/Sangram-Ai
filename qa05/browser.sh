#!/usr/bin/env bash
# Run in a disposable checkout. Only dated, sanitized viewport images leave scratch.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
test -z "${DATABASE_URL:-}"
test -z "$(find frontend backend -maxdepth 1 -name '.env*' ! -name '.env.example' -print)"
tmp=$(mktemp -d)
out="${QA05_OUT:-$tmp/evidence}"
mkdir -p "$out"
out=$(realpath "$out")
front='' api=''
finish() {
  if [[ -n "$api" ]]; then kill "$api" 2>/dev/null || true; wait "$api" || true; api=''; fi
  if [[ -n "$front" ]]; then kill "$front" 2>/dev/null || true; wait "$front" || true; front=''; fi
}
trap 'finish; rm -rf -- "$tmp"' EXIT
ready() {
  for i in {1..100}; do
    if curl -fs --noproxy '*' "$1" >/dev/null; then return; fi
    sleep .15
  done
  echo "QA05 BLOCKED service did not become ready"
  return 1
}
run_front() {
  (cd frontend && exec node node_modules/vite/bin/vite.js "$@" --host 127.0.0.1 --strictPort) >"$tmp/vite.log" 2>&1 &
  front=$!
}
result=0
journey() {
  local dir="$tmp/$1-$2"
  mkdir -p "$dir/db"
  if [[ "$1" != demo ]]; then
    python qa05/mock_app.py "$dir/db" "$1" >"$dir/server.log" 2>&1 &
    api=$!
    ready http://127.0.0.1:8105/health/ready || { grep -E '^[a-zA-Z]+Error:' "$dir/server.log" | cut -d: -f1 || true; exit 1; }
    ready http://127.0.0.1:8105/health/live
  fi
  timeout 110 node qa05/browser.mjs "$1" "$2" "$dir" "$out" || result=1
  if [[ -n "$api" ]]; then kill "$api" || true; wait "$api" || true; api=''; fi
}
export VITE_GOOGLE_CLIENT_ID=qa05.apps.example.org
export VITE_API_BASE_URL=http://127.0.0.1:8105
run_front --mode local-demo --port 4175
ready http://127.0.0.1:4175
journey demo 390
finish
(cd frontend && npm run build && npm run build -- --mode local-demo --outDir "$tmp/isolation")
run_front preview --outDir "$tmp/isolation" --port 4176
ready http://127.0.0.1:4176
journey isolation 390
finish
run_front preview --port 4175
ready http://127.0.0.1:4175
journey auth 390
for w in 390 320 768 1024 1440; do journey api "$w"; done
finish
if [[ -z "${QA05_OUT:-}" ]]; then echo 'Set QA05_OUT outside scratch to retain screenshots'; fi
exit "$result"
