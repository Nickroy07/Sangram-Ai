# Sangram free beta — January 1 target

**Status: HOLD until all staging gates pass.** No paid routing, purchased credits, automatic top-ups, or BYOK. A public model listing is not evidence of a completed $0 battle.

## Pinned models

Public OpenRouter model and endpoint metadata checked 2026-12-25:

| Sangram ID | Exact API request ID | Canonical checkpoint (not the request ID) |
|---|---|---|
| `gemma` | `google/gemma-4-26b-a4b-it:free` | `google/gemma-4-26b-a4b-it-20260403` |
| `nemotron_lightning` | `nvidia/nemotron-3.5-lightning:free` | `nvidia/nemotron-3.5-lightning-20260807` |

Both reported zero text prompt/completion prices and healthy public endpoint uptime when checked. Meta Muse Ember's prior exact free ID was missing from the public model catalog despite its free landing page; the base is paid. The previous Nemotron Ultra free endpoint was listed at zero price but reported 0% recent uptime. Both prior IDs are retired from new generation; historical results retain their original labels. No runtime replacement, generic free router, or paid base is permitted.

Public sources: [Models API](https://openrouter.ai/api/v1/models), [Gemma endpoints](https://openrouter.ai/api/v1/models/google/gemma-4-26b-a4b-it:free/endpoints), [Lightning endpoints](https://openrouter.ai/api/v1/models/nvidia/nemotron-3.5-lightning:free/endpoints), [Ultra endpoints](https://openrouter.ai/api/v1/models/nvidia/nemotron-3-ultra-550b-a55b:free/endpoints).

## Preflight (no credential, no inference)

From backend, with the existing project environment:

```sh
python -m app.services.free_catalog_check
python -m pytest -q
```

From frontend:

```sh
npm test
npm run build
```

The public checker fails on missing exact IDs, nonzero listed fees, mismatched endpoints, and missing healthy recent endpoint metadata. It does not prove key permissions, account availability, balance, or billing. The server exposes model availability as key presence only, not an endpoint health guarantee.

## Staging gate (owner approval before deployment)

1. Deploy this revision of both frontend and backend to an isolated staging environment **only after the owner approves deployment**. Run `python -m alembic upgrade head` against staging PostgreSQL before serving requests. Confirm `ENVIRONMENT=production`, `FREE_ONLY=true`, secure cookies and real SMTP; production rejects direct/paid mode.
2. Owner configures `OPENROUTER_API_KEY` in the backend secret manager only, with no other paid-provider keys. Never commit the key or put it into Vite, chat, screenshots or client logs. Use an eligible isolated zero-funded OpenRouter account, with auto top-ups off and no BYOK. OpenRouter documents that [a negative balance can cause 402 even on free models](https://openrouter.ai/docs/api_reference/limits). If blocked, **stop**; do not buy, add, transfer, or consume credits to solve it.
3. Provider/account guardrail must allow both exact free variants. The UI may expose dated canonical checkpoint identifiers. A dated picker item alone is not proof that the free variant is eligible; paid and free routes may share a checkpoint. Verify the exact free request IDs and guardrail assignment without selecting paid base variants. A nonzero key spending cap is not a $0 guarantee. Do not weaken the guardrail if free routing is rejected.
4. Restart the API. Check `/api/models` returns only `gemma` and `nemotron_lightning`. With no key both must be unavailable. Every OpenRouter request includes `allow_fallbacks: false` and zero prompt/completion/request `max_price`. Each successful response must report zero `usage.cost`; missing, invalid or nonzero cost aborts the battle. This response check is not a refund or an account billing guarantee.
5. Run browser QA with captured mail/fake gateway first: normal signup → verify → onboarding → workspace; signed-out and signed-in unverified deep links with fictional question/context → verify → onboarding if required → Arena with both fields preserved. Check returning verified users, direct onboarding guard, signup with Google when configured, refresh during verification, and unconfigured-model state. Do not count a Node routing unit test or Vite build as browser evidence.
6. Run PostgreSQL migration/schema checks, simultaneous admission, cancellation/late reply, and worker restart against an isolated test DB with a fake gateway. A SQLite or schema-only pass does not verify competing workers.
7. Run **one** fictional-input full staging battle from a verified test account only after steps 1–6. Check visible result, ordered round history, both exact route IDs, and all nine logical completions. Independently inspect OpenRouter activity for **zero total cost**, no paid fallback, and no other route or billed request. No personal/confidential inputs; review the actual serving providers' data policies before inviting users. If any route, cost, email, browser, or concurrency gate fails, pause admission and hold beta.
8. Leave production billing disabled. If January 1 arrives before the gates pass, use the audit's labeled example or independently verified waitlist fallback; do not present it as a live beta.

## Budget

One new battle per verified user and four across the database in any 24 hours. Each full battle uses nine logical completions. Each dispatch is recorded before sending. Global limits are 18 per minute and 36 per 24 hours. Failed runs consume slots and requests. Provider-side limits can be lower. A burst can stop a run mid-round. History deletion does not refund slots. Counters expire on subsequent budget activity. With ordinary no-purchase free limits, [OpenRouter lists 50 requests/day and 20/minute](https://openrouter.ai/collections/free-models); do not assume this capacity for an account until verified. No paid fallback is allowed. Disable generation by removing the key and restarting.

The audit's 100-battle target cannot be satisfied in three days on one capped live staging database (maximum 12 battles). Repeat the journey in isolated mocked databases for regression/load preparation; those runs do not count as real model, concurrent production load, or billing evidence.

PostgreSQL advisory locks coordinate workers. SQLite tests cover rolling arithmetic, not cross-worker locking. Legacy direct providers remain only for local development/tests; production validation blocks disabling free-only mode for this beta.
