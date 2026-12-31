import type { Stats, Turn } from "../shared.mts";
import { medianDuration } from "./usage.mts";

export type Report = { id: string; title?: string; turns: Stats[] };

function classify(turn: Turn): NonNullable<Stats["trace"]>["route"] {
  if (turn.jobAction) return turn.jobAction;
  if (turn.jobRef) return "Listing";
  // Old job replies lack a marker for a portal call vs a local refinement.
  if (turn.jobs || turn.retry) return "Search";
  if (turn.topic === "Jobs") return turn.missing ? "Listing" : "Clarification";
  if (turn.lookup) return "Retrieval";
  if (!turn.missing && !turn.sources?.length) {
    if (turn.topic === "Other") return "Greeting";
    if (turn.sources) return "Clarification";
  }
  if (
    turn.missing ||
    turn.topic === "Knowledge base" ||
    turn.meter?.some((m) => m.stage === "Knowledge")
  )
    return "Knowledge";
  return "Direct";
}

// One allowlist for the personal dashboard and staff API. Do not pass a raw
// chat, document, source text or listing to the reporting layer.
export function summarize(turn: Turn): Stats {
  const {
    id,
    created,
    topic,
    duration,
    rating,
    estimate,
    missing,
    retry,
    meter,
    jobs,
    jobDuration,
    lookup,
  } = turn;
  const citations = turn.sources?.length ?? 0;
  const route = classify(turn);
  return {
    id,
    limited: turn.limited,
    created,
    topic,
    duration,
    rating,
    estimate: rating ? undefined : estimate,
    missing,
    retry,
    meter,
    trace: {
      route,
      citations,
      lookup,
      jobDuration,
      listings: jobs?.length,
      pool: turn.shortlistSize,
      filtered: !!(
        turn.workMode ||
        turn.workModes?.length ||
        turn.cities?.length
      ),
      positive: jobs?.filter((j) => j.helpful === true).length ?? 0,
      negative: jobs?.filter((j) => j.helpful === false).length ?? 0,
    },
  };
}

export function outcome(t: Stats) {
  const route = t.trace?.route;
  if (route === "Greeting" || route === "Clarification") return route;
  if (route === "Listing")
    return t.missing ? "Listing detail unavailable" : "Listing reply";
  if (t.topic === "Jobs") {
    if (t.retry) return route === "Filter" ? "Filter failed" : "Search failed";
    if (t.missing)
      return t.trace?.pool && t.trace.filtered
        ? "Empty filter"
        : "Empty search";
    return "Jobs found";
  }
  return t.missing
    ? "Unanswered"
    : t.trace?.citations
      ? "Cited answer"
      : "Unclassified";
}

export function scopeReports(
  rows: Report[],
  id: string,
  days: number,
  now = new Date(),
) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - days + 1);
  return rows
    .filter((r) => !id || r.id === id)
    .map((r) => ({
      ...r,
      turns: r.turns.filter(
        (t) =>
          !days || (new Date(t.created) >= start && new Date(t.created) <= now),
      ),
    }))
    .filter((r) => r.turns.length);
}

// Elapsed wall time in the selected window. The first request starts before
// its completion timestamp. Intervening reading and typing time is included.
export function firstResult(turns: Stats[]) {
  const start = turns.find((t) => outcome(t) !== "Greeting");
  const end = turns.find((t) =>
    ["Cited answer", "Jobs found"].includes(outcome(t)),
  );
  if (!start || !end || start.duration == null) return;
  const ms =
    Date.parse(end.created) - Date.parse(start.created) + start.duration;
  if (Number.isFinite(ms) && ms >= 0) return { id: end.id, ms };
}

export function performanceReport(rows: Report[]) {
  const turns = rows.flatMap((r) => r.turns);
  const questions = turns.filter((t) => outcome(t) !== "Greeting");
  const count = (label: string) =>
    turns.filter((t) => outcome(t) === label).length;
  const cited = count("Cited answer"),
    unanswered = count("Unanswered");
  const searches = turns.filter((t) =>
    ["Profile search", "Keyword search"].includes(t.trace?.route ?? ""),
  );
  const filters = turns.filter(
    (t) => t.trace?.filtered && !!t.trace.pool && t.trace.listings != null,
  );
  const retrieved = turns.filter((t) => t.trace?.lookup);
  const first = rows.flatMap((r) => {
    const result = firstResult(r.turns);
    return result ? [{ duration: result.ms }] : [];
  });
  const durations = turns
    .flatMap((t) => (t.duration == null ? [] : [t.duration]))
    .sort((a, b) => a - b);
  const positive = turns.reduce((sum, t) => sum + (t.trace?.positive ?? 0), 0);
  const negative = turns.reduce((sum, t) => sum + (t.trace?.negative ?? 0), 0);
  return {
    questions: questions.length,
    cited,
    unanswered,
    knowledge: cited + unanswered,
    greetings: count("Greeting"),
    clarifications: count("Clarification"),
    rated: questions.filter((t) => t.rating).length,
    positive,
    negative,
    searches: searches.length,
    failed: searches.filter((t) => t.retry).length,
    completed: searches.filter((t) => !t.retry).length,
    empty: searches.filter((t) => !t.retry && !t.trace?.pool && t.missing)
      .length,
    filters: filters.filter((t) => !t.retry).length,
    emptyFilters: filters.filter((t) => outcome(t) === "Empty filter").length,
    lookups: retrieved.length,
    hits: retrieved.filter((t) => (t.trace?.lookup?.candidates ?? 0) > 0)
      .length,
    used: retrieved.filter((t) => t.trace?.lookup?.citedRank != null).length,
    timed: durations.length,
    p95: durations[Math.ceil(durations.length * 0.95) - 1],
    first: medianDuration(first),
    firstCount: first.length,
    eligibleChats: rows.filter((r) =>
      r.turns.some((t) => outcome(t) !== "Greeting"),
    ).length,
  };
}

// Sentiment runs after a reply. A failed sentiment check doesn't change
// whether the original question received an answer.
export function unansweredReason(turn: Stats) {
  if (!turn.missing) return "";
  if (turn.limited) return "App request limit";
  if (outcome(turn) === "Listing detail unavailable")
    return "Listing detail unavailable";
  if (outcome(turn) === "Empty filter") return "Empty filter";
  if (outcome(turn) === "Filter failed") return "Filter failed";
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
