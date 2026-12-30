---
name: compass-delivery
description: Plan or coordinate a whole-project Alumnx Compass rollout, check release readiness, or prepare a deployment. Use for cross-feature milestones and handoff.
---

# Deliver Compass in verifiable phases

Start with [architecture](../../../ARCHITECTURE.md), [setup](../../../README.md), [evaluation notes](../../../eval/README.md) and the current Git diff. Preserve existing local edits. Distinguish implemented features from proposed work and live checks still pending. If the user asks only for a plan, finish with the sequence and acceptance criteria.

## Suggested order for project-wide work

Use the relevant instructions for each requested phase. Skip completed work when the evidence is still current. A focused task does not require a full rollout.

| Phase | Work | Evidence to carry forward |
|---|---|---|
| 1. Baseline | [Evaluation](../compass-evals/SKILL.md) | Reproduce the offline build, both available knowledge modes and known failures. |
| 2. Answers | [Knowledge and Gemini](../compass-answers/SKILL.md) | Verify routing, source fidelity, abstention and follow-ups. Distinguish simulated from live answers. |
| 3. Jobs | [Resume and MCP](../compass-jobs/SKILL.md) | Show profile confirmation, both search paths, explainable ordering and a recoverable outage. |
| 4. Conversation | [Chat and state](../compass-chat/SKILL.md) | Check mobile use, reload, retry, ownership, saved jobs and deletion. |
| 5. Measurement | [Analytics](../compass-analytics/SKILL.md) | Reconcile usage and ratings across the chat, dashboard and redacted export. |
| 6. Release | Run the integrated learner journey and review the target environment. | Record the tested revision, configuration mode, residual risks and rollback path. |

## Release checks when requested

Build from clean tracked files with development dependencies available. Use `npm start` after the build. Verify a clean checkout can use bundled notes without a local PDF. Keep a single app process while locks are process-local. Use durable PostgreSQL for hosted data, HTTPS and secure cookies in production, and a runtime that supports the resume worker.

Check `GET /api/health`, session separation and restricted staff access. Verify private files cannot be fetched. A healthy database does not prove either provider works. Confirm provider limits and record a known-good revision before an authorized rollout.

Keep credentials, local source documents, personal correspondence and review materials outside public project files. Inspect staged paths and generated assets before any requested push. Keep public documentation focused on the independent project. Planning, testing and preparing a release do not themselves authorize publishing, sending email or spending credits.
