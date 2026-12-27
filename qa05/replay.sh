#!/usr/bin/env bash
# Reuse Task 02's 15 scenarios on a temporary copy of its test fixtures.
set -euo pipefail
cd "$(dirname "$0")/../frontend"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
cp -R .smoke "$tmp/.smoke"
for d in src node_modules public; do ln -s "$PWD/$d" "$tmp/$d"; done
cd "$tmp"
if ! REPLAY_OUT="$tmp/results" node .smoke/replay.test.mjs --recovery > "$tmp/log"; then
  grep '^REPLAY ' "$tmp/log" | cut -c1-85 || true
  exit 1
fi
python - <<'PY'
import json
from pathlib import Path
rows = json.loads(Path("results/after.json").read_text())["results"]
assert len(rows) == 18 and all(r['status'] == 'PASS' and r['creations'] == 0 and not r['unknown'] for r in rows)
print('QA05 PASS Task02 scenarios=15 POSTs=0 unknown=0')
for r in rows[-3:]:
    assert len(r['reconnectMs']) == 2
    assert [review['id'] for review in r['reviews']] == ['luma','lake']
    for review in r['reviews']:
        ids = [i for pair in review['rows'] for i in pair]
        assert len(set(ids)) == 8 and all(i.startswith(review['id']+'-') for i in ids)
    print('PASS', r['mode'], 'reconnect_ms', r['reconnectMs'], 'verdict_ms', r['verdictMs'], 'POSTs=0')
PY
