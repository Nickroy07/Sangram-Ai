# Sangram Studio frontend

The redesign borrows a prompt-first hierarchy from [ChatGPT](https://chatgpt.com/) and the direct, task-oriented entry point of [Perplexity](https://www.perplexity.ai/). Sangram keeps its own central idea: two model perspectives, visible disagreement, and one synthesis.

- **Public homepage and entry:** Interactive, illustrative examples replace the external hero video. Lightweight SVG paths show two arguments converging. The preview does not call a model. Motion is brief and respects `prefers-reduced-motion`, following [W3C guidance on animation from interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html).
- **Workspace:** Question-first composer, editable examples, keyboard submission, accessible labels, optional context, and two distinct model selectors. Signed-out visitors return to the requested workspace route after sign-in. The sidebar and results show clear navigation, progress, and save controls.
- **Scope:** No backend files, endpoint contracts, provider keys, dependencies, or billing changes. The previous standalone template stays untouched.

## Verify

From `frontend/`, run `npm ci`, `npm run build`, then `npm run preview -- --port 4173`.

The browser smoke test needs Python Playwright and Chromium. Install those separately if unavailable (`python -m pip install playwright`, `python -m playwright install chromium`). Then run `python .smoke/studio.py`. Set `CHROMIUM_PATH` for a custom browser binary and `SANGRAM_SCREENSHOTS_DIR` to save screenshots elsewhere.

The test uses intercepted API responses, including a fixture SSE stream. It validates the UI without contacting providers or changing data. Before production deployment, verify real sign-in and one live debate with your own configured providers.

## Cinematic homepage follow-up

The public homepage uses a licensed, self-hosted motion layer with a static poster fallback. Video only loads on wider screens when motion is allowed and data-saving mode is off. The short clip plays once and offers pause, resume and replay. See [credits](CREDITS.md). Verify with `python .smoke/motion.py` against the preview server.

## Decision Lab

Each illustrative demo holds the question and the two viewpoints constant while letting visitors switch a scenario assumption. The highlighted argument and recommendation change together, and the rationale explains why. Cases are authored examples, clearly labeled as such. “Try this question” puts the sample question and selected constraint in the signed-in composer as editable text; no request is made until the user starts a debate. The browser smoke test checks keyboard activation, announced recommendation changes, preserved focus, and the context handoff.

## Live debate navigation

New rounds are followed automatically until the viewer selects a round manually or turns off Follow live. The live-round indicator keeps updating without changing the round they are reading. Follow live jumps back to the current round. No streaming API contract changed.
