# Read-only Render deployment

Use a single free Docker web service, repository root as context and deploy/Preview.Dockerfile. Select /health/ready for readiness and disable automatic deployment. Use the Render-assigned HTTPS hostname. Do not connect a custom domain, database or provider credentials. The original render.yaml targets a separate Atlas release and is not used here.

The dedicated factory uses the platform URL, a per-process secret and an in-memory readiness check. Account, contact, payment and battle write routes are omitted. No migrations or persistent account storage are needed. A successful readiness response here only verifies the preview process. It does not prove account database readiness.

Validate /health/live, /health/ready, /api/auth/config (paused), /api/models (all unavailable), page refreshes and the sample assumptions. Exercise rejected write routes only on an isolated container. Roll back by restoring the last tested preview image, or suspend the service if no known-good build exists.

Account or live generation support requires a separate reviewed release. Never use this entry point for accounts.
