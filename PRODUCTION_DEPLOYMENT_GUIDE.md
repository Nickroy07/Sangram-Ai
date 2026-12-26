# Launch Sangram AI at sangramai.tech

The release target is https://sangramai.tech on a Linux VPS. Caddy serves the React build, proxies `/api` and `/health` to FastAPI and streams battle events. Only Caddy publishes ports. PostgreSQL 16 stores accounts and application data in a named volume. Treat this as a deployment plan until the staging checks below pass.

## 1. Confirm ownership and approvals

- Confirm who controls the domain's authoritative DNS, whether a VPS already exists, its public address, target countries for SMS, the test inbox and phone owner, and a spending limit for hosting, email and SMS. Never send credentials in chat.
- Obtain approval before creating or configuring credentials, changing DNS, paying for services, sending any live test messages or prompts, or deploying. Get separate approval for public cutover after staging.
- Review existing DNS, email and hosting records, back up the current site and database if present, and document the previous DNS targets. Never overwrite a running site's records during staging.

## 2. Test locally without providers

From two PowerShell windows on the current workstation with existing dependencies, start the services if stopped.

```powershell
Set-Location D:\Sangram-Ai-beta-qa\backend
& 'D:\Sangram-Ai-main\backend\.venv\Scripts\python.exe' run_local.py
```

```powershell
Set-Location D:\Sangram-Ai-beta-qa\frontend
npm.cmd run dev
```

