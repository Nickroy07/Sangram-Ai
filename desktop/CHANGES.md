# Desktop v1 file guide

Scope from local base `6b54710` through this branch. The installer was built from `16c89db`. The release report, file guide, checklist and disposable database runner were added after packaging. No existing customer data, infrastructure definition, production secret, migration or web AI provider configuration was changed.

| Repository file | Change |
|---|---|
| .gitignore | Exclude installers, local build output, logs and generated assets. |
| DESKTOP_RELEASE.md | Record artifact identity, build instructions, architecture, isolation boundaries, rollback and paid launch requirements. |
| backend/app/api/v1/desktop.py | Add opt-in pairing, code approval, proof exchange, owner checks, account read, logout and protected denial endpoints. |
| backend/app/core/config.py | Add the default-off desktop flag and optional operator plan parameters. |
| backend/app/core/middleware.py | Prevent caching of device authorization and account responses. |
| backend/app/main.py | Register desktop routes only under the opt-in flag. |
| backend/app/services/desktop_access.py | Derive entitlements from existing subscriptions and reserve full worst-case test costs under a lock. |
| backend/app/services/desktop_sandbox.py | Isolate injected test checkout and signed webhook handling, replay guards and test-only ASGI routes. |
| backend/tests/test_desktop.py | Verify owner binding, authorization expiry, holds, budgets, idempotency and webhook processing. |
| desktop/AUDIT.md | Record pre-implementation findings, scope and decisions. |
| desktop/CHECKLIST.md | Document verification results, environment and release blockers. |
| desktop/CHANGES.md | Map source files to implementation responsibilities. |
| desktop/RELEASE_NOTES.md | Describe features, shortcuts, privacy and constraints for testers. |
| desktop/build/installer.nsh | Add interactive removal of the encrypted history and credentials. Preserve data on updates and silent uninstall. |
| desktop/electron-builder.yml | Define per-user NSIS x64 installer, brand icon, Start Menu shortcut, resources, isolation fuses and disabled publication. |
| desktop/index.html | Provide local renderer shell and title. |
| desktop/main/account.cjs | Restrict HTTPS requests to the official host and desktop API. Hold proof and bearer outside the renderer. |
| desktop/main/index.cjs | Own window lifecycle, private app scheme, CSP, dialog selection, IPC, clipboard, export and opt-in synthetic test capture. |
| desktop/main/preload.cjs | Expose named, limited operations through the context bridge. |
| desktop/main/projects.cjs | Limit read-only file capabilities, validate paths and filter likely secrets. |
| desktop/main/updates.cjs | Verify pinned Ed25519 metadata, size, hash, monotonic version, platform and expiration. |
| desktop/main/vault.cjs | Validate transcript schema, encrypt Windows-profile state and replace files using a temporary file. |
| desktop/package-lock.json | Pin dependency graph and package integrity. |
| desktop/package.json | Define app metadata, scripts, compatible versions and build-tool advisory fixes. |
| desktop/scripts/manifest.cjs | Hash installer, lock and ASAR, collect source revision and copy notices. |
| desktop/scripts/notices.cjs | Assemble bundled component licenses and reference Chromium notices. |
| desktop/scripts/sign-release.ps1 | Gate future Windows signing, timestamp and expected publisher checks without publication. |
| desktop/scripts/sign-update.cjs | Check release key pin, sign short-lived update metadata and verify the artifact before staging it. |
| desktop/scripts/test-backend.py | Start and clean up the isolated loopback replica for a full automated backend run. |
| desktop/src/Brand.tsx | Use the existing brand asset and a locally drawn two-sided wave. |
| desktop/src/Panels.tsx | Implement native dialogs in React, file preview, project browser, plan panel, settings, help and feedback contact. |
| desktop/src/Workspace.tsx | Add home, Chat, Arena, history, search, role swap, comparison, keyboard actions and screenshot checkpoints. |
| desktop/src/bridge.d.ts | Specify typed renderer state and the narrow preload API. |
| desktop/src/demo.cjs | Implement deterministic data, cancellable streaming, four stages, synthesis and text or Markdown serialization. |
| desktop/src/demo.d.cts | Type the demo module for TypeScript consumers. |
| desktop/src/workspace.css | Style graphite and light themes, panes, compact layouts, focus and reduced motion. |
| desktop/tests/workspace.test.cjs | Exercise stream behavior, cancellation, exports, file isolation, vault, auth and update failures. |
| desktop/tsconfig.json | Configure strict renderer type checking. |
| desktop/vite.config.mjs | Isolate the renderer build, exclude public directory copying and bundle the local CommonJS demo. |
| frontend/src/App.jsx | Register the two desktop web pages in both client route trees. |
| frontend/src/pages/public/DesktopPage.jsx | Add a pending-release page and browser approval UI using the current Google flow. |
| frontend/src/pages/public/desktopPage.css | Scope responsive release-page and device form styles. |

The separate evidence folder contains the verified SHA-256 digest for this unsigned build, process and screenshot reports, synthetic exported transcript, application inventory, test logs and unmodified screenshots. There is no production certification or public download.
