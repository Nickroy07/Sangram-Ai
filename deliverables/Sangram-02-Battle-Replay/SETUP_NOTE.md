# Sangram AI · Task 02 · Battle replay

**One incremental patch** · 02-battle-replay.patch · [Chrome and Git check run](https://github.com/quantumcoder-3000/Sangram-Ai/actions/runs/51897909118)

The old view read a mutable round inside queued React updates. A single burst could therefore assign every reply to round 4. The fix snapshots the stage and round when a message starts and handles later chunks and completion by message ID. It ignores repeated starts, closed messages and callbacks from obsolete streams.

A selected round stays open through completion. Follow live resumes tracking. Reload this battle uses the existing ID. A route change resets the view. A trailing done event cannot clear a failure.

## Evidence

| Check | Observed |
| --- | --- |
| Before, three Chrome bursts | Failed as expected every time. Counts were 0, 0, 0, 8. |
| After, three Chrome bursts | Passed every time. Counts were 2, 2, 2, 2 with A then B. |
| Native EventSource | Passed with one response from the loopback server. |
| Navigation and recovery | Passed paced chunks, pinning, Follow live, completion while pinned, repeated message, round 2 disconnect, same-ID reload, stale events and History. |
| Completed GET and actions | Passed stored comparison, copy, save, null score and error followed by done. |
| Requests | Zero battle creations across all 18 cases. All data and save actions were simulated. |
| Build and rollback | Vite production build, Git whitespace check, fresh apply check, byte comparison and reverse check passed. |

[Per-round message IDs](REPLAY_RESULTS.txt) · [Before](evidence/before.json) · [After](evidence/after.json)

| Round | Chrome screenshot |
| --- | --- |
| 1 | [Opening](screenshots/round-1.jpg) |
| 2 | [Counterarguments](screenshots/round-2.jpg) |
| 3 | [Rebuttals](screenshots/round-3.jpg) |
| 4 | [Final positions](screenshots/round-4.jpg) |

## Baseline and scope

Tested on a disposable Ubuntu runner with `Nickroy07/Sangram-Ai` at `b181ec463800605ab4a333358f86e2404b9ed0d8`, then the verified Google/OTP handoff and Task 01 patch in that order. The separate private QA edits and demo adapter were unavailable. Run the check below on that copy before integrating. Stop on conflicts and preserve any local edits.

Only `frontend/src/pages/app/ArenaViewPage.jsx` and four focused files under `frontend/.smoke/` change. The browser fixture and runner are in the patch. No change to the backend, API, stream contract, composer, database or credentials. No missing required field was observed in the reviewed event contract.

## Apply once

Extract the ZIP beside the repository. From the repository root in a private working copy with the prerequisites already applied, run the following. If the check fails, do not apply.

```sh
git apply --check ../Sangram-02-Battle-Replay/02-battle-replay.patch
git apply --whitespace=error ../Sangram-02-Battle-Replay/02-battle-replay.patch
```

## QA 05 · Repeat the Chrome checks

Use Node 24, Chrome and matching ChromeDriver on PATH, plus the project's locked frontend dependencies. The isolated verification used `npm ci --ignore-scripts --no-fund --no-audit` in frontend. Use existing dependencies on the private copy. ChromeDriver uses port 9515 by default. Set CHROMEDRIVER_PORT to change it.

After applying the full patch, from the repository root run

```sh
cd frontend
node .smoke/replay.test.mjs
npm run build
cd ..
```

The runner builds a temporary test bundle in memory, launches a loopback server and closes the browser session after testing. Results and screenshots go to frontend/replay-evidence unless REPLAY_OUT is set. The fixture is .smoke/replay-fixture.js. No real account, API key or backend is needed.

### Reproduce both sides in a second fresh baseline copy

Use these steps instead of the full apply above. The first test should print REPRODUCED and exit 1. Continue only if the three failures are the expected 0, 0, 0, 8 pattern.

```sh
git apply --check ../Sangram-02-Battle-Replay/02-battle-replay.patch
git apply --include="frontend/.smoke/*" ../Sangram-02-Battle-Replay/02-battle-replay.patch
cd frontend
node .smoke/replay.test.mjs --before
cd ..
git apply --include="frontend/src/pages/app/ArenaViewPage.jsx" ../Sangram-02-Battle-Replay/02-battle-replay.patch
cd frontend
node .smoke/replay.test.mjs
cd ..
```

## Rollback

After the full patch is present, check first. If intervening changes conflict, review them before reversing.

```sh
git apply -R --check ../Sangram-02-Battle-Replay/02-battle-replay.patch
git apply -R ../Sangram-02-Battle-Replay/02-battle-replay.patch
git status --short
```

Generated screenshots, test logs and build output are separate from the patch.
