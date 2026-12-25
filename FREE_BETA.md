# Sangram free beta

The approved free pair is Meta Muse Ember 1.1 and NVIDIA Nemotron 3 Ultra through OpenRouter. This supersedes the initial pause in the draft PR. No direct NVIDIA Inception billing or MongoDB integration is needed.

1. Deploy this revision of both frontend and backend together to staging. Run python -m alembic upgrade head from backend against PostgreSQL before serving requests.
2. Set FREE_ONLY=true (default) and OPENROUTER_API_KEY in the backend secret manager only. Leave other provider keys unset. Never put keys in Vite or commit them. Do not use the older main branch with this key.
3. Restart the API. Check /api/models returns only ember and nemotron. Availability indicates key presence only. With no key both must be unavailable.
4. Test a non-sensitive question from a verified account and check OpenRouter activity for the two :free IDs and zero cost. The question, context and debate text are sent to OpenRouter and the serving providers. Review their data policies before inviting users. Disable by removing the key and restarting.

## Budget

One new battle per verified user and four across the database in any 24 hours. Each full battle uses nine logical completions. Each dispatch is recorded before sending. Global limits are 18 per minute and 36 per 24 hours. Failed runs consume slots and requests. Provider-side limits can be lower. A burst can stop a run mid-round. History deletion does not refund slots. Counters expire on subsequent budget activity. Use an isolated OpenRouter account with no paid credits or auto top-ups. No paid fallback is allowed in free mode.

PostgreSQL advisory locks coordinate workers. SQLite tests cover the rolling arithmetic, not multi-worker locking. Verify simultaneous admission and startup credentials in staging before opening the beta. The direct provider mode is outside the zero-price guarantee. Do not switch it on with a zero budget.
