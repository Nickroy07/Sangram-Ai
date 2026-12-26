#!/usr/bin/env bash
# Reuse Task 02's 15 scenarios on a temporary copy of its test fixtures.
set -euo pipefail
cd "$(dirname "$0")/../frontend"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
cp -R .smoke "$tmp/.smoke"
for d in src node_modules public; do ln -s "$PWD/$d" "$tmp/$d"; done
cd "$tmp"
python - <<'PY'
from pathlib import Path
p = Path('.smoke/replay-browser.js')
s = p.read_text()
# The integrated site exposes LocalDemoNotice only in Vite's local-demo mode.
# The isolated replay page labels its own fictional stream in #report instead.
old = "$('.aw-demo')?.textContent.includes('Simulated')"
assert s.count(old) == 1
p.write_text(s.replace(old, "$('#report')?.textContent.includes('Simulated') && $('#report').offsetWidth > 0"))
p = Path('.smoke/replay.test.mjs')
s = p.read_text()
assert s.count("'.aw-demo'") == 1
p.write_text(s.replace("'.aw-demo'", "'#report'"))
PY
if ! REPLAY_OUT="$tmp/results" node .smoke/replay.test.mjs > "$tmp/log"; then
  grep '^REPLAY ' "$tmp/log" | cut -c1-85 || true
  exit 1
fi
python - <<'PY'
import json
from pathlib import Path
rows = json.loads(Path("results/after.json").read_text())["results"]
assert len(rows) == 15 and all(r['status'] == 'PASS' and r['creations'] == 0 and not r['unknown'] for r in rows)
print('QA05 PASS Task02 scenarios=15 POSTs=0 unknown=0')
PY
