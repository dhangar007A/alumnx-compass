# Evaluation and observability

Compass uses an offline retrieval benchmark, application tests and browser tests. The in-app dashboard measures behavior during use. These checks run without a hosted evaluation service.

## Reproduce the checks

From the [project root](../README.md), install dependencies with `npm ci`.

| Command | What it checks |
|---|---|
| `npm run eval` | Compare plain BM25 with BM25 plus aliases on the bundled notes. |
| `npm run eval:full` | Repeat on the optional local index after `npm run knowledge`. |
| `npm test` | Exercise domain logic, program answers, source routing, API isolation, retry behavior and simulated Gemini responses. |
| `npm run build` then `npm run test:ui` | Run browser checks in Google Chrome against a temporary database. The external job search check requires an explicit `LIVE_JOBS=1` and a configured MCP URL. |

For individual retrieval misses, run `node --experimental-strip-types eval/retrieval.mts --details`. Add `--full` to use the local index. Set `COMPASS_INDEX=bundled` when running the application tests to reproduce the default checkout even if you have local data.

## Retrieval results

Each of the [30 questions](questions.json) and [12 paraphrases](paraphrases.json) has one expected section ID and a short review note. Only the question goes to BM25. A hit means the assigned ID appeared at rank one or within the first three results. Both indexes contain 21 sections.

| Index | Configuration | First result | Within top three |
|---|---|---:|---:|
| Bundled notes | Plain BM25 | 30/42 | 38/42 |
| Bundled notes | BM25 with aliases | 31/42 | 39/42 |
| Local overview | Plain BM25 | 31/42 | 40/42 |
| Local overview | BM25 with aliases | 33/42 | 40/42 |

The application also uses explicit rules for common questions. On the bundled notes, the full router returned a citation to the assigned section for **42 of 42** prompts. For example, a question about teaching assistant hours can miss the schedule in lexical search. The schedule rule routes it directly.

These prompts informed development. They provide regression coverage and cannot predict performance on unseen questions. A separate test checks six answer facts, including program prices and Saturday hours. Other tests check missing policies, placement claims and whether a simulated model response with unsupported numbers is rejected. Answer quality and sentiment accuracy with a live model still need independent review.

## Runtime measurements

Use **Analytics** in the app to filter by date and conversation. The server stores metrics with saved turns in PostgreSQL or PGlite.

| Signal | Interpretation |
|---|---|
| Topic, activity and unanswered counts | Topics reflect the agent's routing. Unanswered counts include empty searches. |
| Median reply time | Server time spent generating a response and assessing any preceding turn. It excludes browser rendering, network transit to the browser and the final database write. |
| Human feedback | The user's selected rating for a reply. |
| AI sentiment | An optional estimate from an unrated reply's follow-up. Unclear reactions stay unknown. Explicit feedback takes precedence. |
| Model usage | Input, output and thinking tokens, grouped by model stage. A sentiment call is assigned to the answer it evaluates. |
| Cost | Estimate using configured model rates. Incomplete usage is labelled partial. Local rules and retrieval consume no model tokens. |

The CSV omits question text and profile details. Staff access requires a server token. This is application-level monitoring. It does not include distributed traces, alerting or infrastructure monitoring.
