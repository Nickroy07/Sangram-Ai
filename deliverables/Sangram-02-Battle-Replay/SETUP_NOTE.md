# Task 02 · Battle replay

**Review build. Browser evidence and the private QA baseline check are pending.** The patch targets Nickroy07/Sangram-Ai at b181ec463800605ab4a333358f86e2404b9ed0d8 with the prior Google/OTP and Task 01 changes. Neither earlier handoff changes ArenaViewPage.jsx. The private QA snapshot and its demo adapter were unavailable. Preserve local edits and the existing simulation banner when integrating.

## Changes

The stream sends the round and stage key on battle.stage. The following message start supplies the speaker, model ID and stage label. The page now captures both stage values before enqueueing each React update. Chunks and completion metadata still match by message ID. Selecting a round pins it through completion. Follow live clears the selection. Closing a stream invalidates later callbacks, including done after an error. Changing IDs remounts the view. Reload this battle repeats the existing GET without invoking creation.

The single patch changes the result page and adds four test files in frontend/.smoke. No API, gateway, composer, database or provider configuration changes. No missing required field identified in the source contract. No live provider calls.

## Apply and reproduce in a private copy

Use PowerShell 7 at the repository root. Extract the ZIP beside the checkout. Use a clean copy of the QA baseline. Stop on conflicts. The source folder on GitHub is for review only. Apply the patch once.

```powershell
$patch = "../Sangram-02-Battle-Replay/02-battle-replay.patch"
git apply --check $patch
if ($LASTEXITCODE -ne 0) { throw "Review local differences first" }
git apply --include="frontend/.smoke/*" $patch
node frontend/.smoke/replay.test.mjs
```

Expect three failing bursts before applying the page change. To capture the original browser behavior, run the browser commands below now with burst mode, then stop the server with Ctrl+C. Apply the remaining hunk and rerun both checks.

```powershell
git apply --include="frontend/src/pages/app/ArenaViewPage.jsx" $patch
node frontend/.smoke/replay.test.mjs
```

## Browser handoff for QA 05

Use existing Windows x64 dependencies only. From the repository root, run the following after each page change. This builds a temporary bundle without a production backend. The fixture replaces fetch, EventSource and clipboard before the app loads. A content security policy blocks real connections. Use a fresh browser profile.

```powershell
$qa = (New-Item -ItemType Directory -Path (Join-Path $env:TEMP ("replay-" + [guid]::NewGuid()))).FullName
Push-Location frontend
& .\node_modules\@esbuild\win32-x64\esbuild.exe src/main.jsx --bundle --minify "--outfile=$qa/app.js" --define:import.meta.env='{"VITE_LOCAL_DEMO":"true","VITE_GOOGLE_CLIENT_ID":"mock-id"}'
if ($LASTEXITCODE -ne 0) { throw "Bundle failed" }
Copy-Item .smoke/replay*.js,.smoke/replay.html,public/sangram-logo.png -Destination $qa
Pop-Location
python -m http.server 4194 --bind 127.0.0.1 --directory $qa
```

Open each URL directly. The fixture replaces the address with the battle route. Reopen the original fixture URL to repeat. Read the bottom status line and browser console. The burst delivers all event frames together through a mock EventSource. Native network framing is outside this fixture.

| URL suffix after http://127.0.0.1:4194/replay.html | Expected browser result |
| --- | --- |
| ?burst | Open three times. Eight unique responses, A then B each round, identical after a fresh GET |
| ?paced | Two chunks per reply. Pin round 1 in round 3, then follow round 4 |
| ?disconnect | Drop in round 2, reload the same ID once and ignore late callbacks |
| ?navigation | Switch to lake, reject stale events, return through History |
| ?failure | Failure remains visible after trailing done |
| ?stored | No fabricated score. Mock copy and save match the final answer |
| ?round=1 through ?round=4 | Open each separately at desktop width. Capture four labeled screenshots with the round heading, both replies and simulation notice visible |

## Test record

See REPLAY_RESULTS.txt for the observed message IDs. The JavaScript handler harness runs the page effect and stream adapter with deferred state updates. It does not render React. The source reader was supplied in memory for this run. The packaged Node entry point reads those same files from disk.

| Check | Status |
| --- | --- |
| Original deferred bursts | Reproduced 3/3 with 0, 0, 0, 8 |
| Patched deferred bursts | Passed 3/3 with 2, 2, 2, 2 |
| Two chunks, stored message fields, disconnect, stale callbacks, failure then done | Passed in handler harness |
| Battle creation calls | 0 in harness. Browser count pending |
| Patch context, hunk lengths, forward transformation and exact reverse | Passed in memory against pinned page |
| Native git apply --check on private QA copy | Pending. Windows execution unavailable |
| Browser rendering, History, Follow live, copy, save and four screenshots | Pending. Browser test script syntax checked only |

## Rollback

After both steps have been applied, stop the test server and run from the repository root.

```powershell
$patch = "../Sangram-02-Battle-Replay/02-battle-replay.patch"
git apply -R --check $patch
if ($LASTEXITCODE -ne 0) { throw "Review intervening edits" }
git apply -R $patch
git status --short
```
