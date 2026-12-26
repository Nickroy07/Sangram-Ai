# Isolated localhost demo

The demo runs through Vite's `local-demo` development mode. The frontend uses an in-browser adapter backed by `localStorage`; it does not contact the FastAPI backend, an email provider, or an AI provider. Scripted debate output is labeled as a local simulation in the app.

From PowerShell:

```powershell
cd frontend
npm.cmd run dev -- --mode local-demo
```

Open <http://localhost:5173>. Create a fictional account with any unused email and a password of at least eight characters. The signup is stored only in this browser. Use verification code `246810`, then finish onboarding.

The adapter exposes only the two approved free beta model identifiers for the selection experience. Choosing them runs a scripted local simulation and never makes a model request. Do not use personal credentials in this demo.

To clear local demo accounts, debates, and saved answers, run this in the browser console:

```js
localStorage.removeItem('sangram_local_demo_v1')
location.reload()
```

The dev server binds to `127.0.0.1` only. There is no backend process in this preview.

After onboarding, `/app` opens the Arena. The dashboard is at `/app/dashboard`. Google sign-in and mobile OTP are disabled in the local demo. A draft carried through sign-in is restored from browser history state so its question and context stay out of the redirect URL.

## Connected mode

For a separate backend environment, apply Alembic revision `a7c3e91b2d04` before serving the updated API. Use the same hostname for Vite and the API. Register the frontend origin (normally `http://localhost:5173`) and set matching `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` values to enable Google sign-in. Existing accounts must verify their email and link Google in Security Settings using their current password.

Mobile sign-in requires a verified number linked in Security Settings. SMS is disabled by default. The backend example environment documents the HTTPS relay contract. Keep the relay token on the server.
