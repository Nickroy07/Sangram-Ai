# sangramai.tech public beta cutover

This is an optional single Linux host layout with a stable public IPv4. Confirm hosting costs and IP ownership first. The configuration file is for Caddy on the host, with FastAPI reachable on loopback. Do not run a second proxy on the same public ports. A managed host instead requires its own custom domain targets and TLS instructions.

## Before DNS

1. Back up the existing zone and the previous server configuration. Keep mail, TXT and verification records. Do not change the four existing OrderBox nameservers for this layout.
2. Prepare a reviewed release including the free-only changes in PR 8. Do not supply an OpenRouter key to the older main gateway. Store credentials on the server only. Keep PostgreSQL private and test a backup restore. Set ENVIRONMENT=production, DEBUG=false, COOKIE_SECURE=true, COOKIE_SAMESITE=lax, FRONTEND_URL=https://sangramai.tech and ALLOWED_ORIGINS=["https://sangramai.tech"]. Leave COOKIE_DOMAIN unset. Provide a strong unique SECRET_KEY, DATABASE_URL, verified SMTP settings with EMAIL_BACKEND=smtp and FREE_ONLY=true. Keep public admission closed during staging.
3. From backend in a dedicated Python 3.12 virtual environment install requirements.txt. Run python -m alembic upgrade head on the backed-up database. Supervise python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --proxy-headers --forwarded-allow-ips=127.0.0.1 as an unprivileged service. Verify GET /health/live and /health/ready locally.
4. From frontend run npm ci then VITE_API_BASE_URL=https://api.sangramai.tech npm run build. Provide the public build at /srv/sangram/dist with Caddy read access. Do not expose source, secrets or the backend folder.
5. Allow public TCP 80 and 443. Keep 8000 and 5432 private. Install Caddy with persistent writable certificate storage. Validate deploy/Caddyfile with caddy validate --config deploy/Caddyfile. Merge with any unrelated sites already on the host.

## DNS change

In [Namify DNS](https://cp.get.tech/kb/node/636) select Manage DNS. Add A with a blank host to the confirmed static IPv4, A with host api to the same address and CNAME with host www to sangramai.tech. (include the trailing dot). Use TTL 14400 seconds. Only publish AAAA if the host actually serves via IPv6. Wait for old negative answers to expire. Verify all three names externally before starting or reloading Caddy with the reviewed configuration. [Caddy HTTPS](https://caddyserver.com/docs/automatic-https) handles issuance and renewal.

## Acceptance and recovery

- Confirm HTTP upgrades to HTTPS, www preserves paths on redirect, certificate names validate, /app/arena survives refresh, assets load, and API health responds with GET. A successful DNS report job alone does not prove readiness.
- Verify the production origin and credentials on authentication, verification email links, session refresh, sign-out and a full non-sensitive streaming debate. Confirm actual zero cost and the expected quota rejection. Check a second account cannot read the first account's battle.
- If verification fails, pause new runs, restore the previous compatible build and proxy config or serve maintenance content. Restore only the DNS records changed during this cutover if required. Keep the server assigned until caches expire. Do not downgrade a live database without a tested recovery plan.
