---
name: compass-analytics
description: Maintain Alumnx Compass token and cost accounting, feedback, inferred sentiment, analytics dashboards, staff access, CSV exports or telemetry.
---

# Reconcile usage and feedback

Trace `record` and `assess` in [agent.mts](../../../src/server/agent.mts), [usage.mts](../../../src/domain/usage.mts), persisted turns in [app.mts](../../../src/server/app.mts) and [Analytics.tsx](../../../src/web/Analytics.tsx). Work from an individual attempt to the displayed total.

## Account for each model attempt

- Preserve stage, model, prompt tokens, response tokens, thinking tokens and cost. Include rejected responses. A missing usage report or unsupported tariff means unknown cost. Mark partial aggregates and distinguish them from zero-cost local operations.
- For standard uncached text, multiply input tokens by the input rate and response plus thinking tokens by the output rate. Divide by one million for USD. Accumulate integer nano-USD and round only for display. Check provider totals, cache fields and extra billing paths before using this formula.
- With fixture rates of $0.25 and $1.50 per million, 1,600 input, 180 response and 20 thinking tokens should cost 700,000 nano-USD. A separate 300-input, 20-output sentiment check adds 105,000 nano-USD. Treat these as arithmetic fixtures. Verify current pricing and the model ID before changing rates or forecasting spend.
- Local BM25 and MCP operations consume no Gemini tokens. A separate sentiment call may still occur on the same interaction.

## Keep reports honest

Attribute sentiment usage to the preceding unrated reply it evaluates. Unrelated reactions or silence stay unknown. If the learner rates that answer later, count the human rating once and retain the historical usage.

Check empty and even-sized latency samples, date boundaries and per-chat filters. Match dashboard totals with the same filtered CSV. Verify staff access fails without a valid server token. Keep prompts, profile details, raw uploads and secrets out of staff summaries, telemetry and exports.

Use [domain tests](../../../eval/domain.test.mts) for cost arithmetic, [app tests](../../../eval/app.test.mts) for simulated provider usage and staff access, and browser tests for feedback changes. Describe dashboard measurements separately from any external tracing or alerting actually configured.
