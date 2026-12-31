# Evaluation and observability

Compass uses an offline retrieval benchmark, application tests and browser tests. The in-app dashboard measures behavior during use. These checks run without a hosted evaluation service.

## Reproduce the checks

From the [project root](../README.md), install dependencies with `npm ci`.

| Command | What it checks |
|---|---|
| `npm run verify` | Build, run Node and answer checks, then benchmark the bundled index. |
| `npm run eval:review` | Run the second set of 24 offline review questions against the active index. |
| `npm run eval:grounding` | Check 24 conversations covering source pages, subject changes, unknown terms and ambiguous follow-ups. |
| `npm run eval:jobs` | Compare the top three recommendations with the original fictional listing order and verify city and work-mode filters. |
| `npm run eval:quality` | Run 25 offline scenarios covering facts, citations, follow-ups, abstention and clarification. |
| `npm run eval` | Compare plain BM25 with BM25 plus aliases on the bundled notes. |
| `npm run eval:full` | Repeat on the optional local index after `npm run knowledge`. |
| `npm test` | Exercise domain logic, program answers, source routing, API isolation, retry behavior and simulated Gemini responses. |
| `npm run build` then `npm run test:ui` | Run browser checks in Google Chrome against a temporary database. The external job search check requires an explicit `LIVE_JOBS=1` and a configured MCP URL. |

For individual retrieval misses, run `node --experimental-strip-types eval/retrieval.mts --details`. Add `--full` to use the local index. Set `COMPASS_INDEX=bundled` when running the application tests to reproduce the default checkout even if you have local data.

### Optional live provider check

Only run `npm run eval:live` when you intend to use provider credits. It uses bundled notes, synthetic inputs and an in-memory database. It checks a cited answer, a duplicate turn, a positive reaction, an unsupported question and saved usage. Expect three model requests on a successful run. An evaluation failure can reflect model variability, so inspect which assertion failed before retrying. This is a smoke test and cannot estimate overall answer quality.

Use `npm run usage` with a compatible gateway to compare account totals before and after a run. Billing can round differently from local estimates. Keep test traffic separate from personal conversations.

## Retrieval results

Each of the [30 questions](questions.json) and [12 paraphrases](paraphrases.json) has one expected section ID and a short review note. Only the question goes to BM25. A hit means the assigned ID appeared at rank one or within the first three results. Both indexes contain 21 sections.

| Index | Configuration | First result | Within top three |
|---|---|---:|---:|
| Bundled notes | Plain BM25 | 32/42 | 42/42 |
| Bundled notes | BM25 with aliases | 35/42 | 42/42 |
| Local overview | Plain BM25 | 31/42 | 40/42 |
| Local overview | BM25 with aliases | 33/42 | 40/42 |

The application also uses explicit rules for common questions. On the bundled notes, the full router returned a citation to the assigned section for **42 of 42** prompts. The updated headings and notes cover teaching assistant support, the capstone project and common mistakes. These edits were informed by retrieval misses on this benchmark.

These prompts informed development. They provide regression coverage and cannot predict performance on unseen questions. A separate test checks six answer facts, including program prices and Saturday hours. Other tests check missing policies, placement claims and whether a simulated model response with unsupported numbers is rejected. Answer quality and sentiment accuracy with a live model still need independent review.

## Answer scenarios

The [scenario suite](quality.mts) scores the final reply in each conversation with Gemini disabled. Each of 15 answer cases needs all assigned source IDs and all expected fact patterns. Nine unsupported requests must receive a missing-answer response without citations. One ambiguous fee request must prompt for a program. The script exits unsuccessfully on any miss.

| Index | Before routing changes | After changes | Source checks | Fact checks | Abstentions | Clarifications |
|---|---:|---:|---:|---:|---:|---:|
| Bundled | 13/25 | 25/25 | 15/15 | 15/15 | 9/9 | 1/1 |
| Local | 14/25 | 25/25 | 15/15 | 15/15 | 9/9 | 1/1 |

The baseline used the same cases before edits to the local answer rules. The remaining columns describe the revised rules. The scenarios now serve as regression tests. Pattern checks verify selected facts only. They cannot validate every claim or measure general accuracy on new questions.

### Follow-up review

A second [set of 24 prompts](review.json) covered date and time questions, false premises, a pricing follow-up, career stories, specific weekly projects and missing information. The expectation for phone support was corrected against page 3 of the overview, and an explicit denial of guaranteed employment counts as a supported answer. The same corrected rubric was applied to the initial and revised versions.

