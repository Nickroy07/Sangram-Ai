# What was tested · 26 December 2026

The candidate is a disposable integration of the public QA source and the earlier deliveries. It is not a release tag, a merge into main or a claim about unpublished edits on another machine.

| Input | Version and treatment |
|---|---|
| Main comparison | Nickroy07/Sangram-Ai at b181ec463800605ab4a333358f86e2404b9ed0d8 |
| Baseline | Nickroy07/Sangram-Ai · beta-qa-local · 649d22e7c6fc0e893208f14dbccde0ef2e2d6556 |
| Earlier handoffs | quantumcoder-3000/Sangram-Ai at 6336abd1a6585f0c843025ebee1eefb372010c8d |
| Authentication | Google sign-in and mobile OTP as integrated in the QA snapshot |
| 01 · Arena | Snapshot implementation, including demo adapter and updated workspace return behavior. Only App.jsx and arena-suite.html matched the original 12-file patch's final blob hashes. The reverse check failed. Reapplying the earlier implementation would overwrite QA work. |
| 02 · Replay | Applied 02-battle-replay.patch, including the independent replay fixtures |
| 03 · Hold | Applied 03-generation-hold.patch, including the mock-only opt-in |
| 04 · Worker recovery | Applied 04-postgres-recovery.patch, including the lifespan hook and isolated PostgreSQL harness |
| Product tree | Git tree 07b4a55f2449108e234814f025bf43a5e96ed68d after 02–04 and before QA-only additions |
| 05 · Release QA | 05-release-qa.patch adds qa05/ only. No edits to frontend, backend, authentication, migrations or shared CI. |

The evidence includes hashes for the patches, frontend lockfile and backend requirements. Task 01's hash is included for comparison only. The platform's Python dependencies use compatible ranges. The JS install used npm ci in empty checkouts. No local dependency directory was reused.

## Workflow comparison

Against main, the QA snapshot adds main to push triggers and adds npm test before the build. It retains the main pull request trigger, read-only contents, Python 3.12, Node 22, backend pytest and the PostgreSQL 16 migration job. Its migration job verifies schema drift only. It does not run browser sessions, the 03/04 suites from the independent handoffs or staging checks.

The included readiness job is a proposal only. It adds a browser and release-control job plus isolated PostgreSQL coverage. The owner should replace any redundant setup, allow only reviewed dependencies and keep screenshots out of a public workflow until reviewed. No secrets, production services or shared environment should be provided. The evidence comes from separate GitHub Actions runs on the personal repo. No shared workflow or local Windows result is claimed.


## Retest history

The first integrated run stopped early on small screens when drawer focus failed. Its independent replay page also checked an outdated selector. The next run used a temporary compatibility copy for replay and a scratch Devanagari font for Chrome. All 15 replay scenarios passed. Drawer focus still failed. A separate diagnostic found the page body active but timed out on a keyboard visibility probe. The final harness sends native Enter with its text event and reads a Boolean drawer state. Both opening methods now complete. Each records the same focus defect, and the rest of the journey continues. None of these retests changed the application.

The final browser results are from job 160615118201. The demo uses scripted answers. In the connected fixture, the response number reflects the arrival order of concurrent fake requests and can differ from speaker order. The review checks A then B, eight distinct message identifiers and the correct round number. Browser emulation cannot establish touch-device behavior or live identity and provider behavior.

