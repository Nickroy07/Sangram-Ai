# Sangram AI sign-in review

Use **Sangram-AI-auth.patch** once on a clean QA copy based on [Nickroy07/Sangram-Ai at b181ec4](https://github.com/Nickroy07/Sangram-Ai/commit/b181ec463800605ab4a333358f86e2404b9ed0d8). This patch replaces the earlier handoff. Do not stack them. No changes to free-beta limits, billing, history, or battle execution.

## Apply and roll back

Place the patch beside the checkout. Back up the database and confirm the current migration is `f4ee12002601`. Use the existing Python environment with `backend/requirements.txt` installed and set `DATABASE_URL` to the QA database. From the checkout root run

```sh
git apply --check ../Sangram-AI-auth.patch
git apply ../Sangram-AI-auth.patch
cd backend
python -m alembic upgrade a7c3e91b2d04
python -m pytest -q
cd ../frontend
npm ci
npm run build
```

To roll back, stop the patched app first. Downgrading drops the new identity links, OTP challenges and rate-limit records. Restore the database backup to recover that data. From the checkout root run

```sh
git apply -R --check ../Sangram-AI-auth.patch
cd backend
python -m alembic downgrade f4ee12002601
cd ..
git apply -R ../Sangram-AI-auth.patch
```

## Configuration

- **Google** — Set the same Web client ID in frontend `VITE_GOOGLE_CLIENT_ID` and backend `GOOGLE_CLIENT_ID`. Register `http://localhost:3000` and `http://127.0.0.1:3000` as authorized JavaScript origins. Use the same hostname for the API on port 8000. Restart the API and rebuild the frontend. The backend uses the existing environment's `google-auth` and Requests transport. Missing verifier or client ID disables Google. No client secret belongs in Vite.
- **Account ownership** — New Google identities can sign in directly. For a matching existing email, sign in by email, verify it, then use Settings → Security with the current password and matching Google account. Legacy accounts without a usable password can use the existing password reset flow.
- **Mobile** — Keep `SMS_BACKEND=disabled` until a provider is approved. The server supports `SMS_BACKEND=https` with `SMS_GATEWAY_URL` and `SMS_GATEWAY_TOKEN` in server secrets. An approved relay must accept an HTTPS POST with a Bearer token and JSON fields `to` (E.164), `code` (six digits as text) and `expires_minutes` (integer), then return 2xx on acceptance. Use a fixed URL without credentials, query or fragment. Disable body and header logging at the relay. No vendor SDK, paid provider or production test sender was added.
- **Enrollment** — Verify email, then confirm a password or a fresh linked Google identity in Settings → Security and verify the SMS. Supported dialing codes are +91, +1, +44, +61, +65, +971 and +49. Defaults are five minutes, five guesses, 60 seconds between sends per purpose, five sends per number and ten per IP per hour. Use a private strong `SECRET_KEY` and trust client IP headers only from your own reverse proxy.

## Verification

| Check | Result |
| --- | --- |
| Apply, reverse and whitespace checks | Passed on the affected files verified against b181ec4. Byte-for-byte restoration passed. No separate uncommitted QA worktree was supplied. |
| Backend | 119 passed, three existing 422 deprecation warnings. Includes offline Google signature verification, account linking, OTP abuse limits, session flows, free beta and SQLite upgrade → downgrade → upgrade. Ruff passed on changed Python files. |
| Browser | 14 passed at 390 × 844 and 1280 × 800. Mocked Google retry, mobile login, Google signup, email verification and onboarding, blocked script, disabled providers, mobile linking and Arena return with question, context and both models. |
| Build | Windows denied the standard Vite child process with EPERM. A direct esbuild bundle and an alternate Vite build with precompiled JSX and no minification passed. Repeat the standard build in QA. |
| Pending | PostgreSQL migration and worker concurrency, private QA edits, and approved live provider checks. No live provider calls, purchases, pushes, merges or deployments were made during testing. |

The offline backend run used a small test CA bundle to avoid a timeout loading certificates for mocked HTTP clients. No production TLS settings changed. For browser replay, run the following from `frontend` in a POSIX shell and open `http://127.0.0.1:4179/auth.html`. Keep the test bundle local.

```sh
mkdir -p dist/auth-smoke
./node_modules/.bin/esbuild src/main.jsx --bundle --minify --outfile=dist/auth-smoke/app.js --define:import.meta.env='{"VITE_GOOGLE_CLIENT_ID":"mock-id"}'
cp .smoke/auth*.html dist/auth-smoke/
python -m http.server 4179 --bind 127.0.0.1 --directory dist/auth-smoke
```

## Changed files

| Directory | Files |
| --- | --- |
| backend | .env.example, alembic/versions/2026_12_25_auth_google_mobile.py |
| backend/app | api/deps.py, api/v1/auth.py, core/config.py, db/auth_models.py, db/session.py, interfaces/auth.py, proposals/entities.py, schemas/auth.py, services/auth_service.py, services/common.py, services/sms.py |
| backend/tests | test_auth_google.py, test_auth_mobile.py |
| frontend | .env.example, .smoke/auth.html, .smoke/auth-case.html |
| frontend/src | components/common/GoogleSignInButton.jsx, components/common/MobileOtpLogin.jsx, context/AuthContext.jsx, services/api.js, services/apiClient.js, styles/auth.css |
| frontend/src/pages | app/ArenaNewPage.jsx, app/SecuritySettings.jsx, auth/LoginPage.jsx, auth/LoginRootPage.jsx, auth/OnboardingPage.jsx, auth/SignupPage.jsx, auth/VerifyEmailPage.jsx |

