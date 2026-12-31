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

The [ranker](src/domain/ranking.mts) checks URLs and removes duplicates. Keyword results keep the portal order. The controller applies supported [city names and aliases](src/domain/locations.mts) and work modes to the shortlist. Cities use OR within a query. City and work mode combine with AND. Follow-ups reuse the stored listings. Users decide whether to follow the original application link.

### Profile ranking

The controller compares the reviewed target with the listing title using [role families](src/domain/roles.mts). A direct match requires the same recognized family and evidence for at least half of a nonempty list of required skills. It ranks five groups in order.

1. Direct matches with no known experience shortfall. Missing experience stays explicitly unverified.
2. Direct matches that fall short by 1–12 months. These display as stretch roles with the exact gap.
3. Transferable or partial skill matches with no known experience shortfall.
4. Other stretch roles with some skill overlap and a known experience gap.
5. Listings with no confirmed skill overlap, including those with no listed requirements.

Within each group, skill coverage contributes up to 60 points, role agreement 25 and meeting a stated experience minimum 15. Ties favor more confirmed skills and finally the original order. Chat and job cards share the [explanation logic](src/domain/match.mts). The half-coverage and 12-month cutoffs are product choices. The employer’s stated minimum still applies. See the [offline comparison](eval/README.md#job-recommendations).

### Comparing saved jobs

[Saved jobs](src/web/SavedJobs.tsx) pairs two bookmarked listings with a single profile. The user can reuse a reviewed target role, skill list and experience or enter them manually. The [comparison](src/domain/comparison.mts) runs the same ranker on both listings in the browser, preserving the selected column order. It ignores earlier scores and excludes education. Closing the dialog discards edits. No new portal or model call is needed.

When the scores and ranking criteria tie, neither job has skill overlap, or either listing lacks skill requirements, Compass leaves the choice open. Otherwise it explains which role to review first. Unconfirmed skills are requirements absent from the profile. A [curriculum mapping](src/domain/curriculum.mts) links supported gaps to weekly activities on page 6 and flags gaps without a verified activity.

### Questions about visible results

The browser applies the current card filters and reveals up to three more results locally on “Show more”. For [listing questions](src/domain/listing.mts), it sends the source turn ID and ordered offsets of the displayed cards with the chat question. The server resolves these against the current chat and rejects invalid references. “Job 2” means the second visible card. Follow-ups default to the last referenced job while it remains visible, then to the first visible result.

The reply stores a reference to the original listing. The browser resolves the link from that turn. The server skips model generation, model assessment and portal calls for these questions. Keyword searches provide listing details only. Personalized skill gaps use the profile from the original search.

### Career planner

The [planner](src/web/Planner.tsx) runs in the browser. Its [practice goals](src/domain/path.mts) group selected topics from page 6. A saved job can supply the target requirements instead. Both paths reuse the job ranker's skill aliases and group unconfirmed skills by verified curriculum week. Unmapped requirements stay visible. The checklist and budget fields are temporary. The optional text export includes the goal, matched and open requirements, project progress and relevant source links.

The chat controller and comparison table share [fee constants](src/domain/plans.mts). The plan suggestion checks the entered budget and mock interview requirement. Adjacent-week questions use only the immediately preceding week. Follow-ups about upgrading require prior plan context.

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

[Allowance checks](src/server/allowance.mts) reserve a request before a model operation. A single PostgreSQL upsert enforces the UTC daily cap across sessions and restarts. It stores only the date, total reservations and sentiment count. A denied reservation or failed counter write keeps knowledge questions on the local path. Sentiment is optional and skips unrelated questions, navigation, job interactions and replies with explicit ratings. The last fifth of daily capacity is reserved for knowledge.

Rolling minute limits are process-local. The guest limit is six reservations, with sentiment excluded after four. The shared provider limit is 30 attempts, with sentiment excluded after 24. The guest limit resets with a new session. Request caps cannot enforce a monetary budget. Reservations can exceed actual calls when a subsequent check blocks transmission.

The server stores observations with each saved turn. For BM25 it records retrieval time, candidate count and the rank of the highest-ranked section cited. Job operations distinguish keyword and profile searches, local refinements and individual listing questions. Model attempts carry the model, stage, token counts, estimated cost, failure category and elapsed time when available. The follow-up sentiment call runs concurrently with the next reply and is charged to the preceding reply. Processing times for these stages can overlap.

The feedback endpoint updates the reply rating or a single job card in an owned turn. A second vote replaces the first. Removing a vote clears that card’s signal. An explicit reply rating supersedes inferred sentiment and preserves the cost of the original assessment.

The browser and staff API use the same [summary function](src/domain/report.mts). Staff receive counts, timings and identifiers without chat titles, questions, answers, listings, profile fields or source text. [Analytics](src/web/Analytics.tsx) applies a common conversation and date selection before computing outcomes and generating the CSV. Personal traces can reopen the original reply. Staff traces cannot. [Evaluation notes](eval/README.md#runtime-measurements) define each metric.