[Create a local account](http://localhost:5173/auth/signup) using an unused address such as `trial1@example.org` and a disposable password. Read the newest message addressed to you in `%USERPROFILE%\.sangram\mail`. Enter the six digits within 15 minutes. Finish onboarding, sign out and sign back in. Request a password reset and follow the new local message link. Codes and links are private. Delete expired test mail when no longer needed.

`backend/run_local.py` runs migrations and persists accounts in `%USERPROFILE%\.sangram\accounts.sqlite3`. It deliberately disables external providers. Browser demo accounts are separate. Never upload local mail or this database to the server. For live staging use the production entry point below.

## 3. Provision the approved services

Use isolated staging and production accounts or projects. Store provider secrets on the server in a protected secret store or `deploy/.env`. The [blank template](deploy/.env.example) lists all fields. No private data belongs in `VITE_*`, source control, screenshots or command output.

| Service | Steps and values |
|---|---|
| PostgreSQL and sessions | Use a password manager to generate **three independent random 64-character hex values** for `POSTGRES_PASSWORD`, `APP_DB_PASSWORD` and `SECRET_KEY`. The first is for bootstrap only. Keep the signing key stable between releases. [init.sql](deploy/init.sql) creates the non-superuser app role on the first initialization of an empty volume. For an existing database, arrange grants and a coordinated password rotation separately. Changing the environment alone does not update existing roles. [Postgres image initialization](https://github.com/docker-library/docs/blob/master/postgres/README.md#initialization-scripts) |
| Email | In [Resend Domains](https://resend.com/docs/dashboard/domains/introduction), add `auth.sangramai.tech`. Copy the exact verification, DKIM and sending SPF/MX records presented into the authoritative DNS zone. Avoid replacing inbound mail records or duplicating the zone suffix. Wait for Verified. Create a sending-only key scoped to this sending domain as `RESEND_API_KEY`. Compose uses `Sangram AI <no-reply@auth.sangramai.tech>`, `smtp.resend.com`, port 587, STARTTLS and username `resend`. Confirm the VPS permits outgoing 587. [Resend SMTP](https://resend.com/docs/send-with-smtp) |
| Google | In Google Cloud, select the app project. Configure Google Auth Platform Branding, support email, verified domain, public home, privacy and terms pages, Audience and test users. Create an OAuth client of type Web application. Set Authorized JavaScript origins to `https://sangramai.tech` with no path. Use the exact staging origin in its own client. Copy the public Web client ID ending in `.apps.googleusercontent.com` to `GOOGLE_CLIENT_ID`. The GIS popup callback posts an ID token to FastAPI. No OAuth client secret or redirect endpoint is used here. Complete Google's publishing and verification requirements for the chosen audience before cutover. [Client setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) · [Server verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token) |
| Phone OTP | Use Twilio Programmable Messaging. Enable only approved destination countries and set usage alerts. Add an eligible sender to a [Messaging Service](https://www.twilio.com/docs/messaging/services). Confirm applicable sender and template registration with Twilio, including [India routing requirements](https://www.twilio.com/en-us/guidelines/in/sms) if serving India. Match the message text in `backend/app/services/sms.py` to any approved template before testing. Set `TWILIO_ACCOUNT_SID` (AC), `TWILIO_MESSAGING_SERVICE_SID` (MG), and create a [standard API key](https://www.twilio.com/docs/iam/api-keys) for `TWILIO_API_KEY_SID` (SK) and `TWILIO_API_KEY_SECRET`. Sangram issues and validates codes. An [accepted message](https://www.twilio.com/docs/messaging/api/message-resource) still requires handset delivery verification. |
| AI | Create a dedicated unfunded OpenRouter project/account with no top-ups or BYOK, restrict the key to the approved free routes, and set `OPENROUTER_API_KEY`. Keep `FREE_ONLY=true`. Verify the exact IDs `google/gemma-4-26b-a4b-it:free` and `nvidia/nemotron-3.5-lightning:free`. If either is unavailable, stop. Do not substitute paid routes. [Routing controls](https://openrouter.ai/docs/guides/routing/provider-selection) · [Beta policy](FREE_BETA.md) |

## 4. Prepare infrastructure and a release

1. Use a Linux VPS with persistent disk, SSH keys, restricted admin access, [Docker Engine and Compose plugin](https://docs.docker.com/engine/install/ubuntu/). Allow public TCP 80 and 443 for Caddy. Keep 8000 and 5432 private. Allow outbound HTTPS, DNS and SMTP submission. The [Compose file](deploy/compose.yaml) reserves `172.29.74.0/24`. If occupied, change that subnet, the Caddy address and the trusted proxy IP together.
2. Use a **separate isolated staging host** and DNS name first. In its private copy replace `sangramai.tech` in the [Caddy site address](deploy/Caddyfile), `FRONTEND_URL` and `ALLOWED_ORIGINS` with the approved staging host, retaining HTTPS for both URL values. Keep the verified email sender domain. Restrict staging access to testers. Use separate secrets, data and OAuth origin. Keep production DNS unchanged.
3. Build the approved revision on a trusted build machine with supported Node.js 22.12+ and npm. Keep both frontend variables empty including any overrides in local environment files. From the repository root run the following in a clean checkout.

```sh
cd frontend
npm ci
npm test
VITE_API_BASE_URL='' VITE_GOOGLE_CLIENT_ID='' npm run build
cd ..
```

4. Transfer the reviewed `backend/` source, `deploy/` configuration and **built** `frontend/dist/` into the same release directory on the VPS. Exclude local databases, logs, local environments, mail and secrets. The build output is normally Git-ignored. Keep the previous release for rollback. On the server run the following once per environment.

```sh
cd deploy
umask 077
test -e .env || cp .env.example .env
chmod 600 .env
```

Populate the file privately with the approved values above. Do not print resolved Compose configuration. For staging use a separate server to avoid sharing the Compose project name, ports or data.

## 5. Migrate and start

From `deploy/`, stop on any failure. For an upgrade, back up first and drain running battles before stopping the old app. The [Compose health checks](https://docs.docker.com/compose/how-tos/startup-order/) cover startup order. The launch checker verifies local settings and migration head only.

```sh
set -e
docker compose config --quiet
docker compose build api
docker compose up -d --wait db
docker compose run --rm api python -m alembic upgrade head
docker compose run --rm api python -m alembic check
docker compose run --rm api python -m app.launch_check
docker compose run --rm api python -m app.services.free_catalog_check
docker compose up -d --wait api
docker compose run --rm --no-deps edge caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
```

After approval for the relevant host, point its A record to the VPS public IPv4. For production use the apex `@` at `sangramai.tech`. Only publish AAAA if IPv6 reaches the same server. Check conflicting records and preserve unrelated mail records. The current site covers the apex only. [Caddy manages HTTPS](https://caddyserver.com/docs/automatic-https) when DNS and ports are ready.

```sh
docker compose up -d --wait edge
docker compose ps
curl -fsS https://sangramai.tech/health/ready
curl -fsS https://sangramai.tech/api/auth/config
```

Substitute the staging host in both URLs during staging. Expect database connectivity, `email_delivery` set to `smtp`, Google and SMS enabled and the intended public client ID. This confirms configuration only.

## 6. Release gates and recovery

- Test verification, resend, logout, password recovery, reset link expiry and sign-in on a real approved inbox. Test Google sign-in and linking in the intended browser. Check the existing email account retains its identity and history.
- Sign up by email or Google first. In Settings → Security link a mobile number in international format and verify it. Sign out and use mobile OTP on the linked number. Confirm actual delivery, expiry, resend delay and reuse rejection. Phone-only enrollment is outside this flow.
- On an isolated PostgreSQL test database with a fake gateway verify concurrent admission, cancellation, late replies and worker restart. Confirm history and saved answers survive restart and remain private to each account. Complete [all beta checks](FREE_BETA.md) before accepting users.
- With separate approval submit one harmless staging prompt. Confirm both exact models, four ordered rounds and a final synthesis by the first model, nine logical completions in total. Verify saved result after reload and zero charges in OpenRouter activity. The beta allows one new battle per verified user and four overall in 24 hours. Failed attempts can consume capacity. Do not advertise unlimited usage.
- Before public release review the actual data handling disclosures, privacy, terms and support contact. Set provider usage alerts, monitor delivery failures and readiness, and test an encrypted off-host backup restore. Obtain the owner's final go-ahead before production DNS and release.
- Before upgrades use `umask 077` and `docker compose exec -T db pg_dump -U postgres -Fc sangram > "sangram-$(date -u +%Y%m%dT%H%M%SZ).dump"` in a protected directory outside source control with the Compose file selected. Encrypt and move backups off-host. To pause traffic run `docker compose stop edge api`. Restore the prior build against a compatible schema or restore the tested backup to a **separate** volume first. Preserve the current database and certificate volumes. Never use `down -v` for a routine release.