| Index | Initial application at `1616238` | Revised routing | Source IDs | Selected facts | Abstentions | Clarifications |
|---|---:|---:|---:|---:|---:|---:|
| Bundled | 16/24 | 24/24 | 18/18 | 18/18 | 5/5 | 1/1 |
| Local | 14/24 | 24/24 | 18/18 | 18/18 | 5/5 | 1/1 |

The app was changed after the first pass. These are now regression examples. New questions are needed to estimate future performance. Gemini and remote job searches are disabled during these checks.

### Source pages and conversational context

The [grounding suite](grounding.json) checks 13 answers against their expected fact patterns, section IDs, nonempty source previews and page numbers. Eight cases require abstention, including payment schedules and mock interview counts. Three cases require clarification. The baseline used the same questions before the routing and note updates.

| Index | Baseline at `9f744d1` | Revised | Sources and pages | Facts | Abstentions | Clarifications |
|---|---:|---:|---:|---:|---:|---:|
| Bundled | 4/24 | 24/24 | 13/13 | 13/13 | 8/8 | 3/3 |
| Local | 6/24 | 24/24 | 13/13 | 13/13 | 8/8 | 3/3 |

The browser suite checks that an active week survives a reload and clears after a topic change. Separate unit and simulated-provider tests cover reversed claims, swapped entities, amounts, units, clipped quotations, extra sentences and usage accounting after rejection. The offline scenarios exercise the controller. Measuring live model quality requires separate unseen questions and human review.

## Job recommendations

The [job benchmark](jobs.mts) uses [five fictional profiles and 40 listings](jobs.json). Each case has eight rows in a fixed order, two explicit exclusions and three positions labelled useful before the baseline run. Positions start at 1. A useful listing targets the requested work, has substantial skill overlap and either meets the experience requirement or falls short by at most a year. This measures whether a role is worth reviewing, including close stretches. It does not establish eligibility.

The benchmark formats the rows as portal text, runs the actual parser and applies the chat filter to a stored shortlist. It compares the result against the same eligible rows in their original order. The score counts labelled jobs among the first three. The complete eligible set must match the expected IDs, so dropping a valid listing also fails the test.

| Target | Original fixture order | Compass at `dc29142` | Revised Compass |
|---|---:|---:|---:|
| Backend engineer | 1/3 | 2/3 | 3/3 |
| Frontend developer | 2/3 | 1/3 | 3/3 |
| Data analyst | 1/3 | 1/3 | 3/3 |
| Forward deployed engineer | 2/3 | 2/3 | 3/3 |
| DevOps engineer | 2/3 | 1/3 | 3/3 |
| **Useful recommendations** | **8/15** | **7/15** | **15/15** |

Both Compass versions retained all 30 eligible rows with zero filter violations. The developer-authored labels and examples informed the ranking rules. This is a regression benchmark with simulated input order. It cannot measure improvement over a live portal or predict hiring outcomes. Independent labels on unseen listings would be needed to estimate real-world relevance.

### Saved jobs and follow-ups

`npm test` checks that comparing two listings uses one profile, reverses the recommendation when the evidence changes and avoids a preference when the evidence ties or is insufficient. It checks curriculum coverage, visible positions, follow-up references and rejection of references outside the chat.

`npm run test:ui` uses fictional listings from separate searches for the comparison test. It checks the dialog at 1366, 390 and 320 pixels, edits the profile and verifies that comparison and “Show more” generate no API requests. It also checks the original posting link after filtering and asking about job 2. The browser test stubs chat responses. These checks exercise the interface independently of the optional live portal test.

## Release regression set

`npm run eval:release` runs [12 additional conversations](release.json) without Gemini or the portal. They cover mixed career intent, alternative wording, plan and week follow-ups, unsupported policies and pricing clarification. The baseline at `d2f0173` passed 10 of 12 in each index. A monthly payment question returned an unrelated passage, and “How much do I pay?” failed to ask for a plan. After the routing fixes, both indexes passed 12 of 12. These authored examples now serve as regressions. Reserve a separate sample for future independent assessment.

API tests separately check model opt-out, unrelated follow-ups, rejected evidence, replayed turn IDs, shared allowance exhaustion, owner-scoped deletion and contact details in edited profiles. The browser test verifies that deletion survives reload.

## Planner regression checks

`npm run eval:planner` covers [10 authored conversations](planner.json). Before tuning, both indexes passed 6 of 10 at revision `6b8adc9`. Misses concerned the additional plan fee, adjacent weeks and the weekly project. After routing changes both passed 10 of 10. These examples now serve as regressions. They cannot measure performance on unseen learner questions.

