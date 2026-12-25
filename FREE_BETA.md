# Sangram free beta

**25 December 2026 • Hold live generation.** Both selected routes are under [provider review](SANGRAM_AUDIT.md#provider-review). For 1 January, use only the existing read-only synthetic example. Exclude provider trial responses and all prompt submission.

## Release checks

1. Keep `FREE_ONLY=true` and `INTERNAL_FREE_TRIAL_ENABLED=false` (defaults). Leave all provider credentials unset. Production blocks generation even if an internal trial flag or legacy routing is selected.
2. Check that `GET /api/models` lists Ember and Nemotron as unavailable in free mode. A verified user's valid battle submission must return 403 before reserving a slot. No provider call or request receipt should follow.
3. From `backend`, run `python -m pytest -q tests/test_generation_hold.py tests/test_free_beta_journey.py`. The simulated journey enables the internal flag only inside the test and intercepts provider HTTP.
4. Reserve the internal trial setting for isolated, authorized nonproduction evaluation. It grants no serving rights. Do not run a live test without secure staging configuration, approved limits and non-sensitive synthetic inputs. No paid fallback or provider substitution.

## Budget

One new battle per verified user and four across the database in any 24 hours. Each full battle uses nine logical completions. Each dispatch is recorded before sending. Global limits are 18 per minute and 36 per 24 hours. Failed runs consume slots and requests. Provider-side limits can be lower. A burst can stop a run mid-round. History deletion does not refund slots. Counters expire on subsequent budget activity. Use an isolated OpenRouter account with no paid credits or auto top-ups. No paid fallback is allowed in free mode.

PostgreSQL advisory locks coordinate workers. SQLite tests cover the rolling arithmetic, not multi-worker locking. Verify simultaneous admission and startup credentials in staging before opening the beta. The direct provider mode is outside the zero-price guarantee. Do not switch it on with a zero budget.
