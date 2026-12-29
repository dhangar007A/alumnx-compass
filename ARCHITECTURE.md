# Alumnx Compass architecture

Compass helps learners compare training options and find relevant openings in one chat. The main design decision is to keep program facts and live job listings separate. A program answer cites a section of the Alumnx overview. A job card uses a listing returned by Alumnx Jobs.

![Request flow from chat through program retrieval and job search to feedback and analytics](output/pdf/Alumnx-Compass-Architecture.png)

[PDF diagram](output/pdf/Alumnx-Compass-Architecture.pdf) · [Setup](README.md) · [Evaluation](eval/README.md)

## A conversation from start to finish

The React client sends a question, a conversation ID and a unique turn ID to Fastify. The server scopes queries to a browser cookie, reloads the conversation and checks the turn ID before doing external work. A repeated ID returns the stored conversation. A per-chat lock prevents overlapping writes within the process.

The [conversation agent](src/server/agent.mts) resolves references such as “the cheaper one” and keeps the active program or previous search available for follow-ups. It can answer a question, ask for a search keyword or call the job service. The browser receives the answer and its supporting sources or ranked listings.

### Program questions

1. The server loads [21 short notes](src/server/overview.mts) or a locally generated index. The [indexer](eval/snapshot.py) groups source paragraphs by section and rebuilds the fee and plan tables with their labels.
2. Explicit rules handle common questions about fees, schedules, eligibility and placement promises. For example, the two Accelerator plans cost ₹20,060 and ₹25,000 including GST. The comparison shows a ₹4,940 difference.
3. For open questions, [BM25](src/domain/retrieval.mts) selects up to three relevant sections. With Gemini enabled, the model receives the question, selected sections and limited recent context. The server checks the response schema, source identifiers, quoted passages and numbers. These checks cannot establish that every claim follows from the evidence.
4. Without a usable model answer, the agent looks for a matching passage. If support is insufficient, it flags the question as unanswered. Source previews show the original page and a summary or supporting excerpt.

### Jobs and resume review

The browser sends an upload to `POST /api/preview`. A separate Node worker parses text under a time limit and heap cap. The server returns an editable profile and discards file bytes. The worker shares the host operating system. For untrusted uploads at scale, isolate parsing in a separate service.

Users can also enter skills manually. Confirming the profile sends selected fields to Alumnx Jobs. The [MCP client](src/server/jobs.mts) permits two read-only searches, `search_jobs_by_keyword` and `search_jobs_by_resume`. The personal connection URL stays on the server.

The [ranker](src/domain/ranking.mts) checks URLs, removes duplicates, applies required filters and compares role, skills and experience. A remote-only filter excludes listings with unknown work mode. Listings show evidence of overlap and requirements missing from the reviewed profile. Users decide whether to follow the original application link.

## State and service boundaries

| Endpoint | Responsibility |
|---|---|
| `GET /api/health` | Check database connectivity without creating a guest session. |
| `GET /api/threads` | Load owned conversations, saved links and integration availability. |
| `POST /api/turns` | Process a question or reviewed profile and persist the reply. |
| `POST /api/preview` | Parse a resume without initiating a search. |
| `PUT /api/bookmarks` | Save or remove a listing from a conversation the user owns. |
| `PUT /api/feedback` | Set or update the rating for an owned reply. |
| `DELETE /api/threads/:id` | Delete a conversation and remove bookmarks that lost their last listing. |
| `GET /api/staff` | Return selected analytics fields across sessions with a valid staff token. |

[Fastify](src/server/app.mts) serves the compiled UI and API on one origin. Local runs use PGlite. Setting `DATABASE_URL` selects PostgreSQL. The server stores ordered turns in JSONB and bookmarks in a separate table. Full search results used for follow-up filtering stay server-side.

A random HTTP-only cookie links a guest to their data for 60 days. The server checks ownership on each conversation operation. Cookie expiry alone does not delete stored rows. Each conversation supports up to 100 turns. Multiple service replicas would require database-level concurrency control.

## Measurement

The server records the topic, unanswered flag and processing time per saved turn. Model attempts carry their stage, model, token counts and estimated cost. A follow-up can supply evidence about an unrated answer. An explicit rating takes precedence in the dashboard.

[Analytics](src/web/Analytics.tsx) aggregates the selected conversations and dates, computes median reply processing time and exports a CSV without message text. The staff endpoint omits questions, answers, profile data and resume files. [Evaluation notes](eval/README.md) describe the offline checks and what the metrics can tell us.
