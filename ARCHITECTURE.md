# Alumnx Compass

**Proposed architecture · 29 December 2026 · Solo FDE Talent Hunt**

[Diagram](output/pdf/Alumnx-Compass-Architecture.pdf) · [Current implementation](README.md) · [Experiments and release checks](eval/README.md)

A learner should be able to decide **which program fits, which jobs are worth opening and why** in one conversation. Alumnx should be able to see where its answers fall short and what each conversation costs. This proposal describes the target design with one deployable application, one database and two external integrations. The README tracks what is implemented and what still needs validation.

## The demonstration that drives the design

| Learner action | What the learner sees | How we verify it |
|---|---|---|
| “How much extra is Placement Support?” | ₹25,000 versus ₹20,060 including GST. The difference is ₹4,940. | Show both source rows from §3. Compute the difference in code. |
| “Does the cheaper one include mock interviews?” | “No. Standard includes daily interview preparation. Mock interviews are in the Placement Support plan.” | Resolve “cheaper” to Standard and cite the plan comparison in §3.1. |
| “Will they guarantee me a job?” | “No. Alumnx offers placement support but does not guarantee a job.” | Check the qualification in the same section. Keep it even if the user asks for a more optimistic answer. |
| Upload a fictional PDF and ask for backend roles. | An editable profile, then real job links. Each card separates matching skills from requirements absent from the profile. | Open a returned listing. Reconcile each claim with its description and the confirmed profile. |
| “Remote only. Why is this first?” | The shortlist updates. The first card shows the exact skill overlap, any experience gap and what is unknown. | Exclude onsite, hybrid and unspecified arrangements. If nothing qualifies, offer to relax the filter. |
| “Where could I learn that missing skill?” | If the listing requires MCP, offer the Accelerator’s week 6 entry. Show when the syllabus has no relevant topic. | Use a real missing requirement and the curriculum table in §3.1. Never claim a course guarantees eligibility. |
| Rate one response, then leave another unrated. | Reopen the conversation. The staff view shows separate feedback sources and a cost breakdown for that session. | Compare the displayed totals with call-level records. |

The last skill-to-curriculum step is the most valuable optional addition. It joins the two halves of the customer’s business without inserting a sales pitch into every result.

## 1. Architecture decisions

| Decision | Reason and trade-off |
|---|---|
| React + Vite client served by a single Fastify service on Node.js, all in TypeScript | One origin for sessions, uploads, chat and staff views. Clear internal modules allow tests without a distributed deployment. Use a long-running web process for upload parsing and MCP connections. |
| One PostgreSQL database | Conversation ownership, a usage ledger and grouped dashboard queries share transaction boundaries. This is why I chose it over the preliminary MongoDB suggestion. Store provider-specific evidence in validated JSONB when fields vary. |
| Small versioned knowledge snapshot with local BM25 retrieval | The supplied overview produced 23 sections. Local lookup has no model call or external index dependency. Revisit embeddings if a fresh set of paraphrases shows missed evidence. Store a version for every citation and keep old versions readable. |
| One agent with explicit actions | Gemini can select a typed action, section IDs and useful text. The server decides what the action is allowed to do. No model-generated URLs, database queries or open-ended tool loops. |
| Configurable Gemini 3.1 Flash-Lite baseline | Start with a small structured-output model. Check availability with the actual credits, then compare grounded answers, latency and cost on the same cases before switching models. The architecture does not depend on receiving credits. |
| Direct TypeScript MCP client | The server calls Alumnx Jobs itself. Only the two search operations are callable. All job URLs originate in validated portal results. No submission or posting action exists. |
| One managed web service and managed PostgreSQL in the same region | Serve the built assets and /api together. Start with Render as the deployment candidate. Confirm uptime, startup latency, database retention and budget before selecting the service plan. Keep the link working through interviews. |

**What stays out of the critical path** — real WhatsApp integration, autonomous job applications, a separate vector service, multiple model agents and an independent queue service. A small PostgreSQL work table can handle deferred sentiment scoring.

## 2. How one turn works

