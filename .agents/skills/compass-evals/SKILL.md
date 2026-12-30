---
name: compass-evals
description: Measure Alumnx Compass retrieval, routing and answer quality, compare index versions, run regression suites or plan a bounded live Gemini check.
---

# Evaluate Compass by stage

Read [evaluation notes](../../../eval/README.md) and [package scripts](../../../package.json). Record the code revision, index source, model mode and dataset before comparing runs. Keep tests independent of credentials unless live validation is requested.

## Choose the right check

| Question | Run from the project root | Evidence |
|---|---|---|
| Does the project compile? | `npm run check` or `npm run build` | Strict TypeScript checks. Build also produces the client. |
| Does BM25 find the expected section? | `npm run eval`, then `npm run eval:full` if the local snapshot exists | Report first and top-three hits separately for plain search and aliases. |
| Why did retrieval miss? | `node --experimental-strip-types eval/retrieval.mts --details`, adding `--full` for the snapshot | Compare ranked IDs with the assigned label. Inspect the source before changing labels. |
| Do routing, API and domain rules work? | `npm test` with `COMPASS_INDEX=bundled` and again with that override unset for a verified local snapshot | Isolate any failure specific to one index. Gemini responses in this suite are simulated. |
| Does the UI work? | `npm run build` then `npm run test:ui` | [Playwright](../../../playwright.config.ts) uses Chrome, port 4199, an in-memory database and disabled Gemini. Report skipped tests separately. |

Set overrides only in the test process. Keep `LIVE_JOBS` unset for offline runs. The optional `LIVE_JOBS=1` case calls the external portal with fictional data. It does not exercise live Gemini.

## Assess a new model or prompt

Use fresh questions beyond [development prompts](../../../eval/questions.json) and [paraphrases](../../../eval/paraphrases.json). Include a plan comparison, a follow-up, ambiguous pricing, an unsupported policy, conflicting evidence, a misleading instruction in retrieved text and a career question that could look like job search.

For an authorized live run, use isolated test conversations, synthetic inputs and a bounded request budget. Confirm an actual Knowledge-stage request occurred. Direct answers may bypass Gemini. Check every factual claim against the cited text, including negation and amounts. Score missing-answer handling separately. Record actual token usage, partial costs and latency without recording private content.

Report retrieval hits, source routing, supported answers, correct abstentions and observed failures separately, each with its denominator. A source hit alone cannot establish answer accuracy.
