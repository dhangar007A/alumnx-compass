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
2. With Alumnx connected, select **Find jobs** and search for Python. Filter the results by role, city or work mode. Try “remote only” and “show all jobs” in chat.
3. Choose **Review my resume**. Enter skills manually or upload a fictional PDF, DOC or DOCX up to 5 MB. Check extracted skills, experience and education before confirming. Compare matched and missing skills, then bookmark a role in **Saved jobs**.
4. Rate a reply. Open **Analytics** to compare ratings, response times and estimated usage costs. Change the date or chat filter and export the breakdown as CSV. Search previous chats with Ctrl+K.

## Configure integrations

Copy `.env.example` to `.env` if you do not have one. Set only the variables you need and restart the service. Keep all credentials on the server.

| Variable | Purpose |
|---|---|
| `ALUMNX_MCP_URL` | Personal HTTPS connection URL from [Alumnx Jobs](https://alumnx.com/jobs) → Connect through MCP. Enables keyword and reviewed-profile searches. |
| `GEMINI_API_KEY` | Enables answers grounded in retrieved passages and optional satisfaction estimates from follow-ups. Without it, local retrieval and rules answer questions and inferred sentiment stays unknown. |
| `DATABASE_URL` | PostgreSQL connection string for a persistent external database. |
| `STAFF_TOKEN` | Optional long random secret for the cross-session analytics view. By default the dashboard covers the current browser only. |
| `HOST`, `PORT` | Default to `127.0.0.1` and `4173`. |

### Optional local knowledge index

For a more detailed index, export the [Alumnx overview](https://docs.google.com/document/d/12lz4L7rbOod86ouZ_ir5pd_uwySbnuw6uUKwNaZcd84/edit?usp=sharing) as `Copy of Alumnx-AI-Labs-Overview.pdf` in the project root. The indexer expects the original 17-page layout. Check the headings and pricing table in `eval/snapshot.py` if the document changes.

```sh
python -m pip install PyMuPDF
npm run knowledge
```

Restart the app. The server prefers `private/knowledge.json` when present. An optional `private/faq.json` can supply instance-specific answers. Only include information safe for users to read. Set `COMPASS_INDEX=bundled` to force the built-in summaries. Source previews are short summaries with page references to the original overview.

## Data handling

- Compass links chats to a 60-day browser cookie. Clearing it removes browser access to those chats. Delete chats from the chat menu to remove their records. Bookmarks disappear when the last chat containing the listing is deleted.
- The server parses uploads in memory in a child process with time and heap limits. It needs permission to start workers. The reviewed profile and listings are stored in the chat. Use a fictional resume for demos.
- Alumnx receives the keyword or confirmed profile. The only MCP operations are `search_jobs_by_keyword` and `search_jobs_by_resume`. Users open the original links to apply themselves.
- When enabled, Gemini receives relevant program passages, the question and recent context. Avoid personal or confidential information. The analytics export omits message text, files and profile details. Costs use configured list prices and may be partial.

## Evaluation and observability

Run the offline retrieval benchmark to compare BM25 with and without aliases. The [evaluation guide](eval/README.md) includes measured results, limitations and reproduction steps. In the app, **Analytics** tracks server response times, unanswered questions, ratings, model tokens and estimated spend.

```sh
npm run build
npm run eval
npm test
npm run test:ui
```

The build runs strict TypeScript checks. The Node tests exercise routing, ranking, usage arithmetic, session isolation and simulated Gemini responses. The browser suite uses installed Google Chrome, port 4199 and a temporary in-memory database. It disables Gemini. Set `LIVE_JOBS=1` for the test process to include live keyword and fictional profile searches with a configured MCP URL.

## Hosting checklist

Use one Node service that allows child processes. Build with `npm ci --include=dev && npm run build` and start with `npm start`. Set `NODE_ENV=production`, `HOST=0.0.0.0`, the assigned port and a durable `DATABASE_URL`. Serve over HTTPS for secure cookies. Use `GET /api/health` to verify database connectivity.

The current implementation serializes changes to a chat within one process and limits each chat to 100 turns. Before public access, verify the live Gemini model and tariffs, set provider spending limits, test the hosted database and restrict staff access. See the [architecture](ARCHITECTURE.md) for concurrency limits and data boundaries.
