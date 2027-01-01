# Sangram AI Desktop 1.1.0

The current Windows beta uses the existing website Google account and Groq Free limits. See [release notes](desktop/RELEASE_NOTES.md) and [free beta policy](FREE_BETA.md). The paid generation and checkout holds still apply. The prior 1.0.0 demo has been removed from the installed client.

Run the developer build commands below with the current feature branch and substitute 1.1.0 for the version. The opt-in QA snapshot now records only the signed-out Arena with the real public catalog. No automated inference is run. Compare the current installer against the release notes before distribution.

Device approval requires the signed-in browser, the correct origin, a user-entered one-time code and a matching private verifier held by the desktop. Approved devices can read their quota and start, inspect and stop owner-scoped free battles. The HTTPS session ends in 30 minutes or on revocation or server restart. Account history on disk is isolated by a server-derived profile key and protected by the Windows account. The desktop keeps no provider key. Never enable paid routes or browser token forwarding.

## Archive of 1.0.0 testing

**Founder's Edition · Private Windows x64 review only**

The tested installer is unsigned. Keep it private. It opens a usable local workspace without developer tools. The Arena and Chat run deterministic scripts. There is no paid subscription, live AI, offline inference or public release. Sign-in and purchases require separate approvals and backend work.

Build source is commit `16c89db6b4babcf2fd69f638f88960101d4d6454` on `feature/desktop-v1`, based on `6b54710`. Later documentation and test tooling are outside the app payload. The live website, free beta, provider settings, database and DNS have not been deployed or changed.

| Item | Verified value |
|---|---|
| Installer | Sangram-AI-Setup-v1.0.0-win-x64.exe |
| Bytes | 122059225 |
| SHA-256 | `9985aa2c34274127f2edfbe504dc423fd2282e8dfca65db6d0ec11d060147a35` |
| Installed app.asar | `d44404794383200b458e135c09fe4a851902cc6df61d40357467bce9857269d0` |
| Authenticode | NotSigned |
| Test host | Windows 11 x64, build 26300, Node 22.17.1, npm 10.9.2 |
| Runtime | Electron 45.8.3, locally bundled React 18 and TypeScript renderer |

## Try the installed workspace

Launch **Sangram AI** from Start. Choose **Weigh a decision**, then **Start demo battle**. Compare opening views with the final recommendation and use the pane divider to adjust the view. Press Ctrl K to search. Use Projects to open a local folder. Select a UTF-8 file and inspect it before attaching. Files are never uploaded. Try a .patch or .diff file to see read-only changes. Use the conversation header to rename, export or delete a conversation. The onboarding panel and Settings list shortcuts and privacy controls.

Custom questions get a general scripted example. Model names in this preview are demo roles. An interruption can leave an incomplete result. Only completed turns or explicitly stopped demos are committed to history. Exports and clipboard are plain text. Uninstall through Windows Installed apps. The interactive uninstaller asks whether to remove Sangram's encrypted account and workspace files. Silent uninstall and upgrades keep them. Removing local data does not delete exports, QA profiles, external files, web history or revoke an active session on the server.

## Rebuild locally

Use a clean checkout, with both frontend and desktop directories present. Run PowerShell at the repository root on Windows x64. These are developer commands. No Node or Python installation is required for the installed app.

```powershell
git switch feature/desktop-v1
Set-Location desktop
npm.cmd ci --ignore-scripts --no-audit --no-fund
node node_modules/electron/install.js
npm.cmd test
npm.cmd audit
npm.cmd start
```

Close the preview before building. Use an isolated build environment without signing credentials for a private QA build. The initial dependency and packaging tool downloads require network access. A fresh build can have a different timestamp and hash.

```powershell
$env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
npm.cmd run package
$setup = (Resolve-Path '.\release\Sangram-AI-Setup-v1.0.0-win-x64.exe').Path
$expected = (Get-Content "$setup.sha256" -Raw).Split(' ')[0]
if ((Get-FileHash $setup -Algorithm SHA256).Hash -ne $expected) { throw 'Checksum mismatch' }
Get-AuthenticodeSignature $setup | Select-Object Status
node node_modules/@electron/fuses/dist/bin.js read --app "release/win-unpacked/Sangram AI.exe"
```

Outputs go to `desktop/release`. Keep the installer, checksum, manifest, notices, notes and test results together. Independently compare the installer hash with the published value in this review. A checksum alone cannot establish publisher identity. Observe Windows security warnings. Do not distribute this build or disable protections.

### Repeat the installed-app test

