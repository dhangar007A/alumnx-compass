# Alumnx Compass

Alumnx Compass is an independent personal project for learners comparing Alumnx programs and searching for jobs. Ask a question, check the supporting source, then use a reviewed skills profile to find openings and save a shortlist.

![Compass home screen with chat history, program guidance, job search and resume review](docs/compass.png)

[Architecture](ARCHITECTURE.md) · [System diagram](output/pdf/Alumnx-Compass-Architecture.pdf) · [Evaluation and observability](eval/README.md)

## Run locally

Use Node.js 22.12 or a later 22.x release and npm. A clean checkout includes 21 short program notes. No account, source PDF or API key is required for local program questions.

```sh
npm ci
npm run dev
```

Open [Compass on port 4173](http://127.0.0.1:4173). The dev command type-checks, builds the React client and starts Fastify. Restart after edits. Chat data persists under `private/postgres` using PGlite. Run one instance per local database.

## Try a conversation

1. Choose **Explore programs**, then ask “Does the cheaper one include mock interviews?” Open a source to check the answer. Ask about a refund policy to see how Compass handles gaps.
2. With Alumnx connected, select **Find jobs** and search for Python. Try “remote or hybrid”, then “exclude remote jobs” to keep only hybrid results. Try “only in Bangalore” to narrow the shortlist by city. “Show all jobs” clears the filters. These filters reuse up to 15 listings. A city or work mode must be stated in the listing.
3. Choose **Review my resume**. Enter skills manually or upload a fictional PDF, DOC or DOCX up to 5 MB. Confirm your target role, skills, experience and education. Use the match filters to explore direct matches, stretch roles and transferable skills. Open **Why this match?** to check the experience gap and scoring, then bookmark a role in **Saved jobs**.
4. Filter the cards and ask “Tell me about job 2” or choose **Ask about this job**. Try “Which skills am I missing?” and “Where can I learn those skills?” on a profile search. “Show more” reveals up to three more matching cards from the same results.
5. Open **Saved jobs** and select two roles, even from different searches. Choose **Compare**, review or enter one profile, then select **Compare these jobs**. Check the side-by-side requirements and any relevant activities from page 6. Try **Edit profile** to see how another year of experience changes the comparison. These edits stay in the dialog and leave the original chats unchanged.
6. Rate a reply and mark a job card helpful or unhelpful. Open **Analytics** to compare knowledge coverage, job searches, feedback, response times and estimated usage costs. Select a date range or chat and export the breakdown as CSV.
   Under **Reply traces**, select **Needs review** to find missing results, negative feedback and flagged model attempts. Expand a trace and choose **Open reply in chat** to inspect your original conversation.
7. Ask “Which week covers MCP?” and then “What do we build that week?” Expand the source to check the weekly project on page 6. Ask “How many mock interviews do I get?” to see how Compass handles a benefit without a published count.

## Plan a learning path

Press Ctrl+K to search chat titles, questions and answers. Select a matching excerpt to jump to the reply. Unsent messages stay in memory when switching chats and disappear on reload. Escape returns keyboard focus to the control that opened a dialog.

Choose **Build my learning path** on the welcome screen or **Career planner** in the sidebar. Pick a practice goal or a saved job and review your skills. The planner counts matches with the target skill list. It cannot evaluate proficiency, eligibility or hiring odds.

For a quick example, choose **Build a RAG assistant** and enter “LLM, embeddings”. Check the remaining activities against page 6. Tick off completed projects and download the checklist before leaving the dialog. Asking about a week sends just the displayed week question to chat. The planner keeps your edits and checklist in memory while the dialog is open.

Use **Compare plans** to check the two Accelerator fees, benefits and referral conditions. Try a ₹22,000 limit with mock interviews required. Neither plan meets both constraints. Personalised AI Mentorship is a separate program.

## Configure integrations

Copy `.env.example` to `.env` if you do not have one. Set only the variables you need and restart the service. Keep all credentials on the server.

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

### Managed Gemini access

For a custom gateway, place its key in a dedicated server variable such as `GEMINI_PROJECT_KEY`. Set `GEMINI_KEY_ENV=GEMINI_PROJECT_KEY` and `GEMINI_BASE_URL` to the trusted origin supplied with that key. Set the supported model and restart. The gateway receives requests and can log their contents. Keep personal and confidential material out of chat.

Choose **How is computer vision used?** to exercise an open question. Open the token counter under the response to inspect the model, usage and cost. A fee comparison can run entirely locally. In **Chat options**, turn Gemini off to disable model answers and sentiment checks for subsequent messages in this browser. Explicit job searches still use Alumnx Jobs.

For gateways implementing `GET /v1/usage`, `npm run usage` reports numeric account totals. The dashboard shows estimates from saved conversations. The gateway can also count tests and requests outside Compass.

Compass uses a shared daily request counter and a six-request rolling minute limit per guest session. Only short reactions are eligible for sentiment checks, with up to a fifth of daily reservations available to them. Staff analytics shows the app-wide count, including reservations for deleted chats. Prices and token counts vary by request, so configure an independent spending limit at the provider.

### Optional local knowledge index

For a more detailed index, export the [Alumnx overview](https://docs.google.com/document/d/12lz4L7rbOod86ouZ_ir5pd_uwySbnuw6uUKwNaZcd84/edit?usp=sharing) as `Copy of Alumnx-AI-Labs-Overview.pdf` in the project root. The indexer expects the original 17-page layout. Check the headings and pricing table in `eval/snapshot.py` if the document changes.

```sh
python -m pip install PyMuPDF
npm run knowledge
```

Restart the app. The server prefers `private/knowledge.json` when present. An optional `private/faq.json` can supply instance-specific answers. Only include information safe for users to read. Set `COMPASS_INDEX=bundled` to force the built-in summaries. Source previews are short summaries with page references to the original overview.

## Data handling

- Compass links chats to a 60-day browser cookie. Clearing it leaves the records on the server. Use **Chat options → Delete all chats** before clearing cookies to remove your chats, profiles, votes and bookmarks. Deleting one chat keeps listings bookmarked if another chat references them.
- The server parses uploads in memory in a child process with time and heap limits. It needs permission to start workers. The reviewed profile and listings are stored in the chat. Use a fictional resume for demos.
- Alumnx receives the keyword or confirmed profile. The only MCP operations are `search_jobs_by_keyword` and `search_jobs_by_resume`. Users open the original links to apply themselves.
- Direct Gemini requests may include recent context. Managed gateway answers use the current question and selected public notes. Eligible sentiment checks send the prior answer and the reaction. The application skips likely sensitive text on this path, but detection is imperfect. The analytics export omits message text, files and profile details. Costs use configured list prices and may be partial.

## Evaluation and observability

Run the offline retrieval benchmark to compare BM25 with and without aliases. The [evaluation guide](eval/README.md) includes measured results, limitations and reproduction steps. In the app, **Analytics** shows which replies cited a source, how often a search returned no listings and how much time and estimated Gemini spend each reply used. Citation counts alone cannot establish correctness. The [metric definitions](eval/README.md#runtime-measurements) explain sample sizes, the treatment of historical data and the limits of these estimates.

```sh
npm run verify
npm run test:ui
npm run check:release -- http://127.0.0.1:4173
```

The [GitHub Actions workflow](.github/workflows/verify.yml) runs verification and browser tests for pull requests and pushes to main. Verification includes TypeScript, a client build, Node tests, answer scenarios and offline retrieval and job benchmarks. Tests use simulated Gemini responses and fictional profiles. The browser suite uses installed Google Chrome, port 4199 and an in-memory database. Set `LIVE_JOBS=1` only for an intentional live portal check. The separate release probe needs a running server and makes read-only requests.

## Hosting checklist

Use one Node service that allows child processes. Build with `npm ci --include=dev && npm run build` and start with `npm run start:hosted`. Supply `PORT`, a durable PostgreSQL `DATABASE_URL` and any provider credentials through the host. This command sets production mode, binds to `0.0.0.0` and rejects missing database settings or incomplete provider configuration. It does not load `.env`. Serve over HTTPS for secure cookies. Use `GET /api/health` to verify database connectivity.

The current implementation serializes changes to a chat within one process and limits each chat to 100 turns. Before public access, verify the live Gemini model and tariffs, set provider spending limits, test the hosted database and restrict staff access. Follow the [release checklist](docs/hosting.md) for verification and rollback. See the [architecture](ARCHITECTURE.md) for concurrency limits and data boundaries.
