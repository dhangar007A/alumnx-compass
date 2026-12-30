# Alumnx Compass architecture

Compass helps learners compare training options and find relevant openings in one chat. The main design decision is to keep program facts and live job listings separate. A program answer cites a section of the Alumnx overview. A job card uses a listing returned by Alumnx Jobs.

![Request flow from chat through program retrieval and job search to feedback and analytics](output/pdf/Alumnx-Compass-Architecture.png)

[PDF diagram](output/pdf/Alumnx-Compass-Architecture.pdf) · [Setup](README.md) · [Evaluation](eval/README.md)

## A conversation from start to finish

The React client sends a question, a conversation ID and a unique turn ID to Fastify. The server scopes queries to a browser cookie, reloads the conversation and checks the turn ID before doing external work. A repeated ID returns the stored conversation. A per-chat lock prevents overlapping writes within the process.

If a reply is lost, the client checks saved history for both IDs before offering a manual retry. Retrying reuses those IDs and the reviewed profile, if any. The pending request stays in memory only. Editing the draft, changing chats or reloading clears it. A new question gets a fresh turn ID.

The [conversation agent](src/server/agent.mts) resolves references such as “the cheaper one” and keeps the active program or previous search available for follow-ups. It can answer a question, ask for a search keyword or call the job service. The browser receives the answer and its supporting sources or ranked listings.

### Program questions

1. The server loads [21 short notes](src/server/overview.mts) or a locally generated index. The [indexer](eval/snapshot.py) groups source paragraphs by section and rebuilds the fee and plan tables with their labels.
2. Reviewed plan facts supply prices, benefits and the placement disclaimer. Compass calculates the fee difference from the two published amounts. An unsupported payment schedule or interview count gets a specific uncertainty response.
3. The controller records the relevant plan, requested detail and any single [curriculum week](src/domain/curriculum.mts) on the saved turn. “What do we build that week?” uses the preceding week. A topic change clears this reference. An ambiguous question prompts for clarification.
4. For open questions, [BM25](src/domain/retrieval.mts) selects up to three sections. Direct Gemini calls can use recent context. Managed gateways receive the current question and selected public notes, with no raw indexed documents or chat history in the knowledge request.
5. The [evidence check](src/domain/evidence.mts) pairs each generated sentence with a quote in order. It checks section IDs and quote text, allows limited wording changes, and requires verbatim sentences for numbers and recognized qualifications. This conservative check can reject valid paraphrases and cannot prove relevance or meaning in every case.
6. When Gemini is disabled, the server can show a matching passage with its source. When a model answer fails evidence checks, the server flags the question as unanswered and preserves the usage for that attempt. A model or transport error gives a separate retry message.

The [knowledge prompt](src/server/agent.mts) limits the model to the supplied sections. The TypeScript controller selects authorized actions. Gemini has no direct access to the database, resume parser or MCP tools. A separate sentiment prompt only classifies reactions to earlier unrated replies.

### Jobs and resume review

The browser sends an upload to `POST /api/preview`. A separate Node worker parses text under a time limit and heap cap. The server returns an editable profile and discards file bytes. The worker shares the host operating system. For untrusted uploads at scale, isolate parsing in a separate service.

Users can also enter skills manually. Confirming the profile sends selected fields to Alumnx Jobs. The [MCP client](src/server/jobs.mts) permits two read-only searches, `search_jobs_by_keyword` and `search_jobs_by_resume`. The personal connection URL stays on the server.

The [profile parser](src/domain/profile.mts) recognizes common skill aliases and checks context for ambiguous words such as Go. It skips common denials and learning goals. The experience preview shows a matched duration or explains when it counted distinct months from dated employment. That supporting text stays out of search requests and chat history. The [experience parser](src/domain/experience.mts) compares requirements in whole months, preserves the original listing text for display and leaves unclear requirements unknown.

Work-mode filters support alternatives and exclusions. “Remote or hybrid” keeps both modes. Following that with “exclude remote” keeps only hybrid roles. A mode filter excludes unspecified listings. Conflicting filters prompt the user to choose a mode. “All modes” keeps the city filter and “show all jobs” clears both.

The [ranker](src/domain/ranking.mts) checks URLs and removes duplicates. Keyword results keep the portal order. For a reviewed profile, the ranker groups listings as relevant, stretch or unverified, then scores skill overlap (up to 60 points), role (25) and experience (15) within each group. The point total determines display order within a group. The match explanation shows the three point contributions. A remote-only filter excludes listings with unknown work mode. The controller extracts supported [city names and aliases](src/domain/locations.mts) from the query and applies them to the returned shortlist. Cities use OR within a query. City and work mode combine with AND. Follow-ups reuse the stored shortlist until cleared or replaced. Users decide whether to follow the original application link.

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

[Gemini configuration](src/server/gemini.mts) binds a dedicated key to a server-configured HTTPS gateway. The two stages share a 30-request rolling minute limit per process with automatic retries disabled. A gateway can enforce a lower allowance across clients. Reply limits are 1,100 tokens for knowledge and 256 for sentiment. Oversize requests are rejected before transmission.

The browser can opt out of Gemini per message through its saved setting. Exclude opted-out turns from future model context and sentiment assessment. A managed gateway can log submitted text. Avoid sensitive data even with the built-in screening.

The server records the topic, unanswered flag and processing time per saved turn. Model attempts carry their stage, model, token counts and estimated cost. A follow-up can supply evidence about an unrated answer. An explicit rating takes precedence in the dashboard. [Diagnostics](src/domain/report.mts) distinguish missing evidence, empty job searches, portal outages and failed AI checks. A later sentiment error leaves the original answer status unchanged.

[Analytics](src/web/Analytics.tsx) aggregates the selected conversations and dates, computes median reply processing time and exports a CSV without message text. The staff endpoint omits questions, answers, profile data and resume files. [Evaluation notes](eval/README.md) describe the offline checks and what the metrics can tell us.
