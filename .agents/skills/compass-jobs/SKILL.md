---
name: compass-jobs
description: Implement or review Alumnx Compass resume extraction, editable profiles, read-only Alumnx Jobs MCP searches, job filters and evidence-based ranking.
---

# Search and explain Alumnx jobs

Trace [Jobs.tsx](../../../src/web/Jobs.tsx), the preview and turn endpoints in [app.mts](../../../src/server/app.mts), then [jobs.mts](../../../src/server/jobs.mts). Keep the TypeScript controller in charge of search. Never expose the personal MCP URL to the browser, logs or model.

## Protect the profile

- `POST /api/preview` prepares an editable draft. Keep preview independent from search. Preserve manual entry and permit corrections before confirmation.
- Keep [extract.mjs](../../../src/server/extract.mjs) in a limited worker. Check file content and extension for PDF, DOC and DOCX. Preserve the 5 MB limit, 15-page PDF limit and timeout. Discard raw bytes. Check malformed files and worker failure without interrupting chat.
- [Experience estimates](../../../src/domain/experience.mts) merge overlapping jobs. Keep unknown experience distinct from zero. Use fictional resumes for automated checks.

## Select one operation

| User intent | Controller action |
|---|---|
| A role or skill | Call `search_jobs_by_keyword` with a cleaned keyword. Ask for a subject if missing. |
| Confirmed profile | Call `search_jobs_by_resume` with `resumeText` built from approved role, education, experience and skills. Exclude contact information. |
| Filter or explain a prior search | Reuse the stored results. Retain explicit constraints until the user clears or changes them. |

Both searches use `topN = 15`. Preserve the server allowlist and redirect restrictions. Never post jobs or submit applications. Do not turn an outage or unexpected payload into “no matches”.

## Verify results

Preserve original HTTPS application links and remove duplicates. Keep portal order for keyword results. For profiles, [rank](../../../src/domain/ranking.mts) within relevant, stretch and unverified groups using up to 60 points for skill overlap, 25 for role and 15 for experience. Do not label the score a hiring probability.

Check that an unlisted skill remains unverified, unknown work mode fails a remote-only filter and “why this job?” retains the filter. Compare results with portal order using a fixed fictional profile. Test locally with `npm test`. Keep external searches opt-in.
