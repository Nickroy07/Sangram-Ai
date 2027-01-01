# Sangram AI Desktop 1.0.0 verification

**Decision — PASS for private local demo review. BLOCKED for customer distribution and paid use.**

Tested on Windows 11 x64 build 26300. The packaged application is the unsigned installer from commit `16c89db`. All conversational content and payment events were synthetic. No production deployment, purchases, external provider inference or customer accounts were needed. Test logs in the separate qa folder have local user paths removed.

## Local verification

| Status | Check | Evidence or scope |
|---|---|---|
| PASS | Desktop suite | 10 passed. See unit.log. |
| PASS | Backend suite | 230 passed, zero skipped, six existing Starlette deprecation warnings. Full suite used an isolated MongoDB 9.0.9 replica on loopback. See full-suite.log. |
| PASS | Desktop server tests | 7 passed, also included in the 230. No live Stripe keys or provider calls. See endpoints.log. |
| PASS | Web regressions | 30 tests. Lint parsed 120 files. Production Vite build completed with large chunk warnings. See fe-tests.log, fe-lint.log and web-build.log. |
| PASS | Clean desktop dependencies | Lockfile install, Electron install script, strict TypeScript check, renderer bundle and NSIS package all completed. npm audit reported zero known vulnerabilities for the desktop lock. Some transitive packaging tools still emit deprecation warnings. See ci.log, audit-result.json and build.log. |
| PASS | Installer identity | SHA-256 equals manifest and checksum file. Installed ASAR matches the packaged ASAR. See installer.json, refresh.json and reinstall.json. |
| PASS | Fresh install and normal startup | Original local candidate installed into an empty per-user target. Verified normal launch, executable, Start Menu entry, version 1.0.0 and uninstall registration. Final build also passed a clean binaries reinstall with retained preferences. |
| PASS | Same-version refresh | Applied the final build over the earlier 1.0.0 QA candidate. No change to the encrypted workspace file. Windows returned exit code 0. |
| PASS | Uninstall and reinstall | Registered silent uninstall removed executable, shortcut, registration and uninstaller. Local encrypted workspace digest unchanged. Reinstallation restored the expected program and shortcut. See uninstall.json and reinstall.json. |
| PASS | Restart and local persistence | The final installed application restored synthetic history after repeated launches. The ordinary Start Menu shortcut opened a responding Sangram AI window. See shortcut.json. Window detection time is one observation, not a performance benchmark. |
| PASS | Packaging security | App ASAR contains main, preload, renderer, assets and a package manifest. Checked sandbox and isolation from packaged preload, restricted fuses and ASAR integrity. Targeted secret-pattern scan found no matching credentials in main or built renderer. See contents.log, scan.log and fuses.log. |
| PASS | Actual Windows UI | Ctrl K found a previously renamed conversation. Escape dismissed dialogs. The original packaged candidate stopped a regenerated battle and marked it incomplete. The final install restored that state. Tested settings, plan hold, swapping speakers, four stages, synthesis, separate comparison and deletion confirmation. |
| PASS | File handling | Opened only synthetic-project in the native folder picker, previewed review.diff, explicitly attached it, swapped the two roles, ran the retry example and exported Markdown through the native save dialog. Confirmed presence of file name and absence of source body, then deleted that synthetic chat and checked the other conversation remained. See synthetic-project/Sangram-conversation.md. Unit checks cover secret names, sensitive text, arbitrary IDs, traversal, nested folders, revoked selection, junctions, hard links, binary and oversized content. |
| PASS | Offline and failure fixtures | Unit tests cover service failure, recovery, expired credentials, offline logout, invalid roles, cancellation and a failed stream. No failed session receives cloud access. |
| PASS | Auth and ownership contracts | Synthetic verified principal and test database. Code approval, wrong origin, bad proof, pending approval, replay rejection, expiration, revocation, logout and inactive or active grant denial tested. A device token does not reach the renderer. |
| PASS | Sandbox checkout and webhook | Isolated ASGI test application, injected provider doubles, ownership and amount mismatch, bad signature, stale event, duplicate processing, cancellation, live event rejection and production prohibition. No customer charge. |
| PASS | Reservation tests | Worst-case nine calls plus retries, insufficient funds, bad pair, duplicate start, quota, wrong owner, request bounds and expiration. The ledger is test-only. |
| PASS | Scaling, motion and theme | Installed Electron with forced device scales 1 and 1.25. Captures measured 1320×860 and 1652×1078 pixels. Also repeated with reduced motion to capture the settled light theme. See scale-100.json, scale-125.json and reduced reports. |
| PASS | Runtime resource sample | Main, GPU, utility and renderer working sets summed to about 410 and 422 MiB after the two normal-motion QA runs. Shared pages can be counted twice. No background model downloads or inference. |
| PASS | Signed update checks | Ephemeral test keys. Rejected missing pin, tampered metadata, stale version, expired data and corrupted package. Signing preflight refused to run with no trusted pin. Publication and automatic updates remain off. |

## Release gates

| Status | Check | Reason and next step |
|---|---|---|
| BLOCKED | Real browser account linking | The server feature defaults off. Approve staging, deploy the new web and API routes and test a complete Google flow with a disposable account. No personal account was used. |
| BLOCKED | Cloud model selection, live chat, live debate and usage | Require route-specific clearance, data handling review and durable cost controls. Three selectable roles provide demo scripts only. Metering remains unavailable until there is a real ledger. |
| BLOCKED | Paid checkout, renewal and subscription management | Require approved commercial terms, real provider sandbox environment, durable verified events and user management. No live billing setup was attempted. |
| BLOCKED | Trusted installer and signed upgrade | No trusted signing identity or pinned update key. Same-version refresh was tested. A higher signed version, download client, interrupted update and migration recovery still require testing. |
| BLOCKED | Compatibility sign-off | No separate clean Windows 10 or 11 VM, physical multi-DPI monitor matrix, full assistive-technology review or long resource soak. The interactive data-removal option was left unexecuted. The silent retain-data path was tested. |
| BLOCKED | Public download | Branch-only /download and /desktop/connect pages compile. An actual hosted download, release verification and founder permission are pending. |

No unresolved failing automated test in the final run. The initial no-replica skip was resolved. One PowerShell verification initially treated numeric exit code zero as Boolean false. Rechecking the individual fields and the installed digest confirmed success. The dependency audit, content inventory and local checks do not replace a professional code-signing or security review.

Use DESKTOP_RELEASE.md for build and launch steps and CHANGES.md for the file-by-file scope.
