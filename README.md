# Sangram AI

For the current India beta, see [the Render and MongoDB Atlas launch guide](deploy/FREE_LAUNCH.md). SMS and public generation start disabled.

React and FastAPI serve a shared origin. Accounts, sessions, verification, preferences, battles, saved answers and history use the API. The app has no in-browser demo mode.

## Local setup

Use the project Python environment with `backend/requirements.txt` installed and the frontend dependencies from `frontend/package-lock.json`. Run these from the repository root in separate terminals.

```powershell
Set-Location backend
python run_local.py
```

```powershell
Set-Location frontend
npm.cmd run dev
```

Open [Sign up](http://localhost:5173/auth/signup). Use a unique address such as `trial1@example.org` and a disposable password. The latest message addressed to you under `%USERPROFILE%\.sangram\mail` has the verification code. Reset links are delivered there too. This folder contains sensitive messages. Keep it private. Accounts persist in `%USERPROFILE%\.sangram\accounts.sqlite3` through restarts. The old browser fixture cannot log you in. No automatic import is performed.

The local launcher runs Alembic, listens on loopback port 8000 and disables external providers. Vite proxies `/api` and `/health` on port 5173. Keep `VITE_API_BASE_URL` blank. [Check database readiness](http://localhost:5173/health/ready) and [public auth settings](http://localhost:5173/api/auth/config). Google and SMS require a separately approved staging environment. [Live AI generation is paused](backend/GENERATION_HOLD.md) in development and production. The integrated QA suite exercises the full battle using an intercepted test provider.

## Release

Follow the [sangramai.tech launch guide](PRODUCTION_DEPLOYMENT_GUIDE.md) and [free beta limits and tests](FREE_BETA.md). Run `python -m pytest -q` in an isolated backend test environment. Run `npm test` and `npm run build` in frontend. Paid checkout and subscriptions are outside this beta.
