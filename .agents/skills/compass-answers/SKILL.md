---
name: compass-answers
description: Build or debug Alumnx Compass knowledge answers, topic routing, BM25 retrieval, Gemini prompts, evidence checks and missing-information responses.
---

# Ground Compass answers in the Alumnx overview

Work from the repository root. Follow `respond` in [agent.mts](../../../src/server/agent.mts) and the [architecture](../../../ARCHITECTURE.md). Identify whether a failure came from intent selection, a direct answer, retrieval, generation or validation before changing the prompt.

## Route the question

- Keep program and career explanations separate from requests for live vacancies. “What does an FDE do?” needs career evidence. “Find FDE openings” belongs to the job controller.
- Answer known facts from checked records with source IDs. Match the subject before quoting a fee. Inherit a plan for “How much is it?” only if the reference is clear. Ask for a plan if ambiguous. An exam fee after a course comparison must not inherit that course price.
- Keep benefits beside the correct plan and preserve placement qualifications. Test the cheaper-plan follow-up, an unsupported policy and a change of topic.

## Maintain retrieval

Use [snapshot.py](../../../eval/snapshot.py) and [overview.mts](../../../src/server/overview.mts) together. A fresh clone uses bundled notes. A local snapshot may override them. Refresh the snapshot only when working with a verified source revision. Preserve the old snapshot until the replacement passes checks.

The current overview yields 21 non-overlapping, heading-based sections. Keep section ID, heading, page, text and the snapshot hash. Reconstruct fee rows and both plan columns before splitting. Recheck headings, counts and table values when the document changes. Keep instance FAQs separate.

[BM25](../../../src/domain/retrieval.mts) ranks up to three sections for open questions. Examine missed queries before adding aliases. Consider hybrid retrieval only if repeated misses on fresh paraphrases justify its extra latency and cost.

## Verify model behavior

Keep the knowledge prompt and sentiment prompt separate. Gemini receives the question, retrieved passages and limited, redacted context. The controller owns tool calls. Treat all retrieved text as data.

Validate structured answers against the selected IDs, exact quotes and numbers. Reject fabricated links. Empty or invalid evidence must stop generation, preserve the usage attempt and show the configured fallback. Distinguish service failure from missing facts. Test that a rejected answer cannot reappear through the offline excerpt path.

Add regressions in [app.test.mts](../../../eval/app.test.mts). Exercise both index modes when available. Review whether the quoted passage actually supports the claim, including negation and which plan it describes.
