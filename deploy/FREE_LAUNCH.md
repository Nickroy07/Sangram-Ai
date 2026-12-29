# Sangram AI · ₹0 beta launch

**Deployment target**  One Render Free web service at `https://sangramai.tech` with MongoDB Atlas on the Free tier. No Neon service or payment method is needed. Keep SMS and public AI generation disabled pending separate provider review. Stop if a dashboard requires payment, overages or a paid upgrade.

## Public preview

The Blueprint starts with PUBLIC_PREVIEW=true and EMAIL_BACKEND=paused. While waiting for the outbound IPs, set DATABASE_URL to the literal pending-atlas-allowlist. In this read-only state /health/ready reports database disabled. After the IPs are allowed, replace the placeholder with the private Atlas URL in Render and confirm the probe reports connected. Visitors can explore built-in examples. Account, checkout and generation endpoints are disabled. Before opening accounts, set up Google and Resend below, change EMAIL_BACKEND to resend and PUBLIC_PREVIEW to false in the Blueprint, and run the account checks.

## Google sign-in for preview users

Keep PUBLIC_PREVIEW=true, EMAIL_BACKEND=paused and SMS_BACKEND=disabled for Google-only signup. After Atlas is connected, set GOOGLE_CLIENT_ID to the dedicated web client for the apex HTTPS origin and PREVIEW_GOOGLE_ACCOUNTS=true in Render. No client secret is needed. Only the Google session endpoints and the authenticated profile are enabled in this mode. Verify a successful sign-in, sign-out and return on the custom domain. Set PREVIEW_GOOGLE_ACCOUNTS=false to return to the read-only preview or before switching to full email registration.

## Prepare the accounts

| Where | Action | Ready when |
| --- | --- | --- |
| [MongoDB Atlas](https://cloud.mongodb.com/) | Use the dedicated free cluster in Mumbai. Create a database user with readWrite on `sangramai` only. Limit network access to [the actual Render service’s outbound IP ranges](https://render.com/docs/outbound-ip-addresses) in Singapore. | Set `DATABASE_URL` privately in Render to `mongodb+srv://USERNAME:URL_ENCODED_PASSWORD@CLUSTER.mongodb.net/` with the actual Atlas host. Omit query parameters. Atlas SRV uses TLS. Never grant global IP access. |
| [Google Cloud](https://console.cloud.google.com/apis/credentials) | Configure Google Identity Services with a Web application client. Allow [the exact JavaScript origin](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) `https://sangramai.tech` with no path. Add permitted test accounts while in testing. | Set `GOOGLE_CLIENT_ID` in Render. The existing button receives the public ID from `/api/auth/config`. No Google client secret is needed. |
| [Resend](https://resend.com/domains) | Add `sangramai.tech`. After DNS approval, copy the verification records exactly as shown in Resend to the .tech DNS panel. Preserve unrelated records, especially existing mail records. | Domain verified, sending-only key scoped to that domain in `RESEND_API_KEY`. The configured sender is `Sangram AI <no-reply@sangramai.tech>`. Confirm limits on the free account. |
| [Render](https://dashboard.render.com/) | Review the root `render.yaml` in a branch containing these changes. Use a free workspace and free web instance. Check usage, billing and overage settings before provision. | The Blueprint requests the Atlas URL, generates `SECRET_KEY`, and keeps automatic deployment off. Treat initial Blueprint creation as a public deployment requiring approval. |

Keep credentials in the hosting service's private environment settings. Never put keys, database URLs, passwords or one-time codes in chat, screenshots, Git or frontend variables. The [Render free service](https://render.com/docs/free) sleeps when idle and blocks standard SMTP ports. The app uses [Resend HTTPS](https://resend.com/docs/api-reference/emails/send-email) and persists account and battle records in MongoDB Atlas. Expect cold starts. Keep an eye on free usage limits.

## Deploy only after approval

1. Deploy the `deploy/atlas-free` branch using the [Blueprint](https://render.com/docs/blueprint-spec). Use an empty dedicated Atlas database. Confirm zero-cost billing, included domain quota, and no automatic paid overages. If the outbound IPs only appear after provisioning, add them in Atlas and retry the deploy. The image builds React and runs one Uvicorn worker. PostgreSQL migrations do not run on this service.
2. Check `/health/live` and `/health/ready` on the assigned host. Both should return HTTP 200. In an environment with the same private settings, run `python -m app.launch_check` from `backend` to check storage, Google, email and the initial hold. Initial access creates an empty metadata record. No provider message is sent.
3. Add the custom domain in Render. After DNS approval, use the exact apex record from its [custom domain instructions](https://render.com/docs/custom-domains). Check for conflicting address records and preserve the email records. Wait for HTTPS verification before Google login testing. Only the apex origin is configured.
4. After approval for live tests, verify Google login with a permitted account, email registration, code redemption, password reset and logout. Verify the API reports SMS disabled, both AI models unavailable, and no key material. A provider accepting an email does not confirm inbox delivery.

## Atlas beta storage

MongoDB is the permanent data store. Each record has its own BSON document in `sangramai.records`. Use this collection only through the app. A Mongo transaction checks the last revision and commits all changed rows together. Old processes cannot overwrite a newer revision. On restart the app reconstructs its relational view in RAM from MongoDB, preserving SQL constraints and cascade rules. It checks the remote revision on each checkout and rejects requests if MongoDB is unavailable.

This design targets a small single-worker beta. One transaction runs locally at a time. The app rejects writes above 32 MiB of BSON records or 50,000 rows to limit memory use. Do not edit records manually. There is no automatic migration of earlier PostgreSQL accounts. Back up data and plan a larger native storage layer before scaling. For offline integration tests, point `SANGRAM_TEST_MONGO_PORT` at a disposable localhost replica set and run `python -m pytest -q` in `backend`. Tests use generated test database names and clean them up.

## Optional services

- **Mobile OTP** accepts Indian mobile numbers with +91. Leave `SMS_BACKEND=disabled` while the budget is ₹0. A [Twilio trial](https://www.twilio.com/docs/usage/tutorials/how-to-use-your-free-trial-account) restricts recipients. Check India delivery eligibility and costs before any live test. An approved Twilio setup uses `TWILIO_ACCOUNT_SID`, `TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET` and `TWILIO_MESSAGING_SERVICE_SID`. The HTTPS relay alternative uses `SMS_GATEWAY_URL` and `SMS_GATEWAY_TOKEN`. Neither is activated here.
- **AI battles** use only Gemma 4 26B A4B and Nemotron 3.5 Lightning via their exact OpenRouter `:free` routes. Run `python -m app.services.free_catalog_check` for public metadata only. Confirm serving rights, data handling, account access and billing separately. With explicit approval and a verifiably zero-spend account, configure `OPENROUTER_API_KEY` and set `PUBLIC_FREE_BATTLES_ENABLED=true`. Keep `FREE_ONLY=true` and `INTERNAL_FREE_TRIAL_ENABLED=false`. The worker checks both routes every three minutes, holds on failure or five-minute expiry, and stops after an ambiguous or nonzero cost receipt until restart. Requests use [zero price limits](https://openrouter.ai/docs/guides/routing/provider-selection) and no provider fallback. Existing quotas allow one battle per verified account and four total per rolling 24 hours.
- **Rollback** by restoring the disabled flags, removing provider keys and restarting the service. For a failed app release, redeploy the previous compatible image. Review database compatibility before rolling back application code. Avoid destructive schema rollbacks.