Close other test runs. On an approved QA installation, run the following in PowerShell. No access to a user account is required. The QA switches select a separate synthetic profile and only capture the app's own rendered contents. OS window buttons are outside the captured page. Each run writes home.png, arena.png, light.png and check.json. Save the files after each run before overwriting them.

```powershell
$app = "$env:LOCALAPPDATA\Programs\Sangram AI\Sangram AI.exe"
$qa = "$env:APPDATA\Sangram Synthetic QA"
foreach ($scale in @('1','1.25')) {
    $p = Start-Process -FilePath $app -ArgumentList '--desktop-qa','--qa-snapshots',"--force-device-scale-factor=$scale" -PassThru -Wait
    if ($p.ExitCode -ne 0) { throw 'Packaged QA failed' }
    Get-Content "$qa\check.json"
    $evidence = New-Item -ItemType Directory -Path ".\qa-$scale" -Force
    Copy-Item "$qa\*.png","$qa\check.json" -Destination $evidence
}
```

For interactive testing use only `--desktop-qa`. For reduced motion also pass `--force-prefers-reduced-motion`. The ordinary shortcut uses neither QA profile. Check that the report shows packaged, sandbox, isolation, encryption, eight responses and synthesis. A first QA run may have no prior conversation to restore. The next should restore one. The QA result includes a one-time process working-set sample. Shared pages can be counted more than once.

### Existing suites

From a clean repository root, use Python 3.12 or a compatible project environment. Keep real credentials and .env files out of the test checkout. The optional integration runner requires a trusted MongoDB Community binary for local tests. It starts a temporary replica bound to 127.0.0.1 and tears down its own process and test data.

```powershell
Push-Location frontend
npm.cmd ci
npm.cmd run lint
npm.cmd test
npm.cmd run build
Pop-Location
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
Push-Location backend
..\.venv\Scripts\python.exe -m pytest -q -rs --tb=short -p no:cacheprovider
Pop-Location
$env:MONGOD_TEST_EXE = (Get-Command mongod.exe).Source
.\.venv\Scripts\python.exe desktop/scripts/test-backend.py
```

## Architecture and security

- **Renderer** uses the existing mark, fonts, comparison function and four-round terminology. A standalone Vite build excludes web app routes, remote sign-in scripts and browser model packages. Electron packages the runtime. Electron-builder provides the per-user NSIS wizard, custom retain/remove decision, Start Menu registration, app icon, ASAR integrity and signing hooks.
- **Main and preload** serve only local renderer assets under `sangram://app/`. The sandbox and context isolation are on. Remote navigation, webviews, new windows, permissions, downloads, arbitrary IPC and renderer connections are denied. Browser code cannot run shell commands or select arbitrary filesystem paths. Main verifies the calling window and top-level frame. The renderer treats untrusted content as text. No scripts are interpreted from responses or project files. The Electron security checklist was used for review.
- **Files** use native selection and revocable, in-memory IDs. The app checks real paths and the open handle, rejects traversal, symbolic links, junctions, multiply linked files, common secret names and secret patterns, binary data and oversized input. It lists up to 200 eligible items per folder. Secret detection is heuristic. Choose trusted local folders and review all context. The cap is six distinct names of at most 192 KiB each. No automatic indexing, file edits or model upload. Export uses exclusive creation of a new .md or .txt file.
- **Storage** uses Electron safeStorage backed by Windows DPAPI. `%APPDATA%\Sangram AI` contains encrypted workspace and optional account blobs. There is no saved prompt draft, file body or telemetry. Up to 100 conversations fit subject to the 12 MiB encrypted state cap. A session with locked storage cannot overwrite unreadable history. The same Windows account shares one workspace across sign-ins. Sign out and clear local history before sharing that Windows profile. DPAPI cannot defend against a compromised user session.
- **Pairing** only main can request `https://sangramai.tech/api/desktop/` with fixed operations, a nine-second timeout, no redirects or browser cookies. A 32-byte verifier stays in main. Its SHA-256 challenge binds an exchange to this PC. A fragment ID opens the system browser. A verified web user enters the eight-character code and approves the email and plan read. Codes expire in three minutes and lock after four incorrect attempts. The server accepts the expected web origin, consumes the pairing once, stores a hash of the 30-minute bearer and rechecks the web session and owner. Logout clears the device even if remote revocation fails. Desktop tokens have no web battle scopes.
- **Limits** for the preview include 128 pending connections, 512 sessions and 100 device requests per minute across the process. Restart revokes this in-memory state. Use a single worker only for private testing. Public deployment requires shared, durable revocation and per-actor throttles.

## Server settings and payments

The deployed backend remains unchanged. The new endpoints are opt-in. Do not enable pairing in production as part of this build.

