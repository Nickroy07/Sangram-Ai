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

The public checker fails on missing exact IDs, nonzero listed fees, mismatched endpoints, and missing healthy recent endpoint metadata. It does not prove key permissions, account availability, balance, or billing. The server enforces the [generation hold](backend/GENERATION_HOLD.md). A configured key cannot activate generation in development or production. Only isolated tests opt in with an intercepted transport.

## Release gates

1. Keep the internal trial flag off and the serving environment free of model credentials. Verify that both aliases appear unavailable. A verified submission must fail before a database reservation or provider call.
2. Use the isolated browser, recovery and replay suites with fictional inputs. Check account separation, cancellation, stale workers, prompt preservation and all eight messages plus one synthesis. See the [staging checklist](qa05/STAGING_CHECKLIST.md).
3. Review eligibility, user disclosures, data handling, the exact serving endpoints and zero billing with the owner. Publishing an isolated example requires its own decision. Live trials require separate authorization and a reviewed implementation change.

## Budget

One new battle per verified user and four across the database in any 24 hours. Each full battle uses nine logical completions. Each dispatch is recorded before sending. Global limits are 18 per minute and 36 per 24 hours. Failed runs consume slots and requests. Provider-side limits can be lower. A burst can stop a run mid-round. History deletion does not refund slots. Counters expire on subsequent budget activity. With ordinary no-purchase free limits, [OpenRouter lists 50 requests/day and 20/minute](https://openrouter.ai/collections/free-models); do not assume this capacity for an account until verified. No paid fallback is allowed. The current production hold remains in effect even with a key.

The audit's 100-battle target cannot be satisfied in three days on one capped live staging database (maximum 12 battles). Repeat the journey in isolated mocked databases for regression/load preparation; those runs do not count as real model, concurrent production load, or billing evidence.

PostgreSQL advisory locks coordinate workers. SQLite tests cover rolling arithmetic, not cross-worker locking. Legacy direct providers remain only for local development/tests; production validation blocks disabling free-only mode for this beta.
