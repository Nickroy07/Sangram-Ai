# Sangram AI • launch decision • updated 1 January 2027

**1 January 2027 decision • NO-GO for the live public beta.** The backend blocks public generation. Current routes and release conditions are listed in [the provider decision](backend/GENERATION_HOLD.md). Verify the deployed configuration separately. For 1 January 2027, recommend only the read-only [Decision Lab example](frontend/src/components/ArenaStudio.jsx) with its synthetic scenarios clearly labelled. Isolate the example from prompt submission, provider requests and trial-generated output. Keep paid access and public sharing off.

## Current provider review • 1 January 2027

**No-go for public prompts with the pinned pair.** Rechecked both exact route listings and NVIDIA's linked terms on 1 January 2027. These are public snapshots. No inference service was called. Keep the generation hold in all serving environments. Only the isolated synthetic preview is a candidate for separate approval.

- [x] The [exact Lightning route](https://openrouter.ai/nvidia/nemotron-3.5-lightning:free) itself displays the NVIDIA trial notice, prohibits personal or confidential inputs, and discloses logging for security and product improvement. [Trial terms §§1.2 and 1.4](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf) exclude production use of the service and trial output absent separate coverage. No such coverage is verified. Exclude trial responses from the preview.
- [ ] The [exact Gemma route](https://openrouter.ai/google/gemma-4-26b-a4b-it:free) lists Google AI Studio. Its [OpenRouter provider page](https://openrouter.ai/provider/google-ai-studio) links to [Google Cloud terms](https://cloud.google.com/terms/). The separate [AI Studio terms](https://aistudio.google.com/docs/terms) restrict apps likely to be accessed by minors and describe data review for unpaid services. Confirm which agreement and data treatment cover this route, audience and region under [OpenRouter §5](https://openrouter.ai/terms). Free pricing alone cannot establish these.
- [ ] Keep live trials off. Any later authorized evaluation must stay within the [free budget](FREE_BETA.md), at most four battles per rolling 24 hours and twelve in three days. No fallback provider, funding or automatic top-ups.
- [ ] The [deployment plan](PRODUCTION_DEPLOYMENT_GUIDE.md) needs outbound SMTP on 587. [Render Free](https://render.com/docs/free) blocks this port, sleeps after inactivity and expires free Postgres after 30 days. Verify compatible infrastructure and zero spend before any staging decision. Preserve DNS and Zoho mail records.

## Provider review of the retired Ember and Ultra pair

This historical review does not establish eligibility for Gemma or Lightning.

- [x] 25–26 December 2026 • Rechecked both configured OpenRouter routes and [OpenRouter terms, section 5](https://openrouter.ai/terms). The operator must check each model's terms and pass applicable conditions on to end users. Public listings are snapshots. No live inference was attempted.
- [x] Local backend suite on 25 December • `python -m pytest -q` passed 91 tests with three warnings. [Generation hold tests](backend/tests/test_generation_hold.py) checked that a key alone does not enable the free pair, a verified submission leaves no battle or budget receipt, and queued production calls reach neither charging nor HTTP, even with a direct adapter selected. The [simulated journey](backend/tests/test_free_beta_journey.py) still passes.
- [ ] **NVIDIA production rights.** The [Nemotron 3 Ultra free route](https://openrouter.ai/nvidia/nemotron-3-ultra-550b-a55b:free) disallows confidential and personal inputs and reports logging for security and product improvement. [NVIDIA API Trial Terms](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf) §§1.2 and 1.4 limit the service and generated content to evaluation and exclude production under the trial. No covering production subscription has been verified. Do not send public prompts or publish trial responses.
- [ ] **Meta eligibility.** [Muse Ember 1.1 free](https://openrouter.ai/meta/muse-ember-1.1:free) lists zero token prices. The [provider terms](https://dev.meta.ai/legal/terms-of-service) §10.1 require adult users and restrict standalone or aggregator access. Verify that Sangram qualifies as an integrated product, which hosted-platform terms apply under Exhibit C, and how age, [geography](https://dev.meta.ai/legal/geographic-use-policy) and data obligations will be enforced.
- [ ] **Live release decision.** Require documented coverage for both exact routes, privacy review, and authorized zero-cost staging evidence before reconsidering. A key, a price listing or passing simulations cannot clear these gates. Keep the same provider pair and do not purchase access.

## Evidence and boundaries

Baseline [main at 712440a](https://github.com/Nickroy07/Sangram-Ai/tree/712440a54773a831a5136a9aab168351086721b3). Recursive directory inventory, 211 paths. Retrieved 203 text files, classified eight binary assets by path only. Automated JSON parsing and relative JS/JSX from-import resolution found no failures. Targeted source tracing below, not a line-by-line certification. Local process startup failed, so no production build, pytest, database upgrade, browser, accessibility, load, live provider, mail or infrastructure result is asserted. The checked boxes in the deployment guide are not test evidence. No active security testing. Paths below omit backend/app and frontend/src where clear. Priorities are release decisions. P0 blocks exposure of that capability, P1 required for beta, P2 next iteration, P3 expansion.

## What actually runs

React/Vite main → App routes → AuthContext and layouts → pages → services/api.js and apiClient.js → FastAPI main and v1 routers → dependency-injected services → SQLAlchemy async sessions → PostgreSQL. The ORM under proposals/entities.py is used at runtime alongside db/auth_models.py. Alembic has a domain migration and an email-change migration. The mock and legacy studio files are not evidence that the routed Arena uses fake AI.

Registration sets cookies before verification. Email verification, Google sign-in, password recovery, token rotation, session revocation and account deletion have backend paths. Onboarding persists profile defaults. Dashboard requests recent battles and saved answers. ArenaNewPage loads catalog and perspectives, submits a pair and navigates to ArenaViewPage. BattleService checks configuration, commits a pending row and schedules an in-process coroutine. Four rounds × two sequential completions plus one synthesis means nine logical calls before fallbacks. A stream polls persisted rows and slices complete messages. Reopening a completed battle reads its snapshot. Saving makes a separate copy. History and saved answers have different lifetimes.

## Gap register

|Area and module|Current condition and consequence|Missing elements|Priority|Recommended solution|Verification required|
|---|---|---|---|---|---|
|Independence · services/battle_service.py 77–117|History changes inside the speaker loop. B sees A before answering. Order affects the apparent consensus.|Blind openings and equal context|P0|Freeze prior rounds, run both calls concurrently, persist in slot order after both settle.|Record both inputs with test doubles, reverse latency and swap slots. Neither opening contains the other.|
|Judgment · same file 98–140|Convergence is inferred from round number. A challenge quotes the last message, potentially the same speaker. A edits only final positions.|Claim-level evidence, calibrated uncertainty|P0|Remove inferred judgments, link opponent IDs and evaluate anonymous arguments against the question before synthesis.|Use conflicting premises, planted errors and unanswerable questions. Verify retained dissent and no invented certainty.|
|Spending · api/v1/battles.py, services/usage_service.py 44–90|Creation skips quota reservation. Monthly usage loads surviving rows. Settlement is empty. Cost can exceed the displayed allowance.|Durable admission and accounting|P0|Check verified status and budget in one transaction, reserve per run and settle actual provider attempts independently of history deletion.|Race requests for the final credit. Admit one. Delete the history and verify unchanged charges.|
|Recovery · battle_service.py 53, 207|Process loss strands work. Cancel sets failed while the executor can still complete.|Durable jobs, cancellation state|P0|Postgres jobs with leases, checkpoints and conditional terminal writes. Stop dispatch on cancel.|Restart after every stage, cancel during synthesis and verify no late overwrite or duplicate settlement.|
|Session privacy · apiClient.js, api.js 57–64, api/deps.py|Browser persists bearer tokens and appends them to SSE URLs despite HttpOnly cookies. URLs can enter logs.|One browser session path|P0|Use credentialed cookies, remove query authentication, clear legacy storage, validate mutation origins and CSRF controls. Preserve explicit nonbrowser header support.|Inspect browser storage and sanitized proxy records through login, refresh, reconnect and logout. Test allowed and denied origins.|
|Error privacy · model_gateway.py 117–204, battles.py 88|Upstream text reaches logs, failed final answers and stream errors. Support cannot safely distinguish output from failure.|Safe error contract|P0|Return stable codes, retryability and request ID. Separate error fields from answer content and redact logs.|Inject synthetic sentinel errors and assert no sentinel in client, history or logs.|
|Providers · api/v1/models.py, services/model_gateway.py|Six hardcoded model aliases plus routing overrides. Key presence drives availability. Gemini can substitute a different model.|Effective model identity and health|P0|Resolve a single versioned catalog for selection and execution. Disable unverified combinations. Require consent for substitutions.|Test no keys, invalid model, quota exhaustion and two real credentialed providers. Compare displayed and actual IDs.|
|Billing · billing_service.py 74–99,123, api/v1/billing.py|Checkout unavailable. Webhook returns success without processing. Local cancellation does not establish external cancellation.|Payment reconciliation|P0 paid|Disable payment ingress and paid routes until verified event storage, idempotency, refunds and entitlement sync exist.|Sandbox purchase, duplicate event, cancellation, failed renewal and refund reconcile against provider.|
|Idempotency · alembic/versions, battle_service.py 37|Read before insert alone cannot serialize duplicate requests.|Owner-scoped unique operation key|P1|Backfill and deduplicate first. Enforce unique user and client ID and compare payload hash on reuse.|Two simultaneous retries yield one run. Changed payload returns conflict.|
|Stream · battle_stream_service.py, ArenaViewPage.jsx|Each subscriber reloads messages and summaries every 350 ms. Chunks follow full replies. No SSE id emitted. Disconnect closes UI.|Replay, bounded reads and recovery|P1|Persist ordered events and cursor, send heartbeats, reconnect with backoff and reconcile a final snapshot.|Disconnect mid-round, resume exactly once. Compare query rate with 100 subscribers.|
|Accounts · auth.py, SecuritySettings.jsx 125, user_service.py|Only the first session appears. Password-confirmed deletion needs a path for federated identities.|All devices, revoke and reauthentication UI|P1|List current device and others. Wire revoke, export and confirmed deletion. Add Google reauthentication.|Two browsers, session revocation, reset, federated deletion and cross-user isolation.|
|Onboarding · OnboardingPage, ArenaNewPage|Requires a pair, yet composer picks available catalog order. A new account can get stuck with fewer than two choices.|Skip and meaningful defaults|P1|Allow deferral. Prefer explicit selection then valid saved defaults. Explain losses of availability.|Run with 0, 1 and 3 available models. Reopen with reversed preferences.|
|Home and dashboard · HomePage, DashboardHome|Catalog and plans coupled on home. Returning users must interpret battle terminology.|Independent loading and immediate example|P1|Keep question and CTA usable on plan failure. Show labeled sample of one changed conclusion, recent questions and remaining allowance.|Fail plans alone. First-time visitor can describe result and start a question.|
|Answer · ArenaViewPage|Transcript precedes recommendation in DOM. Plain paragraph, save and copy, no linked follow-up or answer feedback.|Answer-first reading and recovery|P1|Lead with recommendation, decisive trade-off and uncertainty. Collapse rounds. Preserve draft on failure. Add safe Markdown, code copy, retry and feedback.|Read at 360px and 200% zoom, copy a code block, retry without double charge, restore saved answer.|
|History · HistoryPage, api.js, saved_service.py|Search filters first 50 records. Saved payload supplied by client. Separate copies complicate erasure.|Full search, provenance and deletion scope|P1|Owner-filtered cursor search. Derive saved snapshot from owned result, explain whether deleting removes copies.|Find item 51, test two users and confirm both deletion choices.|
|Trust · PrivacyPage, TermsPage, CookiePolicyPage, PreferencesSettings|Browser preferences and backend persistence must agree. Policies alone cannot enforce retention.|Retention schedule, recipients and support process|P1|Explain provider transfer before submit, retention, deletion and backups. Verify settings take effect. Review policies for actual markets with counsel.|Trace a test account through export, deletion, expiry and support response.|
|Mobile and motion · StudioHeroMotion, styles/studio.css, Modal, layouts|Reduced-motion and responsive rules exist. Actual touch, focus and screen reader behavior unverified.|Device acceptance suite|P1|Use a single column, bottom model sheet, visible stop action, restored focus, polite stage announcements and static motion alternative.|320, 390, 768, 1024 and 1440px, virtual keyboard, keyboard-only and reduced motion. No clipped controls or focus loss.|
|Operations · main.py, core/middleware, health.py|Request IDs, headers and DB readiness exist. They do not establish worker or model availability.|Alerts and incident controls|P1|Track queue age, stage latency, failed runs, first progress, spend, pool pressure and disconnects without prompts. Add provider kill switches.|Simulate worker outage and budget threshold. On-call receives actionable alert.|
|Delivery · Dockerfile, docker-compose, .smoke, package.json, deployment guide|Lint runs Vite build. No tracked CI workflow. Gemini tests mock SDK. Guide uses HEAD against GET probes.|Repeatable release proof|P1|CI with lockfile install, real lint, build, pytest, temporary Postgres, migrations, browser journey and GET smoke checks.|Publish clean run, staged rollback and restore evidence against release SHA.|
|Performance · App.jsx, usage_service, media|Eager page imports, full monthly row scans and hero media compete for resources.|Measured budgets|P2|Lazy-load secondary routes, aggregate in SQL, retain poster until visible. Measure initial JS, LCP and DB query plans.|Compare cold mobile traces and large-account p95 before and after.|
|Continuity · schemas/battle, entities|A battle is a standalone question. Retry creates another run.|Thread and version links|P2|Persist conversation, parent turn and generation revision. Allow follow-up with explicit context.|Reopen and branch a prior answer without changing the original.|
|Sharing · api/deps.py, shares.py|Dependency explicitly raises 501.|Revocable sanitized snapshots|P2|Keep hidden until preview, expiry, revocation and deletion exist.|Revoke and verify anonymous access ends.|
|Expansion · BattleFighter, entities|Two fixed slots throughout.|Variable-size panels|P3|Add participants table behind existing pair contract only after value per cost is demonstrated.|Compare two versus three on blinded quality, latency and cost.|

## Product direction

Use the existing logo and the line “Not Side by Side. Head to Head.” Immediately show one decision changing under challenge. Example, explicitly labeled as illustrative, “Should we launch Friday?” → “Only if rollback is rehearsed. Otherwise wait until Monday.” Expand “What changed?” to show that one argument assumed continuous weekend support. The valuable interaction is seeing which assumption changed the recommendation.

Benchmark public behaviors, without inferring private architectures. [ChatGPT search](https://help.openai.com/en/articles/10056348) suggests consistent retrieval across devices. [Claude model changes](https://support.claude.com/en/articles/15363606) motivate transparent routing. [Perplexity](https://www.perplexity.ai/pro) makes claims inspectable through citations. [Poe](https://help.poe.com/hc/en-us/articles/19944206309524-Poe-FAQs) is a reference for multiple bots. Sangram should own the step from disagreement to one answer. No comparative speed or reliability measurements were made.

Start with a question and a recommended pair. Show who receives data and the run allowance before submission. Preserve drafts through sign-in without placing private text in URLs. Animate only confirmed stage changes. Two independent progress indicators merge into a single recommendation, with a static equivalent. On mobile, show the answer before a collapsible audit trail. Ask “Did the challenge change your decision?” alongside a reason picker. Track first completed answer, saves, repeat use and failure by stage without collecting prompt text.

## Engineering plan

Keep FastAPI and PostgreSQL. Make POST /api/battles an admission transaction: validate verified owner, distinct available IDs, bounded input and context window, reserve budget, persist run and job, return existing battleId and streamUrl. A worker claims jobs and checkpoints attempts. Provider calls happen outside DB transactions. Use leases with fencing, a recovery sweeper and a separate terminal transition for cancellation. Never blindly replay an ambiguous paid request.

Registry entries carry stable alias, provider, effective model, capability flags, context/output limits, price version and enabled status. Backend config references secret names only. Move existing HTTP-compatible, Anthropic and Gemini paths behind generate and optional stream methods. Return text, actual model, finish reason, provider request ID, token counts and timing. Record unknown usage as unknown. Use shared HTTP clients, per-provider concurrency and per-user rate limits. Start with a 30s attempt and 120s run budget, tune from data. Retry at most once on transient capacity errors within remaining budget, honor Retry-After with jitter. Never retry invalid requests or credentials. One surviving answer is explicitly partial and requires consent to continue. Never present it as a contest.

Blind openings → symmetric critique of frozen prior evidence → revision → anonymized assessment of supported claims, assumptions, conflicts and unknowns → single structured recommendation. Treat all generated content as untrusted data. Only attach references from a real evidence record. Show qualitative uncertainty until calibrated. Disclose the editor if a participant synthesizes. Benchmark against the better single-model baseline on 50 representative prompts, randomized order and blinded reviewers. Measure preference, material errors, dissent retained, cost and latency. If extra rounds add no value, shorten them. Do not advertise superiority without evidence.

Add jobs, attempts, ordered battle events, feedback and usage reservations. Unique keys on battle and sequence, run and stage and slot and attempt, user and client request. Index owner plus created time plus ID for history. Keep pricing and model snapshots immutable. Move error text out of final_answer. Preserve usage independently from user-facing records under a documented retention policy. Expand tables first, backfill in batches, verify counts and ownership, switch readers, remove obsolete columns in a later release.

## Release calendar • IST • proposed gates

- [x] Dec 12 — source inventory, journey trace, gap priorities and release decision.
- [ ] Dec 13–15 — backend owner closes independent opening, session transport, safe errors and spending gates. Product owner freezes free pair-only scope.
- [ ] Dec 16–18 — frontend owner ships answer-first narrow and wide flows, recovery, accessible controls and working account preferences. Operations provisions isolated staging, SMTP and hard spend caps. Keep provider credentials out of public environments.
- [ ] Dec 19–21 — data owner upgrades a production-like copy. Worker restart, cancellation, duplicate admission and quota reconciliation pass. Defer credentialed provider tests until authorized.
  - [x] Dec 23 • PR #8 cancellation regression tests. From `backend`, `python -m pytest -q` passed 86 tests with 3 warnings. [Five worker cases](backend/tests/test_battle_cancellation.py) use SQLite and a fake provider. Cancellation before startup, during opening and during synthesis left 0, 2 and 9 request receipts respectively. A late error or stale worker cannot replace a cancelled result. Late cancellation preserves a completed answer.
  - [ ] Verify on PostgreSQL with competing workers and test restart recovery. Already admitted calls can finish and stay charged. Cancellation uses the existing failed status with a cancellation message. Live staging and provider behavior remain unverified.
- [ ] Dec 22–24 — AI owner runs blinded evaluation. Design validates real devices and motion. Product verifies policy wording and support ownership.
  - [x] Dec 24 • Free signup and first debate. [API journey](backend/tests/test_free_beta_journey.py) passed with captured mail, SQLite and simulated OpenRouter responses. Unverified creation was blocked. Two independent openings fed the critique, both final positions reached one synthesis, and replay emitted one final event. A second account could not read the history or stream. Deletion retained one slot and nine request receipts.
  - [x] Local checks on Dec 24 • `python -m pytest -q` passed 87 tests with 3 warnings. `npm run build` passed. A local jsdom smoke test connected the built UI to the in-process API and exercised signup, invalid code recovery, onboarding and a returning unverified user entering the arena. Both paths displayed the simulated verdict.
  - [ ] Verify delivery, mobile autofill, streaming in a real browser and answer quality on authorized zero-cost staging. Simulated responses do not establish provider reliability or latency.
- [ ] Dec 25–27 — QA uses simulated providers for volume testing. The original 100 live battles exceed the four-battles-per-24-hours limit. Keep live results separate. Proposed targets ≥98% successful under normal provider conditions, p95 first status under 2s, p95 final under 90s. Zero cross-account reads, duplicate charges or stranded jobs. Test failures separately.
  - [x] Dec 26 • Built the [isolated preview](frontend/preview/index.html) separately from the app. It mounts the existing prewritten cases without authentication, storage, prompt submission, live navigation or trial output. A persistent “Illustrative, not live model output” label distinguishes this from a live debate.
  - [x] Local Chromium 158 • [Browser check](frontend/preview/check.mjs) at 320, 390, 768 and 1280 CSS pixels observed only the HTML, JS and CSS files. Zero auth, backend, provider or analytics requests. All three examples switched both ways. Engineering changed from a modular monolith for one team to extracting one service for independent teams. Keyboard, 44 px button heights, narrow-screen reduced motion and automated axe checks passed. A separate emulated touch check passed. The regular home handoff and static login example also passed with network doubles.
  - [x] Dec 27 • **100/100 offline repetitions** of the same [verified journey](backend/tests/test_free_beta_journey.py) passed. Four independent batches used `python ../qa05/offline.py tests/test_free_beta_journey.py --count=25` from `backend` with pytest-repeat. Each run used fresh in-memory SQLite, captured mail and intercepted HTTP. Checks covered eight turns, one synthesis, saved answers, cross-account denial, duplicate submission and retained quota after deletion. This is regression evidence only. No live requests, shared-database load, provider latency or billing verification.
  - [x] Dec 27 • On [integrated main](https://github.com/Nickroy07/Sangram-Ai/commit/82890c496e8f75a42ed4f0af98a404ec2804801a) with the preview checks in this change, 15 frontend tests and both builds passed. Local Chromium 158 verified the Engineering switch in both directions, persistent disclosure, keyboard and emulated touch controls. At 320, 390, 768 and 1280 px there were no automated axe violations and only the three static resources were requested. A test copy containing an extra login page failed the strengthened check as expected.
  - [x] Dec 28 • Rebuilt [PR #14 at db4424c](https://github.com/Nickroy07/Sangram-Ai/commit/db4424cbad78cba28b1e05238fba08cf1c24725f) with `npm ci`. [Run 52047282996](https://github.com/Nickroy07/Sangram-Ai/actions/runs/52047282996) retained no downloadable artifact. The [local packaging revision](https://github.com/Nickroy07/Sangram-Ai/commit/0dbdb64a8a3c56130c6d023a51ae1a4814df66f3) produced identical HTML, CSS and JS bytes. The ZIP contains only those three files. Two builds gave the same SHA-256, and an independent ZIP reader verified all three entries against the original isolated build.
    - `sangram-preview-a91708e04a93.zip` • 57,892 bytes • SHA-256 `a91708e04a934a293967969e98f312cf45d5b266ad810b554e03b0ff94362db3`
    - Chromium 158 tested the extracted content at 320, 390, 768 and 1280 CSS pixels. Engineering changed from a modular monolith for one team to extracting one service for independent teams and back. The disclosure stayed visible. Keyboard, touch emulation, reduced motion and automated axe checks passed. Only the three local resources loaded, with no sign-in, payment, API, provider or analytics requests. An extra login page in a test copy prevented ZIP creation.
  - [x] Dec 29 • Verified the existing [abba081 review ZIP](https://github.com/Nickroy07/Sangram-Ai/actions/runs/52211661311) against the Dec 28 digest before testing it. At 320 × 568 CSS pixels with the root font doubled, Engineering text overflowed the clipped card even though the page width passed. The new check failed on that ZIP. Use the [reflow fix](https://github.com/Nickroy07/Sangram-Ai/commit/e0d53fcaf97efda9d79a12a32ef3d91a35c5e040) for further review.
    - `npm run package:preview` • `sangram-preview-0cbdabc5085a.zip` • 57,962 bytes • SHA-256 `0cbdabc5085a3abbd2785e6c76cee413d39a40f10e9cda9de252c3c942e4c994`. Three entries passed ZIP integrity checks. The JS bytes are unchanged.
    - Local Chromium 158 passed at 320 px with 100% and 200% text and at 390, 768 and 1280 px with normal text. Both assumptions in all three scenarios fit horizontally. The sticky disclosure left the first keyboard target visible. Engineering switched from modular monolith to extracting one service and back. Zero axe violations and only HTML, CSS and JS requests. No live prompts, auth, backend or analytics calls. These results cover synthetic examples only.
  - [x] Dec 30 • [PR #14](https://github.com/Nickroy07/Sangram-Ai/pull/14) merged on Dec 29. Reused the Dec 29 ZIP above. Its SHA-256 matches [main CI at 65ed2a7](https://github.com/Nickroy07/Sangram-Ai/actions/runs/52513437396). All three entries passed integrity checks. Ran main’s preview checker on the extracted files without rebuilding. Chromium 158 passed three touch emulations and two desktop configurations, including the Engineering switch and the disclosure. Only the three assets loaded, with zero axe violations.
  - [x] Dec 30 • [Incomplete answer handling](https://github.com/Nickroy07/Sangram-Ai/commit/114b6dced5ae38afa47565d796ec043ee3865745) • The [offline journey](backend/tests/test_free_beta_journey.py) reproduced a false completion on main when the ninth HTTP 200 response included text but [reported a token limit](https://learn.openrouter.ai/courses/first-request/read-the-response). With the fix, a normal stop yields one saved synthesis. Truncation instead produces failed history, a stream error without a final event and a rejected save. Both paths produced eight turns. Replaying the request and deleting the history left one admission and nine request receipts in each case. Mail was captured and HTTP intercepted. No inference, deployment or billing test.
  - [x] Dec 31 • [Failure replay fix](https://github.com/Nickroy07/Sangram-Ai/commit/00edccb2ee74acd3809d62d44858c1c2fb036632) on the incomplete-answer review branch. Three [offline regression cases](backend/tests/test_battle_failure_replay.py) failed before the change. A synthetic diagnostic in a failed row reached the API, and cancelled or interrupted runs advertised retry. All four replay cases now pass. Detail, history and SSE agree on safe failure text. Only the simulated transport interruption permits reconnect. Reading the result did not spend another slot. No historical data was rewritten. The offline backend suite passed 210 tests with three warnings, including the captured-mail signup and intercepted synthesis journey. Production configuration checks with dummy settings also passed.
  - [x] Dec 31 • Rechecked the Dec 29 ZIP against [branch CI](https://github.com/Nickroy07/Sangram-Ai/actions/runs/52670537656). Its hash and three entries matched. Chromium verified the Engineering switch, persistent disclosure, keyboard and touch emulation across five configurations with zero axe violations and no requests beyond HTML, JS and CSS. No rebuild or publication.
  - [ ] Check physical devices and screen readers. Local browser checks do not cover host-injected scripts or real provider behavior. No preview publication, DNS change or deployment was performed.
- [ ] Dec 28–30 — release immutable frontend assets and API/worker images to staging. Exact CORS allowlist, TLS, unbuffered SSE, migration job, encrypted backups, point-in-time recovery and restore drill. Proposed RPO 15 minutes and RTO 60 minutes. Roll back application images against compatible schema.
- [ ] Dec 31 — named release owner checks evidence, incident contacts and kill switches. Any open beta P0/P1 means example-only launch.
  - Dec 31 review • Live beta remains blocked. [Main](https://github.com/Nickroy07/Sangram-Ai/commit/65ed2a71e711c5cfb0593e9f15910aa62cb0fce3) does not yet include these backend fixes. [PR #29](https://github.com/Nickroy07/Sangram-Ai/pull/29) has conflicts and was excluded from this candidate. Confirm the final revision and repeat checks after integration. Owner sign-off, physical accessibility checks, approved staging mail delivery, live generation and independent billing evidence are outstanding. Keep the generation hold and recommend only the synthetic example for separate approval.
- [x] Jan 1 • **NO-GO for public prompts.** Evaluated [the review candidate](https://github.com/Nickroy07/Sangram-Ai/commit/5fbed1555dc2b86e52af70af1e7ec0d0086b77fa) separately from [main](https://github.com/Nickroy07/Sangram-Ai/commit/65ed2a71e711c5cfb0593e9f15910aa62cb0fce3). [PR #8](https://github.com/Nickroy07/Sangram-Ai/pull/8) is merged. [PR #29](https://github.com/Nickroy07/Sangram-Ai/pull/29) targets main and [PR #30](https://github.com/Nickroy07/Sangram-Ai/pull/30) targets deploy/atlas-free. Both had merge conflicts. Neither was included.
  - **Local browser journey** • After `npm ci`, [QA05](qa05/browser.sh) passed in Chromium 158 at 320, 390, 768, 1024 and 1440 px. Six fictional account journeys used captured mail, SQLite and intercepted model HTTP. Each double submission made one battle with eight turns, one synthesis, nine mock dispatches and a saved answer. Reload after a simulated 503 preserved the result. A quota 429 kept the draft without new dispatches. At 390 px both accounts were denied access to each other's battle. External requests from the full app were blocked. Mobile and Google sign-in used test doubles.
  - **Offline backend** • 212 tests passed with three deprecation warnings. The [API test](backend/tests/test_free_beta_journey.py) checked blind openings, critique inputs, one accepted synthesis and rejection of truncated output. Dummy production controls passed. These tests do not measure live quality, availability or billing.
  - **Privacy** • The [regression tests](backend/tests/test_errors.py) reproduced exception text in JSON logs with a synthetic prompt. Request handlers now log the error class and request ID without exception arguments. JSON and text formatters discard cached tracebacks. This covers the tested application paths. Infrastructure logs require separate review.
  - **Fallback only** • The Dec 29 ZIP above matched SHA-256 `0cbdabc5085a3abbd2785e6c76cee413d39a40f10e9cda9de252c3c942e4c994`. Verified the extracted bytes without rebuilding. All five preview checks passed, including the Engineering switch, persistent disclosure and 200% text on a narrow screen. Zero axe violations. Only three static assets loaded. No auth, API, provider or analytics requests.
  - **Before reconsidering** • Confirm both exact routes and terms, independent zero billing, approved staging delivery and live answer quality. Review the integrated revision and repeat the journey through HTTPS with real mail and physical phone and screen-reader checks. No live inference, deployment, DNS changes or publication occurred in this assessment. Keep the generation hold. Any preview publication requires separate approval.

External dependencies include provider credentials and quotas, mail sender and domain access, staging infrastructure, approved budget, retention decisions and operating support. Payments require separate commercial approval and sandbox reconciliation. No credentials belong in this report.

## Reproduce the isolated preview checks

From `frontend`, run `npm ci` and `npm run check:preview` with Chrome installed. This builds and checks the preview. Use `npm run build:preview` for the build alone. The fallback consists only of `preview/dist/`. The regular `npm run build` output includes the authenticated app and is unsuitable for this fallback.

Set `CHROME_BIN` to a local Chromium executable if needed. The check packages in memory, serves the extracted bytes to the browser through local request interception, and logs the SHA-256. It does not upload an artifact.

For a private review copy run `npm run package:preview`. Only a passing check writes a content-named ZIP under `frontend/preview/review/`. Verify its full digest against the matching check. Extract into an empty folder and run `python -m http.server 8080 --bind 127.0.0.1` there. Open [the local preview](http://127.0.0.1:8080/) on that computer. Keep the ZIP and ordinary app build separate. Publication requires owner approval.

## Inventory

Text retrieval is not runtime validation. Binary entries marked asset.

- `.gitignore`
- `PRODUCTION_DEPLOYMENT_GUIDE.md`
- `README.md`
- `backend/.env.example`
- `backend/Dockerfile`
- `backend/Makefile`
- `backend/README.md`
- `backend/alembic.ini`
- `backend/alembic/env.py`
- `backend/alembic/script.py.mako`
- `backend/alembic/versions/2026_10_23_1918-ea74b2adb24f_create_domain_tables.py`
- `backend/alembic/versions/2026_10_23_2132-9a9e8f18628d_add_email_changes.py`
- `backend/app/__init__.py`
- `backend/app/api/__init__.py`
- `backend/app/api/deps.py`
- `backend/app/api/v1/__init__.py`
- `backend/app/api/v1/auth.py`
- `backend/app/api/v1/battles.py`
- `backend/app/api/v1/billing.py`
- `backend/app/api/v1/health.py`
- `backend/app/api/v1/models.py`
- `backend/app/api/v1/router.py`
- `backend/app/api/v1/saved.py`
- `backend/app/api/v1/shares.py`
- `backend/app/api/v1/support.py`
- `backend/app/api/v1/users.py`
- `backend/app/core/__init__.py`
- `backend/app/core/config.py`
- `backend/app/core/errors.py`
- `backend/app/core/logging.py`
- `backend/app/core/middleware.py`
- `backend/app/core/security.py`
- `backend/app/db/__init__.py`
- `backend/app/db/auth_models.py`
- `backend/app/db/base.py`
- `backend/app/db/seed.py`
- `backend/app/db/session.py`
- `backend/app/interfaces/__init__.py`
- `backend/app/interfaces/auth.py`
- `backend/app/interfaces/battles.py`
- `backend/app/interfaces/billing.py`
- `backend/app/interfaces/model_gateway.py`
- `backend/app/main.py`
- `backend/app/proposals/__init__.py`
- `backend/app/proposals/entities.py`
- `backend/app/schemas/__init__.py`
- `backend/app/schemas/auth.py`
- `backend/app/schemas/battle.py`
- `backend/app/schemas/billing.py`
- `backend/app/schemas/common.py`
- `backend/app/schemas/model.py`
- `backend/app/schemas/saved.py`
- `backend/app/schemas/share.py`
- `backend/app/schemas/support.py`
- `backend/app/services/__init__.py`
- `backend/app/services/auth_service.py`
- `backend/app/services/battle_service.py`
- `backend/app/services/battle_stream_service.py`
- `backend/app/services/billing_service.py`
- `backend/app/services/common.py`
- `backend/app/services/email.py`
- `backend/app/services/model_gateway.py`
- `backend/app/services/saved_service.py`
- `backend/app/services/usage_service.py`
- `backend/app/services/user_service.py`
- `backend/docker-compose.yml`
- `backend/docs/API_CONVENTIONS.md`
- `backend/docs/ARCHITECTURE.md`
- `backend/docs/DEPLOYMENT.md`
- `backend/docs/DEVELOPER_HANDOFF.md`
- `backend/docs/DISCREPANCIES_AND_DECISIONS.md`
- `backend/docs/LOCAL_SETUP.md`
- `backend/docs/SHARED_INTERFACES.md`
- `backend/docs/openapi.yaml`
- `backend/pyproject.toml`
- `backend/requirements.txt`
- `backend/tests/__init__.py`
- `backend/tests/conftest.py`
- `backend/tests/test_auth.py`
- `backend/tests/test_auth_flows.py`
- `backend/tests/test_auth_google.py`
- `backend/tests/test_config.py`
- `backend/tests/test_cors.py`
- `backend/tests/test_errors.py`
- `backend/tests/test_gemini_integration.py`
- `backend/tests/test_health.py`
- `backend/tests/test_middleware.py`
- `backend/tests/test_openapi.py`
- `backend/tests/test_scaffold.py`
- `backend/tests/test_support_and_billing.py`
- `frontend/.env.example`
- `frontend/.smoke/bootstrap-flow.cjs`
- `frontend/.smoke/bootstrap.cjs`
- `frontend/.smoke/entry.jsx`
- `frontend/.smoke/flow.jsx`
- `frontend/.smoke/motion.py`
- `frontend/.smoke/studio.py`
- `frontend/docs/BACKEND_CONTRACT.md`
- `frontend/docs/CREDITS.md`
- `frontend/docs/STUDIO_REDESIGN.md`
- `frontend/index.html`
- `frontend/metadata.json`
- `frontend/neural-landing.html`
- `frontend/package-lock.json`
- `frontend/package.json`
- `frontend/public/.htaccess`
- `frontend/public/favicon.ico` • asset
- `frontend/public/favicon.png` • asset
- `frontend/public/favicon.svg`
- `frontend/public/media/sangram-hero-motion.mp4` • asset
- `frontend/public/media/sangram-hero-motion.webm` • asset
- `frontend/public/media/sangram-hero-poster-small.webp` • asset
- `frontend/public/media/sangram-hero-poster.webp` • asset
- `frontend/public/neural-landing.html`
- `frontend/public/robots.txt`
- `frontend/public/sangram-logo.png` • asset
- `frontend/public/sangram-official-logo.jpg` • asset
- `frontend/public/sitemap.xml`
- `frontend/src/App.css`
- `frontend/src/App.jsx`
- `frontend/src/components/ArchetypeCatalog.jsx`
- `frontend/src/components/Arena.jsx`
- `frontend/src/components/ArenaStudio.jsx`
- `frontend/src/components/CompletedDebate.jsx`
- `frontend/src/components/Config.jsx`
- `frontend/src/components/ErrorStates.jsx`
- `frontend/src/components/History.jsx`
- `frontend/src/components/Icons.jsx`
- `frontend/src/components/Landing.jsx`
- `frontend/src/components/Navbar.jsx`
- `frontend/src/components/Results.jsx`
- `frontend/src/components/StudioHeroMotion.jsx`
- `frontend/src/components/Timeline.jsx`
- `frontend/src/components/common/Badge.jsx`
- `frontend/src/components/common/Button.jsx`
- `frontend/src/components/common/Card.jsx`
- `frontend/src/components/common/EmptyState.jsx`
- `frontend/src/components/common/GoogleSignInButton.jsx`
- `frontend/src/components/common/Input.jsx`
- `frontend/src/components/common/Logo.jsx`
- `frontend/src/components/common/Modal.jsx`
- `frontend/src/components/common/Skeleton.jsx`
- `frontend/src/context/AuthContext.jsx`
- `frontend/src/context/ToastContext.jsx`
- `frontend/src/data/archetypes.js`
- `frontend/src/data/faqs.js`
- `frontend/src/data/mockBattles.js`
- `frontend/src/data/mockInvoices.js`
- `frontend/src/data/mockPlans.js`
- `frontend/src/data/mockUser.js`
- `frontend/src/data/models.js`
- `frontend/src/layouts/AuthLayout.jsx`
- `frontend/src/layouts/DashboardLayout.jsx`
- `frontend/src/layouts/PublicLayout.jsx`
- `frontend/src/main.jsx`
- `frontend/src/pages/NotFoundPage.jsx`
- `frontend/src/pages/app/AppModelsPage.jsx`
- `frontend/src/pages/app/ArenaNewPage.jsx`
- `frontend/src/pages/app/ArenaViewPage.jsx`
- `frontend/src/pages/app/BillingInvoicesPage.jsx`
- `frontend/src/pages/app/BillingManagePage.jsx`
- `frontend/src/pages/app/BillingPage.jsx`
- `frontend/src/pages/app/BillingUpgradePage.jsx`
- `frontend/src/pages/app/DashboardHome.jsx`
- `frontend/src/pages/app/HistoryPage.jsx`
- `frontend/src/pages/app/PreferencesSettings.jsx`
- `frontend/src/pages/app/ProfileSettings.jsx`
- `frontend/src/pages/app/SavedAnswersPage.jsx`
- `frontend/src/pages/app/SecuritySettings.jsx`
- `frontend/src/pages/app/UsagePage.jsx`
- `frontend/src/pages/app/WarRoomPage.jsx`
- `frontend/src/pages/auth/ForgotPasswordPage.jsx`
- `frontend/src/pages/auth/LoginPage.jsx`
- `frontend/src/pages/auth/LoginRootPage.jsx`
- `frontend/src/pages/auth/OnboardingPage.jsx`
- `frontend/src/pages/auth/ResetPasswordPage.jsx`
- `frontend/src/pages/auth/SignupPage.jsx`
- `frontend/src/pages/auth/VerifyEmailPage.jsx`
- `frontend/src/pages/checkout/CheckoutCancelledPage.jsx`
- `frontend/src/pages/checkout/CheckoutFailedPage.jsx`
- `frontend/src/pages/checkout/CheckoutPage.jsx`
- `frontend/src/pages/checkout/CheckoutSuccessPage.jsx`
- `frontend/src/pages/public/AboutPage.jsx`
- `frontend/src/pages/public/ContactPage.jsx`
- `frontend/src/pages/public/CookiePolicyPage.jsx`
- `frontend/src/pages/public/FaqPage.jsx`
- `frontend/src/pages/public/FeaturesPage.jsx`
- `frontend/src/pages/public/HomePage.jsx`
- `frontend/src/pages/public/HowItWorksPage.jsx`
- `frontend/src/pages/public/ModelsPage.jsx`
- `frontend/src/pages/public/PricingPage.jsx`
- `frontend/src/pages/public/PrivacyPage.jsx`
- `frontend/src/pages/public/RefundPolicyPage.jsx`
- `frontend/src/pages/public/TermsPage.jsx`
- `frontend/src/services/api.js`
- `frontend/src/services/apiClient.js`
- `frontend/src/services/battleService.js`
- `frontend/src/services/historyStore.js`
- `frontend/src/services/mock/mockAuthService.js`
- `frontend/src/services/mock/mockBattleService.js`
- `frontend/src/services/mock/mockBillingService.js`
- `frontend/src/services/mock/mockModelsService.js`
- `frontend/src/services/mock/mockSavedService.js`
- `frontend/src/services/mock/mockUserService.js`
- `frontend/src/services/shareLink.js`
- `frontend/src/services/streamRunner.js`
- `frontend/src/styles/auth.css`
- `frontend/src/styles/dashboard.css`
- `frontend/src/styles/global.css`
- `frontend/src/styles/studio.css`
- `frontend/vite.config.js`