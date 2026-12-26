# Staging checklist · owner authorization required

**Decision pending.** This is a checklist only. Leave the public generation hold in place. A labeled synthetic preview needs its own owner decision. Do not turn on the internal test opt-in in any serving environment.

| Gate | Required owner evidence before sign-off | Current state |
|---|---|---|
| Integrated source | Record the exact Git commit tested and resolve any unshared edits. Review 01 and 02 compatibility and 04’s single startup hook. Retest changed parts and dependencies. | Owner review pending |
| Runtime | Build with clean locked frontend dependencies. Use production settings, debug off, a fresh server-only secret, no non-free credentials and an explicit HTTPS frontend origin. Check that the browser has no test flags, mock client, private tokens or local-demo storage. | Staging unrun |
| Database | On a separate staging database under owner control, rehearse backup and restore, confirm a single head and apply migrations before accepting traffic. Verify Google/mobile tables, quota receipts and recovery. Never point the disposable suite at staging. | Rehearsal unrun |
| Probes | Expect /health/live 200 when process is up. Require /health/ready 200 only with a working database. Verify readiness 503 during an approved outage drill, then recovery. Check proxy path mapping. | Staging unrun |
| Browser boundary | Check real HTTPS, exact credentialed CORS preflight, unfamiliar origin rejection and both HttpOnly Secure SameSite cookies. Confirm refresh cookie path /api/auth and session path /. Test logout, browser refresh and account separation on target devices. | Staging unrun |
| Delivery | Verify SMTP host and port, TLS, sender and authentication in the secret store. Verify delivery to controlled inboxes, expiry and resend. Check OAuth consent, allowed origins and SMS relay configuration with owners. Never publish a code or cookie. | Blocked on authorization |
| Streaming | Disable reverse proxy buffering and caching for /api/battles/{id}/events, preserve text/event-stream and credentials, and allow the full idle interval. Measure progressive delivery and reconnect. Check cancellation and no second creation. | Proxy unrun |
| Provider | Require independent owner evidence of exact free-route eligibility, permissions, endpoint availability, compatible provider-side guardrails, zero funding, no paid fallback, no top-ups and no BYOK. Keep HOLD if eligibility or zero-price handling is uncertain. | Blocked on owner evidence |
| Live inference and cost | Only after separate authorization and release gates, use one fictional input. Verify 8 messages and 1 synthesis, both pinned routes, no unexpected dispatches and independent provider activity showing zero billed cost. Stop on uncertainty. No purchase. | Blocked on authorization |
| Rollback | Rehearse pausing admission, draining workers, retaining the receipt ledger, restoring prior approved artifacts and independently validating database compatibility and probes. Never retry uncertain provider calls. Validate rollback in isolated staging before sign-off. | Unrun |

The migration order observed on the snapshot is ea74b2adb24f → 9a9e8f18628d → f4ee12002601 → a7c3e91b2d04. Tasks 03–05 add no migration. Production startup checks the email backend selection but cannot prove SMTP connectivity. Config checks cannot prove reverse proxy or billing behavior.
