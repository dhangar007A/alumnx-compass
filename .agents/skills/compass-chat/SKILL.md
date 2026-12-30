---
name: compass-chat
description: Change Alumnx Compass chat UI, mobile and keyboard interactions, saved listings, conversation persistence, session ownership or turn retries.
---

# Keep the learner’s conversation consistent

Start in [main.tsx](../../../src/web/main.tsx), [shared.mts](../../../src/shared.mts) and [app.mts](../../../src/server/app.mts). Follow one action from the React event to the API response, database write and reload. Use [Welcome.tsx](../../../src/web/Welcome.tsx) for entry points, [Jobs.tsx](../../../src/web/Jobs.tsx) for listings and [Analytics.tsx](../../../src/web/Analytics.tsx) for reporting.

## Preserve ownership and retries

- Scope reads, writes, feedback and bookmarks to the cookie owner. Treat client thread IDs as references only. Keep `allJobs` server-side when returning a thread.
- For a retry of the same logical turn, reuse its ID. Check for duplicates before invoking paid services. A subsequent deliberate search gets a new ID. Verify how pending replies behave when switching chats.
- Save only listings shown in the owner’s threads. Deleting one chat must preserve a bookmark referenced by another. Remove it after the last reference disappears.
- A 60-day guest cookie controls access. Expiry alone leaves stored records intact. The per-thread lock protects one process. Review database concurrency before adding replicas.

## Verify the experience

Keep source previews readable, link text descriptive and the composer reachable on short screens. Verify keyboard focus, Ctrl+K search, Escape, focus return from dialogs and readable empty or retry states. Avoid a sticky composer obscuring the last answer.

Run `npm run build` before `npm run test:ui` because the server serves compiled assets. Inspect a narrow phone, a tablet with sidebar and a desktop. Exercise a cited follow-up, a rating after reload, a saved role and deletion. Use two isolated browser contexts to check that the second visitor cannot read or change the first visitor’s data.

Add API regressions to [app.test.mts](../../../eval/app.test.mts) and interaction checks to [browser.spec.ts](../../../eval/browser.spec.ts). Use fixtures for jobs unless live search is in scope.
