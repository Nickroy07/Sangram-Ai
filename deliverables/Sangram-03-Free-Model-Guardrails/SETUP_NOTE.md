# Sangram AI · Task 03 · Generation hold

**Decision · HOLD** — no approval for public inference. Treat availability and actual billing as unverified. The hold takes precedence over the older key-presence description in FREE_BETA.md. No service was deployed.

## Baseline

Use an isolated checkout of Nickroy07/Sangram-Ai, branch beta-qa-local at `649d22e7c6fc0e893208f14dbccde0ef2e2d6556`. This is the QA snapshot with integrated sign-in, the local demo, and the Gemma / Nemotron Lightning pair. It differs from main at b181ec4. Do not stack the previous authentication or Arena patches onto this baseline. The patch leaves Google/OTP, the composer, battle_service.py, free_budget.py and release workflows untouched.

## Apply and test

Extract the zip beside the checkout. Use the existing backend environment with the repository requirements. From the checkout root, confirm the commit and review any local changes. Stop if the check fails. Do not force the patch over another gateway revision.

```sh
git rev-parse HEAD
git status --short
git apply --check ../Sangram-03-Free-Model-Guardrails/03-generation-hold.patch
git apply --whitespace=error ../Sangram-03-Free-Model-Guardrails/03-generation-hold.patch
cd backend
python -m pytest -q -s tests/test_generation_hold.py
python -m pytest -q
cd ..
```

Use an isolated environment without real keys or a production database. The fixtures set dummy values and intercept HTTP in-process. The verification runner additionally disabled outbound socket connections during pytest. No external model or preflight command is required.

## Integration

- The single incremental patch contains two application files, a new hold test module, four updates to existing mock tests and a short decision note. The standalone review is the same note provided for convenience.
- Keep FREE_ONLY true and INTERNAL_FREE_TRIAL_ENABLED false. Production and development remain held even with a key and the flag set. Only the test fixture opts in, with mocked transports. The flag alone does not intercept network traffic.
- Unavailable selections and held requests are documented in ROUTE_REVIEW.md. A retry goes through the same checks as a fresh request. The two approved aliases retain their exact mappings. The catalog preserves historical labels for display.
- Test coverage includes concurrent participants on a shared in-memory SQLite connection. Tests serialize budget writes for that fixture. No evidence here certifies PostgreSQL worker concurrency, endpoint health, terms, a real zero bill or release readiness.

## Roll back the code

From the checkout root, check the reverse first. Stop if there are conflicts. Use a private test copy. Reversing this patch removes the software hold and restores the older key-only behavior. Keep external access disabled and keys absent.

```sh
git apply -R --check ../Sangram-03-Free-Model-Guardrails/03-generation-hold.patch
git apply -R ../Sangram-03-Free-Model-Guardrails/03-generation-hold.patch
git status --short
```
