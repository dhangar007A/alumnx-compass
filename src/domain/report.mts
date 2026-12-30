import type { Stats } from "../shared.mts";

// Sentiment runs after a reply. A failed sentiment check doesn't change
// whether the original question received an answer.
export function unansweredReason(turn: Stats) {
  if (!turn.missing) return "";
  if (turn.topic === "Jobs")
    return turn.retry ? "Job search unavailable" : "No matching jobs";
  const failure = turn.meter?.find((m) => m.stage === "Knowledge")?.failure;
  if (failure && failure !== "unsupported") return "AI check failed";
  return "Evidence unavailable";
}

export function diagnostics(turns: Stats[]) {
  const reasons = new Map<string, number>();
  const stages = new Map<
    string,
    { attempts: number; flagged: number; tokens: number }
  >();
  for (const turn of turns) {
    const reason = unansweredReason(turn);
    if (reason) reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
    for (const m of turn.meter ?? []) {
      const stage = stages.get(m.stage) ?? {
        attempts: 0,
        flagged: 0,
        tokens: 0,
      };
      stage.attempts++;
      if (m.failure) stage.flagged++;
      stage.tokens += m.input + m.output + m.thinking;
      stages.set(m.stage, stage);
    }
  }
  return {
    reasons: [...reasons].sort((a, b) => b[1] - a[1]),
    stages: [...stages],
  };
}