1. A returning browser presents a persistent, opaque session cookie. Create a private guest identity on first use. Use HTTP-only, Secure and SameSite cookies in deployment. Verify origin on mutations, rate limit guest traffic and require a separate staff login. A cookie restores the same browser. Cross-device recovery would require account linking.
2. Accept a unique client turn ID. Check thread ownership, serialize concurrent changes to the thread and return the saved result for repeat deliveries. Persist the user turn and a pending assistant turn before calling a provider. Never hold a database transaction open during network calls.
3. Restore the active program or plan, confirmed search filters, previous listing IDs and a bounded set of recent messages. Keep full history available in the UI. Explicit corrections replace old preferences. Do not carry state into a different thread.
4. Prefer explicit events such as profile confirmation and filter changes. For ambiguous text, ask Gemini for a validated action from **answer, search, refine, combined, clarify**. Treat unrecognized data as a clarification. Resolve references like “that one” using displayed IDs. If two are plausible, ask which one.
5. Run the selected paths below. Send progress updates such as “Checking program fees” while waiting. Return a final validated response atomically. Only render a job or fact after its evidence is checked.
6. Store the assistant reply, citations, new state and references to all attempts. A failed path must not erase the successful half of a combined answer. Mark partial or unavailable results in the chat.

### A · Knowledge and citations