Domain tests cover fee boundaries and unsupported skills. The browser suite exercises a fictional saved job, a manual profile, a downloaded checklist, a budget conflict and a follow-up sent without the planner’s skill text. The in-memory browser server exempts repeated page and asset loads from throttling. API limits remain enabled.

## Learner scenario review

`npm run eval:learner` checks [16 additional conversations](learner.json). At `960ee9b`, both indexes passed 12 of 16. Failed cases involved GST after a fee question, employer vouchers, unspecified mock interview counts and an adjacent curriculum week. With the routing fixes both passed 16 of 16, including 10 sourced answers, five abstentions and one clarification. These examples were authored for this review and are now regression cases. They are not an independent estimate of real-world accuracy.

In a separate live check with synthetic inputs, the first generated computer vision answer failed evidence validation. The bundled note now separates stock screening from computer vision, and the generation prompt asks for complete verbatim sentences. The validator remained unchanged. A subsequent live run passed the cited answer, duplicate replay, sentiment and abstention checks. These two runs do not isolate which change helped or rule out model variability.

## Runtime measurements

Open **Analytics** and choose a conversation and time period. Day boundaries use the browser’s local time. The overview and export use the same selection. The activity chart shows at most the last seven days. The server stores observations with turns in PostgreSQL or PGlite.

| Signal | Definition |
|---|---|
| Requests and activity | Activity counts all saved turns. Requests exclude greetings and thanks. Clarifications remain requests and appear in a separate count. |
| Knowledge coverage | Cited answers divided by cited answers plus unanswered knowledge questions. Clarifications, greetings and job interactions are outside this denominator. A citation alone does not prove factual correctness. |
| BM25 | Both rates use recorded retrieval attempts. One counts attempts returning at least one candidate. The other counts attempts that led to a citation from that set. Rank 1 is the highest-ranked candidate. Direct answers bypass BM25. Use labelled offline examples to measure retrieval accuracy. |
| Empty searches | Searches returning no listings before filters divided by completed keyword and profile searches. |
| Empty filters | Filtered results with zero remaining listings divided by filtered turns with a nonempty initial pool. This includes filters sent in chat. Browser-only card filters create no turn. |
| Search failures | Failed keyword and profile searches divided by attempts, including failures. This includes unavailable configuration and unrecognized portal responses. |
| Reply ratings | Explicit ratings divided by requests. The positive share counts Happy among those ratings. Inferred sentiment applies only to unrated replies. |
| Helpful listings | Helpful votes divided by card votes. A vote belongs to one listing in one reply. Changing or clearing it updates the original reply. |
| Median and p95 | Server processing durations for timed replies, including concurrent assessment of a previous reply. The 95th percentile uses nearest rank. Browser rendering, browser transit and the final database write are excluded. |
| First result | Median elapsed time from the first request in the selected window to the first cited knowledge answer or nonempty job list per chat. Includes time between messages. The dashboard shows how many chats contributed a measured result. This measures delivery, not satisfaction. |
| Usage and cost | Each model attempt contributes input, response and thinking tokens. A sentiment attempt is attributed to the reply it assessed even after a human rating arrives. Missing usage can make estimates partial or unknown. |

An asterisk marks a rate with fewer than 10 observations or a p95 with fewer than 20 timings. These are display conventions. Missing denominators show no data. Older saved replies retain their original usage. Historical searches without a recorded operation are excluded from portal attempt rates. Historical turns without a retrieval record are excluded from BM25 rates.

**Reply traces** shows recorded outcomes, citation counts, stage timings and per-attempt usage. **Needs review** highlights missing results, model flags and negative human feedback. A rejected answer and a service error are both flags. Inspect the individual reason before drawing conclusions about availability. Later sentiment failures do not change the original answer outcome.

The CSV includes every turn under the selected conversation and dates, even while the review list is narrowed. The unanswered column identifies knowledge misses. The outcome column separates job and knowledge outcomes. Only the first qualifying result in each chat carries a first-result duration. The file omits chat titles, raw messages, profile details, source text, job links and internal IDs. Staff access requires a server token. This is application-level monitoring with no external tracing or alerting service.

The offline regression suite covers local midnight, timing samples, owner-scoped votes, simulated model attempts, staff redaction and a browser download compared with the dashboard. The browser fixture includes a thank-you, an unknown policy, an empty filter and a successful search. It should produce three requests, one unanswered knowledge question and one empty filter.
