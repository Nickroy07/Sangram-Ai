# Sangram free beta

## Windows desktop 1.1

The Google-enabled live Groq preview also serves the desktop through the same BattleService.
Set DESKTOP_PAIRING_ENABLED=false to close device routes without disabling the website.
The Windows installer is an unsigned beta. Its download link, checksum and requirements live
at /download. Only a browser-approved device grant can use the free desktop battle endpoints.
Each confirmed battle reserves the same shared slot as web. Commercial operations remain denied.
Approval is short-lived and process-local. Restart invalidates device tokens. Keep one worker.
See [release notes](desktop/RELEASE_NOTES.md) for version details.

## Google preview on Groq Free

Use a separate Groq Free project with only `openai/gpt-oss-120b`, `openai/gpt-oss-20b` and `qwen/qwen3.8-27b` allowed.
Keep the organization on Free without a payment method. Disable the integration **before**
any billing change. These models are also sold on paid plans. Response rate headers can
detect drift after a call and cannot establish a plan or prevent a first paid call.

The Render dashboard holds the private `GROQ_PREVIEW_KEY` and `GROQ_PREVIEW_MODE`.
With mode `off` (default), no preview battle routes exist. With mode `check`, each process
startup runs a fixed four-round garden debate plus one synthesis without user input.
Check `battle_check` in the public auth config, then promptly change the mode to `live`
on success or `off` on failure. Never leave check mode on an idle service.
Live mode runs no startup inference. It requires Google preview, verified accounts,
explicit consent, exact origins, and a one-worker deployment. The site allows one
active debate, up to two per account and ten sitewide in a rolling 24 hours.
Admission checks the last 24 hours of receipts, leaves space for all nine calls,
and waits at least 65 seconds after the last dispatch. The site caps dispatches at
90 per 24 hours and nine per minute. Each model gets at most five calls and
15,000 tokens per debate, with a 7,200-token minute budget. The provider may
still throttle requests. GET /api/battles/capacity reports current availability
to the signed-in user without reserving a slot.
Failed runs consume slots. No automatic model or provider fallback is supported.
For rollback, set mode to `off`, save and deploy, then verify `free_battles` is false.

## Optional browser battles

The device worker runs four rounds and synthesis locally. Only a deliberate
start after consent loads the bundled runtime and pinned public weights. Model
downloads from Hugging Face use the visitor's data, memory and storage. Only
the worker's security policy permits the weight hosts and WebAssembly. The
worker disables fetch before receiving the draft. No secret, cloud inference
or history API is needed to run a local debate. The arena still requires login.

Keep `PUBLIC_FREE_BATTLES_ENABLED` and `INTERNAL_FREE_TRIAL_ENABLED` false. The following
historical notes refer only to the separate, disabled OpenRouter pathway.

## OpenRouter review archive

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
