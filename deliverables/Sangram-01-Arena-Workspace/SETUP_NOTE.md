# Sangram AI · Task 01 · Arena workspace

**Handoff for local QA** · 53 of 53 automated checks passed with simulated data. The patch changes 12 frontend files. It includes the offline checks and leaves the backend, database, sign-in implementation and battle results untouched.

## Start from the verified sign-in handoff

Use Nickroy07/Sangram-Ai at `b181ec463800605ab4a333358f86e2404b9ed0d8` with the previous Google and Mobile OTP patch already applied. If starting from the bare commit, apply `Sangram-AI-auth.patch` from the earlier delivery first. This ZIP contains only the incremental Arena patch.

Nikhil’s separate local QA edits and demo adapter were unavailable. Check the patch against that copy before integration. Keep the adapter and any local changes if there is a conflict. Use the simulated checks below without entering credentials or starting a live battle.

| File | SHA-256 |
| --- | --- |
| Prior Sangram-AI-auth.patch | `2f647ebccbca58338c8564d33f476b82f862b733b00d740676d4691744e6d104` |
| 01-arena-workspace.patch | `1c47a2843138b6e41f84715d4f6d6e3391ff25224bbd8145a5270d4ae81d1270` |

## Apply

Extract the ZIP beside the repository so that the repository and `Sangram-01-Arena-Workspace` share a parent directory. In PowerShell 7, start at the repository root with a separate working copy of the sign-in baseline. Check the existing changes before applying.

```powershell
git status --short
$patch = "../Sangram-01-Arena-Workspace/01-arena-workspace.patch"
Get-FileHash -Algorithm SHA256 -LiteralPath $patch
git apply --check $patch
if ($LASTEXITCODE -ne 0) { throw "Check the baseline and local edits before continuing." }
git apply --whitespace=error $patch
```

## Run the offline checks

Use the existing Windows x64 frontend dependencies, Node 24, Git and Python 3. The test bundle uses a fictional Google ID and mocked API responses. Serve only the temporary test directory on loopback. The demo flag shows the simulated data label. The test fixtures supply the mock responses.

```powershell
Push-Location frontend
node --test --test-isolation=none .smoke/arena.test.mjs
if ($LASTEXITCODE -ne 0) { throw "Arena unit checks failed." }
$qa = (New-Item -ItemType Directory -Path (Join-Path $env:TEMP ("sangram-arena-" + [guid]::NewGuid()))).FullName
& .\node_modules\@esbuild\win32-x64\esbuild.exe src/main.jsx --bundle --minify "--outfile=$qa/app.js" --define:import.meta.env='{"VITE_LOCAL_DEMO":"true","VITE_GOOGLE_CLIENT_ID":"mock-id"}'
if ($LASTEXITCODE -ne 0) { throw "Test bundle failed." }
Copy-Item .smoke/arena*.html,.smoke/arena-checks.js,.smoke/auth*.html,public/sangram-logo.png -Destination $qa
Pop-Location
python -m http.server 4193 --bind 127.0.0.1 --directory $qa
```

Open [Arena checks](http://127.0.0.1:4193/arena-suite.html) and [sign-in checks](http://127.0.0.1:4193/auth.html) and wait for all rows to report PASS. Use [manual mode](http://127.0.0.1:4193/arena.html?manual) to check Tab order and Escape. Reopen the fixture URL to reset a case. Stop the server with Ctrl+C.

## Verification record

| Check | Result | Evidence |
| --- | --- | --- |
| Policy and boundary tests | PASS · 6/6 | Free model identities, preferences, swaps, Unicode and length limits |
| Arena browser suite | PASS · 33/33 | Routes, redirects, catalog failures, drafts, submission, retry and responsive layout |
| Sign-in browser suite | PASS · 14/14 | Google, mobile OTP, account linking, verification, disabled configuration and provider failures |
| Keyboard and mobile drawer | PASS | Tab through both model and perspective controls. Escape closes the drawer and restores menu focus. |
| Test bundle | PASS | Direct esbuild CLI with existing dependencies. Node 24.14.1 used in-process tests because child process creation was blocked. |
| Apply and rollback | PASS | All 12 changed files matched the working copy. Reversing the patch restored all 188 baseline files byte for byte. |
| Separate QA adapter and production Vite build | PENDING | Check the private QA copy and run the production build in its normal environment. |
| Live providers and quota | NOT RUN | All browser cases used fictional data and local responses. No provider key or live requests required. |

The responsive checks cover 320, 390, 768, 1024 and 1440 px, including a 1024 to 390 px resize without reloading. The signed-out case carries the draft through login, verification and onboarding. A completed account skips onboarding. Valid draft choices take precedence over saved preferences.

The composer counts Unicode code points. It accepts 10–1,000 after trimming the question and up to 4,000 in the untrimmed context, even when collapsed. Checks include Hindi, emoji and newlines. Rapid clicks and Ctrl+Enter or Cmd+Enter produce one request while pending. A quota or network failure retains the draft and reuses the request ID for an unchanged retry.

Only one available OpenRouter entry per approved identity can start a battle. The pair is `ember` / `meta/muse-ember-1.1:free` and `nemotron` / `nvidia/nemotron-3-ultra-550b-a55b:free`. Loading, missing, duplicate, unavailable, wrong-provider and paid entries block submission. The two selectors swap together. Recent history uses the signed-in account.

## Screenshots with fictional data

| Preview | Desktop · 1440 × 900 | Phone · 390 px wide |
| --- | --- | --- |
| [Arena](http://127.0.0.1:4193/arena.html?example) | [arena-desktop.jpg](screenshots/arena-desktop.jpg) | [arena-phone.jpg](screenshots/arena-phone.jpg) |
| [Onboarding](http://127.0.0.1:4193/arena.html?onboarding) | [onboarding-desktop.jpg](screenshots/onboarding-desktop.jpg) | [onboarding-phone.jpg](screenshots/onboarding-phone.jpg) |
| [Quota and retained draft](http://127.0.0.1:4193/arena.html?quota) | [quota-desktop.jpg](screenshots/quota-desktop.jpg) | [quota-phone.jpg](screenshots/quota-phone.jpg) |

Phone captures are 844 px tall for Arena and onboarding and 900 px tall for the full quota message.

## Integration and rollback

**Task 05** should keep `/app` as the Arena entry after onboarding, preserve `/app/arena` and `/app/arena/new` with their query and hash, and use `/app/dashboard` for the dashboard. Keep the verification and onboarding guards when combining route changes. **Task 02** retains the result screen at `/app/arena/:id`.

To undo Task 01 only, stop the local server and run the following at the repository root. If the check fails, review intervening edits before reversing the patch.

```powershell
$patch = "../Sangram-01-Arena-Workspace/01-arena-workspace.patch"
git apply -R --check $patch
if ($LASTEXITCODE -ne 0) { throw "Review intervening changes before rollback." }
git apply -R $patch
git status --short
```