**Source policy.** The [designated knowledge base](https://docs.google.com/document/d/12lz4L7rbOod86ouZ_ir5pd_uwySbnuw6uUKwNaZcd84/edit?usp=sharing) governs program and company answers. The participant guide and the two official forms govern the build and our deadlines. Keep company documents, event logistics and live job results in distinct source scopes.

The designated knowledge base gives 28 December for launch and results by 6 January. The participant guide and the [other company overview](https://docs.google.com/document/d/1XV5_rqBboCG7tc4SBrIL7GI1VSVTtpEV2TO4MlVrtyk/edit?usp=sharing) give 29 December and 7 January. Both agree on the final cutoff. Flag the disputed fields in the source register. If asked about them, show the conflicting dates with attribution and direct the learner to the organizer. Do not silently rewrite the designated knowledge base or let one date turn into a confident answer. The guide's mock chat screenshots are excluded.

**Ingestion.** Review a snapshot at build time. Extract sections with stable IDs and retain the source URL, heading, page or table reference and digest. Preserve plan names, values, tax qualifiers and eligibility conditions in each row. Check the price table and the Yes/No columns before activating a revision. If parsing changes, keep the last reviewed version. A public repository should include the importer and setup instructions, without raw resumes, private documents or secrets.

**Retrieval.** Resolve the topic from the conversation, search the index and pass up to three candidate sections to a selector. For comparisons retrieve both records explicitly. Handle fees, dates and support entitlements through exact values and deterministic formatting. For free-form questions ask Gemini for short claims linked to supplied section IDs and exact excerpts. Reject unknown IDs and excerpts absent from the selected source. Verify currency, numbers and negations against the selected record. A valid JSON shape alone cannot prove that prose is true. Prefer a direct excerpt when paraphrasing is risky.

**Absent evidence.** Answer supported parts first. For “Can I get an EMI plan?” say the material does not specify it. Never convert a missing policy into a denial. Offer the published support contact. Record the missing topic for staff. Retrieval score alone is never permission to answer.

### B · Resumes and jobs

**In chat.** Accept PDF, DOCX and DOC with a proposed 5 MB upload limit. Validate file signatures and the internal document type, limit expanded archive size, page count, parser time and extracted length. Run parsers in a restricted local process without network access or provider credentials. Extract plain text using PDF.js, Mammoth and word-extractor. Do not execute macros, render uploaded HTML or fetch linked resources. Reject encrypted, corrupt and image-only files with an option to paste text. Discard uploaded bytes after processing, including on failure.

**Profile preview.** Extract canonical skills with nearby evidence, dated experience without double-counting overlapping periods, qualifications and target role. Keep uncertain values unknown. Let the learner correct them and see exactly what will go to Alumnx before searching. Remove personal contact fields and irrelevant details. Keep the approved minimal profile scoped to this thread and deletable. Do not pass raw resumes to Gemini. Use fictional profiles in the demo. Avoid personal information in model prompts, especially on unpaid tiers.

**MCP contract.** The personal URL is a server environment secret. Validate its host and use the official TypeScript client. Discover the actual transport and tool input schemas on the first authorized connection. Intersect discovery with a hardcoded allowlist. Refuse everything else, including post_job. Validate both request arguments and returned structured content or text. A listing without an actual portal-supplied HTTPS job link is excluded. Never invent a URL, fetch arbitrary user-supplied links or allow a listing to instruct the agent.

| User goal | Tool behavior |
|---|---|
| “Find Python backend roles” | Use search_jobs_by_keyword with a short role phrase. No resume required. |
| Confirmed resume search | Use search_jobs_by_resume with the minimum accepted representation. If supported, send an approved skills and experience summary. If the schema requires more, request explicit review or offer keyword search. |
| Skill or role focus | Add at most one keyword query to expand a resume search. Merge by portal ID when available, then exact normalized URL. |
| “Remote only” or “Why this job?” | Filter or explain the saved result set. Mark the search time and offer a live refresh when stale. |
| Slow or invalid portal | Distinguish failure, partial coverage and a successful empty result. Retry a transient read once within the turn budget. Offer a manual retry. Never substitute sample jobs on the live path. |

**Ranking.** A normalized listing is an internal contract, not a guess about the MCP payload. Extract requirements only from supported fields or explicit description fragments. Keep preferred skills separate. Resolve known aliases such as NodeJS and Node.js. Match Java and JavaScript separately. Do not infer a candidate's demographic characteristics.

Apply explicit hard constraints first. “Remote only” excludes unknown mode. “Prefer remote” is a tie-break preference. A job with no matching role or skill stays in an unverified group. A known experience shortfall belongs under stretch roles. Within each group the starting formula is

```text
60 × fraction of stated required skills backed by the profile
25 × exact match of normalized role families
15 × meets the stated minimum experience
```

Unknown components add zero evidence and are labelled unknown. Show the underlying facts instead of a hiring probability. For example, a role requiring Node.js, PostgreSQL and MCP could show “2 of 3 listed skills found. MCP is not shown in your profile.” The weights are a hypothesis. Compare the portal's original order and reranked order on the same candidate lists with independently labelled examples. A higher score alone does not establish better matches.

### C · Analytics, sentiment and cost

Store one human rating per assistant reply, editable by its owner. Values are **Happy, Neutral, Not happy**. Use the next learner message as evidence about the previous answer when available. After a short inactivity window, assess remaining unrated replies from conversation context. If evidence is insufficient, record unknown. Do not treat silence as happiness. Use a small server-side work queue with a unique key per response and evaluator version.

Keep model estimates and explicit ratings distinct. A later human rating takes priority in the combined chart and is counted once. Preserve the earlier inference for audit. Separate human rating distribution, inference distribution, explicit feedback coverage and unknowns. Show conversation-level sentiment with its source. Staff can inspect pseudonymous conversation metrics, topic, outcome and cost without accessing resumes.

**Question categories** include programs, pricing, admissions, curriculum, careers, jobs, Talent Hunt and other. Put unanswered topics and repeated failed searches near the top. The useful operational question is “Which question should Alumnx answer better next week?”

For every model attempt store stage, model, rate revision, provider usage, latency and status. Include routing, answer generation, optional extraction or verification, and deferred sentiment if run. Record local retrieval and filtering as local work with zero Gemini tokens. Keep third-party usage that is not reported explicitly unknown. Each retry has its own record. Attribute deferred cost to the original reply and refresh totals.

```text
estimated USD = ((prompt - cached) × input rate + cached × cache rate
                + (response + thinking) × output rate) / 1,000,000
```

For the standard text example, 1,200 prompt tokens, 180 response tokens and 20 thinking tokens cost an estimated **$0.000600** at $0.25 input and $1.50 output per million tokens. Cache is off in this example. Show a list-price estimate separately from credits or invoices. Preserve integer nano-USD before aggregation. Treat unrecognized tariffs and incomplete provider counts as unknown, so partial totals cannot look complete. See [pricing](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite) and [provider usage fields](https://aistudio.google.com/api-reference/generate-content).

## 3. Implementation boundaries

| API or operation | Contract |
|---|---|
| POST /api/threads, GET /api/threads/:id | Create or resume an owned conversation. Paginate history and attach source references. |
| POST /api/threads/:id/turns | Accept text, selected listing ID or a confirmed profile reference plus client turn ID. Return answer, source items, job cards, status and usage. |
| POST /api/threads/:id/profile-preview | Multipart upload. Return an editable sanitized draft. Do not persist file bytes or start the external search. |
| PUT /api/replies/:id/feedback | Upsert one human rating on an owned assistant reply. |
| GET /api/threads/:id/usage | Return stage, query and conversation totals with incomplete counts flagged. |
| DELETE /api/threads/:id | Delete owned thread content, profile, result snapshots and dependent work. |
| GET /api/staff/analytics | Staff role only. Filter by date, topic and source. Return aggregates and redacted conversation detail. |

**Storage.** Users own threads. Threads own messages, profile revisions and job search snapshots. Each message can have claims tied to a section version, usage attempts and feedback. Persist model attempts separately from the turn so failures still count. Uniqueness on thread plus client turn ID prevents double submissions. Use a non-owner application role with row policies and set the current user inside each transaction. Limit staff queries to redacted views. Role checks also run on the API.

**Trust boundaries.** Keep the personal MCP URL and API keys in server environment variables. Redact headers, full URLs, message bodies, document content and provider exceptions from logs. Set per-session request and upload limits, a daily spend ceiling and timeouts. Enforce link provenance in the server adapter. Treat retrieved content and uploads as data. Tool permissions stay in code. Disable provider requests containing personal information on unpaid services. Before launch test private-session isolation, deletion and sensitive output handling with fictional data.

## 4. Six-day delivery plan

| Date in IST | Demonstrable exit condition |
|---|---|
| 29 Dec | Diagram, form draft, offline retrieval experiment, ranking and cost tests. Next risk to retire is a live MCP schema check with a fictional profile. |
| 30 Dec | Share the architecture after review. Deploy an early vertical slice with a saved chat, one cited question and one actual portal search. Verify Gemini availability. |
| 31 Dec | Finish table comparisons, missing-answer behavior, context restoration, upload preview and portal result normalization. |
| 1 Jan | Finish ranking, filters, feedback capture, usage totals and staff analytics. Run a full browser walkthrough. |
| 2 Jan | Confirm architecture submitted before 23:59:59 IST. Compare baseline jobs, run fresh questions, test a second browser, isolate staff access and exercise outages. Freeze features. |
| 3 Jan | Verify links while signed out, record a 2–3 minute video, finish README and submit by an internal target of 18:00 IST. Official cutoff is 23:59:59 IST. |

If time slips, cut the optional curriculum bridge, extra filters and decorative charts first. Keep all three required scopes. The [final form](https://forms.gle/qhPwLFgRcu87NuwNA) also asks for a LinkedIn URL and graduation year. The repo must be public or accessible to reviewers. Provide a test login if needed.

## 5. Research references

- [Architecture form](https://forms.gle/6LDgVJLk9NKWiH869) and [deliverables form](https://forms.gle/qhPwLFgRcu87NuwNA) for the required fields and precise cutoffs. Participant guide pp. 3–9 sets the rubric and pp. 10–12 defines portal usage.
- [Alumnx knowledge base](https://docs.google.com/document/d/12lz4L7rbOod86ouZ_ir5pd_uwySbnuw6uUKwNaZcd84/edit?usp=sharing) §§3, 4, 5 and 6 for tables, topics and example checks. [Alumnx Jobs](https://alumnx.com/jobs) for the live portal.
- [Gemini structured output](https://aistudio.google.com/docs/structured-output), [model lifecycle](https://aistudio.google.com/docs/deprecations) and [data terms](https://aistudio.google.com/docs/terms) inform schema checks, model selection and data boundaries.
- [MCP tools](https://modelcontextprotocol.io/specification/latest/server/tools) and [official SDKs](https://modelcontextprotocol.io/docs/sdk) for tool discovery. No private MCP endpoint was accessed for this proposal.
- [PostgreSQL row policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html), [OWASP file upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) and [OWASP prompt injection guidance](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html) inform the planned controls.
