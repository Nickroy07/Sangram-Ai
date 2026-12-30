# Task 03 · OpenRouter clearance decision

The [Groq Free preview](../FREE_BETA.md) has a separate project, credentials and explicit
release switch. This hold continues to apply to the OpenRouter routes below.

**HOLD.** Public generation remains unavailable. Only Nikhil can decide whether to revisit this after independent verification. The optional production switch is off. See [the deployment guide](../deploy/FREE_LAUNCH.md) for the current release checks. The review below records the previous test-only policy.

| Alias | Exact OpenRouter request ID | Guardrail checkpoint, for comparison only | Evidence and unresolved decision |
| --- | --- | --- | --- |
| gemma | `google/gemma-4-26b-a4b-it:free` | `google/gemma-4-26b-a4b-it-20260403` | FREE_BETA.md at 649d22e, 25 Dec metadata. Owner review pending for serving terms, data handling, actual endpoint and account eligibility, and billing. |
| nemotron_lightning | `nvidia/nemotron-3.5-lightning:free` | `nvidia/nemotron-3.5-lightning-20260807` | FREE_BETA.md at 649d22e, 25 Dec metadata. Confirm license, trial restrictions and public serving permission for this exact route. Account eligibility and billing remain unverified. |

The dated checkpoints cannot be sent as request IDs. Historical labels for Ember and Nemotron Ultra remain display-only. No live catalog preflight, inference, account change or billing check was performed. Historical public prices and uptime do not establish a right to serve, current health or actual zero spend.

## Manual review of PR #9

Reviewed [9718440](https://github.com/Nickroy07/Sangram-Ai/commit/9718440e6bb6764c64b1ec10b988c29776f0adc6) against [649d22e](https://github.com/Nickroy07/Sangram-Ai/commit/649d22e7c6fc0e893208f14dbccde0ef2e2d6556). Adapted the default-off setting, production denial, catalog gating, pre-charge rejection and mock opt-in. Tightened the exception to test mode with FREE_ONLY, explicit opt-in, exact alias and route, and intercepted HTTP in tests. Development stays held. A key alone never authorizes generation.

Omitted the retired pair, suffix-only matching, any legacy direct selection, Decision Lab navigation, PR #5 provider expansion and release changes. The earlier PR's provider findings do not clear either current route. The QA guide's key-only availability and live staging directions are superseded by this hold. Provider fallbacks stay off. Three zero price limits and reported zero cost remain mandatory.

## Interfaces

- **01** · GET /api/models returns the two pinned rows with is_available false. Create and retry return HTTP 403, FORBIDDEN, retryable false and “Live debates are paused pending provider approval.” Keep the draft, disable submission and avoid automatic retries.
- **04** · Keep provider_for ahead of reservation and charge_dispatch. Pending work fails without new usage. A hold after a committed charge prevents sending but does not refund it. A bad cost stops future rounds and synthesis. An already-dispatched peer can still consume its receipt.
- **04 and 05** · Use the hold and isolated fixtures in tests/test_generation_hold.py with in-memory SQLite and intercepted transports. Never apply the fixture opt-in to a running service. Reload settings on every worker when changing deployment configuration. SQLite checks do not establish PostgreSQL concurrency behavior.
