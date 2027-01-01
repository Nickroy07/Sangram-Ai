# Desktop baseline and execution plan

Audited local production source at 6b54710 on deploy/atlas-free. Work stays on feature/desktop-v1.
The website presents a branded particle homepage, Google session and three available Groq
models. Its login gates New battle, model selection, history, attachments and optional browser
inference. The website's free consent and shared rolling budget do not authorize desktop distribution.

## Reuse and boundaries

- React 18 + Vite, local Inter/Space Grotesk, the teal Sangram mark, four-stage vocabulary and the comparison data transform are reusable. The renderer will use a separate entry, CSP and build.
- FastAPI preview routes are a strict allowlist. AuthService verifies a session row and JWT. A new opt-in device approval flow should issue a separate revocable session. Keep the existing Google client in the system browser. No embedded login or copying cookies.
- SQLAlchemy entities and four existing Alembic revisions include subscriptions. The Atlas adapter materializes a bounded snapshot. Avoid changing the existing schema or production configuration.
- BillingService contains inactive Stripe stubs. No authorized price, plan, webhook, signing identity or commercial model clearance is present. Preserve backend/GENERATION_HOLD.md and FREE_BETA.md including OpenRouter hold, exact Groq allowlist, nine dispatches and no fallback.
- The API has no approved desktop single-chat or paid generation endpoint. Use explicitly labelled offline fixtures for both modes. Block real desktop generation at server and client.

## Sequence

1. Package an isolated sandboxed renderer with Electron and electron-builder's per-user NSIS wizard. The latter supports Windows uninstall choices and signing in one tool.
2. Implement main-process data vault, scoped read-only projects, authenticated HTTPS pairing and verified update metadata. Keep local demo transcripts separate.
3. Add default-off server auth, entitlement, budget and test billing routes, reviewable download page and automated tests.
4. Build the production package. Exercise it with synthetic content, verify installation, collect evidence and record blocked release gates. No publishing or changes to production.