| Server setting | Default and purpose |
|---|---|
| DESKTOP_PAIRING_ENABLED | False. Controls router registration only |
| FRONTEND_URL | Exact HTTPS approval origin, using existing web Google sign-in |
| DESKTOP_PLAN_NAME | Sangram AI Desktop — Founder's Edition |
| DESKTOP_PRICE_MINOR | Unset. Positive integer in approved currency minor units |
| DESKTOP_CURRENCY | Unset. Three uppercase letters |
| DESKTOP_RENEWAL | Unset. Month or year as lowercase enum |
| DESKTOP_PERIOD_QUOTA | Unset. Positive per-account period allowance |

Only the authenticated owner's current subscription with plan ID `desktop-founder-v1` is considered. The existing schema has one subscription per user. Reconcile web and desktop ownership before ever writing commercial grants. Expired, cancelled or missing grants cannot authorize access. The installed account panel shows server-verified plan information when available. It leaves missing metering data unavailable. Both checkout and generation are denied even with an active grant.

The existing Stripe integration is a stub. A test-only adapter accepts injected synthetic sessions and subscription snapshots. The isolated ASGI suite mounts /sandbox/checkout and /sandbox/webhook only in tests. A checkout response alone grants nothing. Checks include signed raw payload, age, replay, owner, paid amount, currency, price, period and cancellation. The test grant exists only in process memory. No checkout link, chargeable service, real price or provider key is included.

The budget test harness reserves five calls for the first speaker including synthesis and four for the second, times the configured attempt ceiling. Each call reserves maximum input and output tokens times positive per-token prices. It rejects missing routes, owner mismatch, oversized requests, quota exhaustion, overlapping debates, insufficient capacity and requests within a 65-second cooldown. This is a single-process test ledger. There is no live dispatch path. Existing Groq Free permission and the OpenRouter hold in FREE_BETA.md and backend/GENERATION_HOLD.md remain unchanged.

## Launch gates and rollback

1. Obtain founder approval for exact provider IDs, commercial use, data retention and training terms, regional handling, consent, free or paid limits, and all reachable routes. Keep all other routes blocked. The website's free model list does not authorize commercial service.
2. Approve a staging deployment. Wire the existing backend adapter and debate orchestrator to separate authenticated streaming endpoints only after clearance. Enforce a durable atomic budget ledger across workers, full prompt and transcript token accounting, per-account quotas, bounded concurrency, timeouts, failure handling and cancellation. Prove fail-closed behavior under races, crashes and exhausted budgets. No automatic fallback or top-up.
3. Approve the plan, currency, price, renewal, quotas, cancellation, refunds and terms. Connect the approved provider's official sandbox and test real signed events, renewal, charge reversal, customer binding, idempotent reconciliation, subscription management and usage. Keep test and live credentials isolated. Move grants and events to a durable audit trail before enabling real sales.
4. Validate hosted pairing, logout, session expiry and account separation using test users. Test a clean Windows 10 and 11 x64 machine, screen reader, physical DPI changes, ordinary file dialogs and interactive removal using disposable profiles. Exercise a genuine higher-version migration, interrupted upgrade and recovery.
5. Obtain trusted Authenticode signing and a separate Ed25519 update key. Review and pin only the public key in main/updates.cjs. The operator-only script requires a clean signed-off checkout, local protected CSC_LINK and CSC_KEY_PASSWORD secrets, SANGRAM_CERT_THUMBPRINT, an external SANGRAM_UPDATE_KEY_FILE and SANGRAM_APPROVED_SIGNING=yes. From desktop run `.\scripts\sign-release.ps1 -PreviousVersion <installed-version>` on the approved signing host. It enforces increasing version, checks signer and timestamp and verifies signed seven-day metadata and bytes locally. It never publishes. The initial trusted release needs its own approved baseline. Keep all keys out of source, arguments, artifacts and logs.
6. A future updater must pin the HTTPS release origin, validate metadata, expiry, version, filename, byte count, SHA-256 and Windows signer before handing off a staged installer. Keep the previous verified installer and protected data backup until the new build passes startup checks. Reject failed verification without launching anything. Updates stay off here. For local recovery uninstall with data retention and reinstall a known trusted compatible version. No automatic rollback to older untrusted code.
7. Get explicit approval for the final signed hash, release notes and distribution. Review the branch-only /download and /desktop/connect routes on staging. Publish the signed installer, notices and independent checksum on the approved HTTPS origin only after approval. Recheck a clean download, then separately authorize production billing and generation. To stop rollout remove the download target, disable new grants and pairing server-side and keep existing data intact.

Future phases can add other platforms, scoped coding tools, repository integration, device inference, voice and team support following separate security reviews.
