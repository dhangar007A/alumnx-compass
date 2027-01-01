# Alumnx Compass

[![Compass checks](https://github.com/dhangar007A/alumnx-compass/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/dhangar007A/alumnx-compass/actions/workflows/verify.yml)

**Compare training plans, check a job against your skills, and decide what to practice next.** Alumnx Compass is an independent project that connects answers about Alumnx programs to their source pages and explains job recommendations using the requirements in each listing.

[Run locally](#run-locally) · [Try the walkthrough](#try-the-walkthrough) · [Architecture](ARCHITECTURE.md) · [System diagram (PDF)](output/pdf/Alumnx-Compass-Architecture.pdf) · [Evaluation](eval/README.md)

![Compass home screen with program exploration, job search, resume review and a learning path alongside recent chats](docs/compass.png)

## Run locally

Use **Node.js 22.12 or later in the 22.x series** and npm. The bundled program guide, plan comparison and practice goals work without an API key or account.

```sh
git clone https://github.com/dhangar007A/alumnx-compass.git
cd alumnx-compass
npm ci
npm run dev
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). The dev command builds the React client and starts Fastify. Restart after edits. PGlite saves local data under `private/postgres`. Run one instance per local database.

## Try the walkthrough

### 1. Find a plan within budget

Choose **Explore programs** and ask **“Does the cheaper one include mock interviews?”** Compass compares the two Accelerator plans. The ₹20,060 plan excludes mock interviews. The ₹25,000 plan includes them, a difference of ₹4,940 including GST. Open the sources under the answer to check the figures.

- Choose **Compare side by side** with a ₹22,000 budget and mock interviews required. Neither plan meets both conditions.
- Close the comparison and ask **“How many mock interviews do I get?”** The guide lists the benefit but gives no count. Compass should say so.

### 2. Turn a skill gap into a practice plan

Open **Career planner** in the sidebar or choose **Build my learning path** on the home screen. Select **Build a RAG assistant** and enter `LLM, embeddings`. Check which skills remain, open the suggested projects on page 6 of the guide and download the checklist before closing the planner. The checklist stays in memory while the dialog is open.

In chat, ask **“Which week covers MCP?”** followed by **“What do we build that week?”** Compass should keep the Week 6 context. Press **Ctrl+K** to find an earlier question or answer.

### 3. Compare two openings

[Connect Alumnx Jobs](#configure-integrations) for live searches. Choose **Find jobs** and search for Python to try a keyword search. For a personalized shortlist, start a new chat with a fictional profile.

1. Choose **Review my resume** and manually enter a backend engineer profile with two years of experience in Python, SQL, FastAPI and Docker. Review the fields before confirming the search.
2. Open **Why this match?** to see which skills overlap and where the experience requirement differs. Try **“remote or hybrid”**. If at least two jobs remain, ask **“Tell me about job 2”**. The number follows the filtered list.
3. Bookmark two roles. In **Saved jobs**, select both and choose **Compare**. Change the experience in the comparison to see how the recommendation changes without modifying either chat.

| Compare program fees | Inspect a job match | Compare saved jobs |
| :--- | :--- | :--- |
| ![A follow-up answer explains the fee difference and cites two program sources](docs/plan-chat.png) | ![An API Developer listing shows three matching skills and a six-month experience gap](docs/job-match.png) | ![Two saved engineering roles compared against the same skills and experience](docs/job-comparison.png) |

The job screenshots use fictional listings and profiles. A match describes overlap with stated requirements. It cannot predict hiring outcomes.

## How Compass makes decisions

| Request | What happens |
| --- | --- |
| Program facts | Reviewed rules handle prices, benefits and common follow-ups. BM25 with aliases retrieves up to three of 21 short notes for open questions. This small index runs in memory without an embedding service or vector database. |
| Optional Gemini answer | The server checks generated sentences against quotes from the retrieved sections. If the evidence check fails, Compass flags the question as unanswered. With Gemini disabled, it can show a relevant passage directly. |
| Job search | The TypeScript controller calls `search_jobs_by_keyword` or `search_jobs_by_resume` through MCP. Filters reuse up to 15 returned listings. Saved-job comparisons run locally against one profile. |
| Feedback and diagnostics | Open **Analytics → Reply traces → Needs review** to inspect missing results, negative feedback and flagged model attempts. Expand a trace to see timing, sources and estimated usage, then jump back to the reply. |

See the [architecture and data flow](ARCHITECTURE.md) for the prompt design, tool boundaries, evidence checks and retry behavior.

## Evaluation

| Offline check | Result on the bundled setup |
| --- | --- |
| [Answer scenarios](eval/quality.mts) | 111 of 111 passed across six suites, including follow-ups, missing information and clarification. |
| [Program retrieval](eval/README.md#retrieval-results) | The expected section ranked first for 35 of 42 questions and appeared in the top three for all 42. |
| [Job ranking](eval/jobs.mts) | Across five fictional profiles, the original top three included 8 relevant listings out of 15. Compass ranked 15 relevant listings in those 15 spots. |

These examples informed development. The results measure regressions on known cases. Accuracy on new questions and relevance on live listings still need independent evaluation.

```sh
npm run verify
npm run test:ui
```

`verify` builds the app and runs the Node tests and offline benchmarks. The browser suite uses Google Chrome, port 4199 and a temporary database. The [CI workflow](.github/workflows/verify.yml) runs both on pushes to main and pull requests. See the [evaluation guide](eval/README.md) for the scoring rules, live checks and [metric definitions](eval/README.md#runtime-measurements).

## Configure integrations

Copy [`.env.example`](.env.example) to `.env` if you do not have one. Set only the variables you need and restart the service. Keep all credentials on the server.

| Variable | Purpose |
|---|---|
| `ALUMNX_MCP_URL` | Personal HTTPS connection URL from [Alumnx Jobs](https://alumnx.com/jobs) → Connect through MCP. Enables keyword and reviewed-profile searches. |
| `GEMINI_API_KEY` | Direct Gemini credential. Leave empty when using a managed gateway. Without a configured provider, Compass uses local answers. |
| `GEMINI_MODEL` | Choose `gemini-3.1-flash-lite` (default) or `gemini-3.5-flash-lite`. Each has its own cost estimate. |
| `GEMINI_BASE_URL`, `GEMINI_KEY_ENV` | Optional managed gateway. Set the HTTPS origin and the name of the environment variable containing its dedicated key. Incomplete gateway settings disable model calls. |
| `DATABASE_URL` | PostgreSQL connection string for a persistent external database. |
| `COMPASS_AI_DAILY_CALLS` | App-wide request reservations per UTC day, default 100. Set to 0 to keep answers local. Job search uses a separate provider. |
| `STAFF_TOKEN` | Optional long random secret for the cross-session analytics view. By default the dashboard covers the current browser only. |
| `HOST`, `PORT` | Default to `127.0.0.1` and `4173`. |

<details>
<summary>Configure a managed Gemini gateway and control spending</summary>

Set `GEMINI_KEY_ENV=GEMINI_PROJECT_KEY` and place the gateway key in `GEMINI_PROJECT_KEY`. Use the trusted HTTPS origin supplied with that key for `GEMINI_BASE_URL`. Leave `GEMINI_API_KEY` empty and restart. The gateway can log request contents.

Ask “How is computer vision used?” and open the token counter under the response to inspect the model, usage and estimated cost. **Chat options** lets you turn off Gemini answers and sentiment checks for subsequent messages in this browser. Explicit job searches still use Alumnx Jobs.

Each guest session can make up to six model requests per rolling minute. Sentiment checks on short reactions can use up to a fifth of the daily reservations. Staff analytics includes reservations for deleted chats. Set a spending limit with the provider. For compatible gateways, `npm run usage` reads `GET /v1/usage` to check account totals, which may include traffic outside Compass.

</details>

<details>
<summary>Build an optional local knowledge index</summary>

For a more detailed index, export the [Alumnx overview](https://docs.google.com/document/d/12lz4L7rbOod86ouZ_ir5pd_uwySbnuw6uUKwNaZcd84/edit?usp=sharing) as `Copy of Alumnx-AI-Labs-Overview.pdf` in the project root. The indexer expects the original 17-page layout. Check the headings and pricing table in `eval/snapshot.py` if the document changes.

```sh
python -m pip install PyMuPDF
npm run knowledge
```

Restart the app. The server prefers `private/knowledge.json` when present. An optional `private/faq.json` can supply instance-specific answers. Only include information safe for users to read. Set `COMPASS_INDEX=bundled` to force the built-in summaries. Source previews are short summaries with page references to the original overview.

</details>

## Data handling

- Compass links chats to a 60-day browser cookie. Clearing it leaves the records on the server. Use **Chat options → Delete all chats** before clearing cookies to remove your chats, profiles, votes and bookmarks. Deleting one chat keeps listings bookmarked if another chat references them.
- Upload a PDF, DOC or DOCX up to 5 MB or enter a profile manually. The server parses uploads in memory in a child process with time and heap limits. It discards the file after parsing. The reviewed profile and listings are stored in the chat. Use a fictional resume for demos.
- Alumnx receives the keyword or confirmed profile. Users open the original links to apply themselves.
- Direct Gemini requests may include recent context. Managed gateway answers use the current question and selected public notes. Eligible sentiment checks send the prior answer and the reaction. The application skips likely sensitive text on this path, but detection is imperfect. The analytics export omits message text, files and profile details. Costs use configured list prices and may be partial.

## Hosting

Run a single Node service with child processes enabled, HTTPS and persistent PostgreSQL. Supply `PORT`, `DATABASE_URL` and provider credentials through the host. The hosted command binds to `0.0.0.0` and skips `.env`.

| Stage | Command |
| --- | --- |
| Build | `npm ci --include=dev && npm run build` |
| Start | `npm run start:hosted` |
| Health check | `GET /api/health` |

With the app running, use `npm run check:release -- http://127.0.0.1:4173` in a second terminal or substitute the deployed HTTPS origin. This read-only check verifies database health, client assets and a fresh guest session without spending model credits.

Compass serializes chat updates within one process and limits each chat to 100 turns. Review the [hosting checklist](docs/hosting.md) for deployment, access controls and rollback.
