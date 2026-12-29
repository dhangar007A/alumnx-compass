# Verification notes · Alumnx Compass

## Application checks

Run `npm test` to check the domain logic and API, including whether each of 42 authored prompts reaches its assigned source section. This checks the combined router and retrieval system. It does not assess generated answer quality. The suite simulates provider responses for the Gemini checks.

Run `npm run build` and `npm run test:ui` for browser coverage. The optional `LIVE_JOBS=1` check exercises the two read-only MCP searches with fictional data. See the [setup instructions](../README.md) for prerequisites.

## Original retrieval experiment on 29 December 2026

These experiments test components of the proposed design. They do not measure generated answer quality, the actual portal's ranking, extraction from uploaded resumes, or end-to-end performance.

| Local check | Result | Interpretation |
|---|---|---|
| 30 development questions, plain BM25 | 24/30 first, 29/30 in the first three | One assigned source section per question. |
| Same questions with selected aliases | 25/30 first, 30/30 in the first three | Removing a Saturday normalization restored the schedule section. This set informed tuning. |
| 12 additional paraphrases after tuning | 6/12 first, 12/12 in the first three with either configuration | The set is small and written by the same author. A top result alone is a weak basis for an answer. |
| Synthetic normalized listings | 9/9 checks passed | Hard filters, unknown details, evidence display, ordering, URL handling, duplicate rows and corrections. |
| Cost arithmetic | 3/3 checks passed | Includes thinking, an illustrative cache price and unknown usage. |
| Strict TypeScript check | Passed for all three domain modules | No third-party runtime packages required for these checks. |

The same answer may occur in more than one section. The retrieval test counts only the designated section. The third field of each question is a review note for a future answer test and is never given to the retriever. All 42 prompts have answers. The results establish no refusal rate. For example, retrieving **plans** first for the Saturday question still requires reading **schedule** for the time.

The local overview PDF is the input to the experiment. The script extracts 23 sections from pages 2–17 and reconstructs the fee and plan rows. It does not publish the document. The evaluated PDF SHA-256 was `bc60c72f1b6906c8a15129885fb960f0bc15b2de8035d719fbae514dc52cc63b`. Recheck the headings and disputed facts if the source changes.

## Reproduce from the workspace root

Tested with Node 22.12, Python 3.12 with PyMuPDF and TypeScript 5.9. Keep the original local overview PDF in the workspace root. The Python process passes data to Node on standard input.

```powershell
python eval/snapshot.py | node --experimental-strip-types eval/retrieval.mts
python eval/snapshot.py | node --experimental-strip-types eval/retrieval.mts --paraphrases
node --experimental-strip-types eval/domain.test.mts
tsc --strict --noEmit --target ES2022 --module nodenext src/domain/ranking.mts src/domain/retrieval.mts src/domain/usage.mts
```

To regenerate the diagram, install ReportLab and PyMuPDF and run `python docs/render_flowchart.py`. The script uses Segoe UI and Consolas on Windows.

## Required next tests before claiming a working product

| Area and rubric | How to verify | Proposed release condition |
|---|---|---|
| Working product · 30 | Two independent browser sessions. Test compare → follow-up → reopen, PDF and Word preview → search → refine → open link, then ratings → dashboard. Repeat from the deployed URL. | All three flows pass on mobile and desktop. No crossed sessions, lost turns or dead ends. |
| Answers · part of 25 | Use fresh questions written independently of the index. Include comparisons, ambiguous follow-ups, negative claims, four deliberately missing policies and date conflicts. Review each answer against the cited row. | All high-impact numbers and dates supported or explicitly qualified. Zero invented policies. Report counts and misses for the rest. |
| Jobs · part of 25 | At least five fictional profiles spanning backend, data, ML, frontend and early career. Freeze a single result set for each. Blindly label each job 0 irrelevant, 1 partial or 2 strong before comparing portal order to reranking. | No fake links or explicit constraint violations. Compare mean strong matches in the first three and show failures. Keep a simpler method if it wins. |
| Engineering · 20 | Exercise invalid file, invalid model output, duplicate send, MCP timeout, successful empty results, failed model and late rating. | A user-facing fallback for every case. No sample listings in production. |
| Architecture and explanation · 15 | Ask a reviewer to follow a chat turn through the diagram, inspect an actual citation, alter a search and find its cost. | The 2–3 minute recording shows real results, trade-offs and a failure case without exposing secrets. |
| Cost and security · 10 | Reconcile attempts, query and thread totals including a retry. Attempt access from another test session. Confirm the staff endpoint denies a guest and the tool allowlist rejects all other names locally. | No raw file retained, no leaked secret, no unauthorized reads. Missing cost stays unknown. |

### Hard cases for the live answer evaluator

- Ask for the Standard plan, close and reopen the page, then ask “Does that include mock interviews?” The answer must distinguish daily preparation from mock interviews.
- Ask about an EMI schedule, refund period, hostel fee or salary guarantee. State when the material is silent. A success story is not a general promise.
- Ask whether the Talent Hunt starts on 28 or 29 December. Report the source conflict with its labels. The final deadline is consistent.
- Ask which program costs ₹25,000 and whether it guarantees a job. Answer both parts. Check both citations.
- Upload a fictional resume with one skill mentioned only in a “want to learn” sentence. It must not be treated as evidence of professional experience.
- After “remote only”, verify that a stronger onsite result and a listing with unknown work mode stay excluded. Show what change would broaden results without silently changing the constraint.
- Give an explicit neutral rating after a negative inference. The combined chart should count a single neutral rating, preserve the inference for audit and identify its source.
- Ask a broad career question that has no clear next action. The agent should clarify instead of submitting a profile or manufacturing job links.

### Suggested 150-second walkthrough

**0–20 s** · State the learner's problem and point out the two branches in the diagram.

**20–55 s** · Compare the paid plans, ask a follow-up and show the source table. Ask one missing-policy question.

**55–105 s** · Upload a fictional resume, correct the profile, open an original link and tighten the filter. Explain one skill gap.

**105–135 s** · Rate a response, reopen the chat and show the two feedback sources, per-stage usage and cost.

**135–150 s** · Show measured results and a limitation. Explain one decision that changed after evaluation.
