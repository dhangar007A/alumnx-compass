import { useState } from "react";
import {
  diagnostics,
  unansweredReason,
  outcome,
  scopeReports,
  firstResult,
  performanceReport,
  type Report,
} from "../domain/report.mts";
import { Quality, Traces } from "./Insights";
import {
  Activity,
  MessagesSquare,
  Download,
  BarChart3,
  Coins,
  LockKeyhole,
  ListFilter,
  Zap,
} from "lucide-react";
import type { Meter, Rating } from "../shared.mts";

export type { Report };
export const ratings: Rating[] = ["Happy", "Neutral", "Not happy"];
export function totals(meters: Meter[]) {
  const sum = (key: "input" | "output" | "thinking" | "nano") =>
    meters.reduce((s, m) => s + (m[key] ?? 0), 0);
  const nano = sum("nano"),
    partial = meters.some((m) => m.nano == null);
  const unknown = partial && !meters.some((m) => m.nano != null);
  const usd = unknown ? "" : (nano / 1e9).toFixed(9).replace(/0{1,7}$/, "");
  return {
    input: sum("input"),
    output: sum("output"),
    thinking: sum("thinking"),
    tokens: sum("input") + sum("output") + sum("thinking"),
    usd,
    costStatus: unknown ? "unknown" : partial ? "partial" : "complete",
    cost: unknown ? "Unknown" : (partial ? "Partial · " : "") + "$" + usd,
  };
}
function exportReport(rows: Report[]) {
  const table = [
    [
      "conversation",
      "time_utc",
      "topic",
      "unanswered",
      "human_rating",
      "ai_estimate",
      "duration_ms",
      "input",
      "response",
      "thinking",
      "cost_estimate_usd",
      "cost_status",
      "unanswered_reason",
      "knowledge_status",
      "sentiment_status",
      "route",
      "outcome",
      "citation_count",
      "retrieved_sections",
      "first_cited_rank",
      "retrieval_ms",
      "job_pool",
      "filtered",
      "listings",
      "job_ms",
      "helpful_votes",
      "unhelpful_votes",
      "first_result_ms",
      "attempts_stage_model_ms_input_output_thinking_usd",
    ],
  ];
  for (const [index, row] of rows.entries()) {
    const first = firstResult(row.turns);
    for (const t of row.turns) {
      const usage = totals(t.meter ?? []);
      const trace = t.trace;
      table.push([
        String(index + 1),
        t.created,
        t.topic,
        outcome(t) === "Unanswered" ? "yes" : "no",
        t.rating || "",
        t.rating ? "" : t.estimate || "",
        String(t.duration ?? ""),
        String(usage.input),
        String(usage.output),
        String(usage.thinking),
        usage.usd,
        usage.costStatus,
        unansweredReason(t),
        ...["Knowledge", "Sentiment"].map((stage) =>
          (t.meter ?? [])
            .filter((m) => m.stage === stage)
            .map((m) => m.failure ?? "ok")
            .join(" | "),
        ),
        trace?.route ?? "",
        outcome(t),
        String(trace?.citations ?? ""),
        String(trace?.lookup?.candidates ?? ""),
        String(trace?.lookup?.citedRank ?? ""),
        String(trace?.lookup?.duration ?? ""),
        String(trace?.pool ?? ""),
        trace?.filtered ? "yes" : "no",
        String(trace?.listings ?? ""),
        String(trace?.jobDuration ?? ""),
        String(trace?.positive ?? 0),
        String(trace?.negative ?? 0),
        first?.id === t.id ? String(first.ms) : "",
        (t.meter ?? [])
          .map((m) =>
            [
              m.stage,
              m.model,
              m.duration ?? "",
              m.input,
              m.output,
              m.thinking,
              totals([m]).usd || "unknown",
            ].join(" / "),
          )
          .join(" | "),
      ]);
    }
  }
  const data = table
    .map((r) => r.map((v) => '"' + v.replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type: "text/csv" }));
  a.download = "compass-activity.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function Distribution({ items, title }: { items: Rating[]; title: string }) {
  const [a, b, c] = ratings.map((k) => items.filter((x) => x === k).length);
  const p = (a * 100) / (items.length || 1),
    q = ((a + b) * 100) / (items.length || 1);
  return (
    <section className="panel">
      <h3>{title}</h3>
      <div className="distribution">
        <div
          className="donut"
          style={{
            background: items.length
              ? "conic-gradient(#108570 0 " +
                p +
                "%,#e7af51 " +
                p +
                "% " +
                q +
                "%,#de775e " +
                q +
                "%)"
              : "#e8efed",
          }}
        >
          <b>{items.length}</b>
        </div>
        <div>
          {ratings.map((s, i) => (
            <div key={s} className={"legend l" + i}>
              <i />
              {s}
              <strong>{[a, b, c][i]}</strong>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
export default function Analytics({
  rows,
  staff,
  showStaff,
  revisit,
  login,
}: {
  rows: Report[];
  staff: boolean;
  showStaff: boolean;
  revisit?: (threadId: string, turnId: string) => void;
  login: (token: string) => Promise<void>;
}) {
  const [id, pick] = useState(""),
    [days, period] = useState(0),
    [err, setErr] = useState("");
  const [traces, showTraces] = useState(false);
  const scoped = scopeReports(rows, id, days);
  const summary = performanceReport(scoped);
  const turns = scoped.flatMap((r) => r.turns);
  const meters = turns.flatMap((t) => t.meter || []),
    usage = totals(meters);

  const { reasons, stages } = diagnostics(turns);
  const questions = turns.filter((t) => outcome(t) !== "Greeting");
  const groups = Array.from(new Set(questions.map((t) => t.topic)), (k) => ({
    k,
    n: questions.filter((t) => t.topic === k).length,
  })).sort((a, b) => b.n - a.n);
  const feedback = questions.flatMap((t) => (t.rating ? [t.rating] : [])),
    inferred = questions.flatMap((t) =>
      !t.rating && t.estimate ? [t.estimate] : [],
    );
  const metrics = [
    {
      label: "Conversations",
      value: scoped.length,
      icon: MessagesSquare,
      sub:
        summary.questions === 1 ? "1 request" : summary.questions + " requests",
    },
    {
      label: "Unanswered",
      value: summary.unanswered,
      icon: BarChart3,
      sub:
        summary.knowledge === 1
          ? "Of 1 knowledge question"
          : "Of " + summary.knowledge + " knowledge questions",
    },
    {
      label: "Tokens",
      value: usage.tokens.toLocaleString(),
      icon: Zap,
      sub:
        usage.input +
        " in · " +
        (usage.output + usage.thinking) +
        " out incl. thinking",
    },
    {
      label: "Estimated cost",
      value: usage.cost,
      icon: Coins,
      sub: "Gemini list prices",
    },
  ];
  const days7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    return {
      label: d.toLocaleDateString([], { weekday: "short" }),
      count: turns.filter(
        (t) => new Date(t.created).toDateString() === d.toDateString(),
      ).length,
    };
  });
  return (
    <>
      <div className="filters scope">
        <select
          aria-label="Conversation"
          value={id}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">All conversations ({rows.length})</option>
          {rows.map((r, i) => (
            <option key={r.id} value={r.id}>
              {r.title || "Conversation " + (i + 1)}
            </option>
          ))}
        </select>
        <select
          aria-label="Time period"
          value={days}
          onChange={(e) => period(Number(e.target.value))}
        >
          <option value="0">All time</option>
          <option value="1">Today</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </select>
        <button disabled={!turns.length} onClick={() => exportReport(scoped)}>
          <Download />
          Export CSV
        </button>
      </div>
      <div className="reportTabs" role="group" aria-label="Analytics view">
        <button aria-pressed={!traces} onClick={() => showTraces(false)}>
          <BarChart3 />
          Overview
        </button>
        <button aria-pressed={traces} onClick={() => showTraces(true)}>
          <ListFilter />
          Reply traces <span>{turns.length}</span>
        </button>
      </div>
      {traces ? (
        <Traces rows={scoped} totals={totals} revisit={revisit} />
      ) : (
        <>
          <div className="metrics">
            {metrics.map(({ label, value, icon: Icon, sub }, i) => (
              <div key={label} className="panel">
                <span>
                  <Icon />
                  {label}
                </span>
                <b className={i === 3 ? "currency" : ""}>{value}</b>
                <small>{sub}</small>
              </div>
            ))}
          </div>
          <Quality summary={summary} turns={turns} />
          <div className="reports">
            <section className="panel">
              <h3>Question topics</h3>
              {groups.length ? (
                groups.map(({ k, n }) => (
                  <div className="bar" key={k}>
                    <span>{k}</span>
                    <div>
                      <div
                        style={{ width: (n * 100) / questions.length + "%" }}
                      />
                    </div>
                    {n}
                  </div>
                ))
              ) : (
                <p>Ask a question to see topic trends here.</p>
              )}
            </section>
            <section className="panel">
              <h3>
                Activity <small>Last {days === 1 ? "day" : "7 days"}</small>
              </h3>
              <div className="week">
                {days7.slice(days === 1 ? 6 : 0).map((d) => (
                  <div key={d.label}>
                    <b>{d.count}</b>
                    <i
                      style={{
                        height:
                          Math.max(
                            2,
                            (d.count * 65) /
                              Math.max(...days7.map((r) => r.count), 1),
                          ) + "px",
                      }}
                    />
                    <small>{d.label}</small>
                  </div>
                ))}
              </div>
            </section>
            {(reasons.length > 0 || stages.length > 0) && (
              <>
                <section className="panel diagnostics">
                  <h3>Missing results by reason</h3>
                  {reasons.length ? (
                    reasons.map(([label, n]) => (
                      <div key={label}>
                        <span>{label}</span>
                        <strong>{n}</strong>
                      </div>
                    ))
                  ) : (
                    <p>All questions received a reply.</p>
                  )}
                </section>
                <section className="panel diagnostics">
                  <h3>Gemini checks</h3>
                  {stages.length ? (
                    stages.map(([label, s]) => (
                      <div key={label}>
                        <span>
                          {label}
                          <small>{s.tokens.toLocaleString()} tokens</small>
                        </span>
                        <strong>
                          {s.flagged} of {s.attempts} flagged
                        </strong>
                      </div>
                    ))
                  ) : (
                    <p>No Gemini checks in this selection.</p>
                  )}
                  {stages.length > 0 && (
                    <small>
                      Flags include rejected answers, limits and service errors.
                    </small>
                  )}
                </section>
              </>
            )}
            <Distribution items={feedback} title="Human feedback" />
            <Distribution
              items={inferred}
              title="AI sentiment · unrated replies"
            />
          </div>
          <div className="caption">
            <span>
              <Activity />
              {questions.length - inferred.length - feedback.length} without a
              rating or estimate
            </span>
            <span>
              {summary.greetings} greetings or thanks · {summary.clarifications}{" "}
              clarifications
            </span>
          </div>
        </>
      )}
      {showStaff && !staff && (
        <details className="staff">
          <summary>Staff access</summary>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await login(String(new FormData(e.currentTarget).get("token")));
                pick("");
                setErr("");
              } catch {
                setErr("Invalid token or unavailable.");
              }
            }}
          >
            <input
              type="password"
              placeholder="Staff token"
              name="token"
              required
            />
            <button className="primary">
              <LockKeyhole />
              View staff analytics
            </button>
            {err}
          </form>
        </details>
      )}
    </>
  );
}
