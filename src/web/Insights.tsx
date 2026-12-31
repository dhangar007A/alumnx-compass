import { useState } from "react";
import {
  ChevronRight,
  Timer,
  BookOpen,
  BriefcaseBusiness,
  MessageSquareHeart,
} from "lucide-react";
import type { Meter, Stats } from "../shared.mts";
import {
  outcome,
  unansweredReason,
  type Report,
  type performanceReport,
} from "../domain/report.mts";
import { medianDuration } from "../domain/usage.mts";

function elapsed(ms?: number) {
  if (ms == null) return "—";
  if (ms < 1000) return ms + " ms";
  if (ms < 60000) return (ms / 1000).toFixed(1) + " s";
  return (ms / 60000).toFixed(1) + " min";
}

function Rate({
  label,
  n,
  total,
  warning = false,
}: {
  label: string;
  n: number;
  total: number;
  warning?: boolean;
}) {
  const value = total ? Math.round((n * 100) / total) : 0;
  return (
    <div className="rate">
      <span>{label}</span>
      {total > 0 ? (
        <>
          <small>
            {n} of {total}
          </small>
          <b className={n && warning ? "attention" : ""}>
            {value}%{total < 10 ? "*" : ""}
          </b>
        </>
      ) : (
        <small className="noSample">No data</small>
      )}
    </div>
  );
}

export function Quality({
  summary: s,
  turns,
}: {
  summary: ReturnType<typeof performanceReport>;
  turns: Stats[];
}) {
  if (!turns.length) return null;
  const votes = s.positive + s.negative;
  return (
    <>
      <div className="outcomes">
        <section className="panel">
          <h3>
            <BookOpen />
            Knowledge
          </h3>
          <Rate label="Cited answers" n={s.cited} total={s.knowledge} />
          <Rate label="BM25 found text" n={s.hits} total={s.lookups} />
          <Rate label="BM25 led to citation" n={s.used} total={s.lookups} />
          <small>
            Citations show source use. Accuracy needs separate review.
          </small>
        </section>
        <section className="panel">
          <h3>
            <BriefcaseBusiness />
            Job searches
          </h3>
          <Rate
            label="Empty searches"
            n={s.empty}
            total={s.completed}
            warning
          />
          <Rate
            label="Empty filters"
            n={s.emptyFilters}
            total={s.filters}
            warning
          />
          <Rate
            label="Search failures"
            n={s.failed}
            total={s.searches}
            warning
          />
          <small>
            Filters count only when applied to a nonempty shortlist.
          </small>
        </section>
        <section className="panel">
          <h3>
            <MessageSquareHeart />
            Learner feedback
          </h3>
          <Rate label="Replies rated" n={s.rated} total={s.questions} />
          <Rate
            label="Positive ratings"
            n={
              turns.filter(
                (t) => outcome(t) !== "Greeting" && t.rating === "Happy",
              ).length
            }
            total={s.rated}
          />
          <Rate label="Helpful listings" n={s.positive} total={votes} />
          <small>
            Only explicit ratings count. Each listing vote is separate.
          </small>
        </section>
      </div>
      <section className="panel timing">
        <h3>
          <Timer />
          Response time{" "}
          <small>
            {s.timed} timed {s.timed === 1 ? "reply" : "replies"}
          </small>
        </h3>
        <div className="times">
          <div>
            <small>Median reply</small>
            <b>{elapsed(medianDuration(turns))}</b>
          </div>
          <div>
            <small>95th percentile</small>
            <b>
              {elapsed(s.p95)}
              {s.timed > 0 && s.timed < 20 ? "*" : ""}
            </b>
          </div>
          <div>
            <small>First result · median</small>
            <b>{elapsed(s.first)}</b>
          </div>
        </div>
        <small>
          {s.firstCount} of {s.eligibleChats} chats with requests reached a
          cited answer or job list. Time includes pauses between messages.
        </small>
      </section>
      <small className="sampleNote">
        * Small sample. Fewer than 10 observations for a rate or 20 timings for
        the 95th percentile.
      </small>
    </>
  );
}

type Totals = (meters: Meter[]) => { cost: string; tokens: number };
function flagged(t: Stats) {
  return !!(
    t.missing ||
    t.limited ||
    t.rating === "Not happy" ||
    t.trace?.negative ||
    t.meter?.some((m) => m.failure)
  );
}
function Trace({
  turn: t,
  revisit,
  totals,
  number,
}: {
  turn: Stats;
  revisit?: () => void;
  totals: Totals;
  number: number;
}) {
  const x = t.trace;
  const usage = totals(t.meter ?? []);
  const lookup = x?.lookup;
  return (
    <details className="traceItem">
      <summary>
        <ChevronRight />
        <span>
          <strong>{t.topic}</strong>
          <small>
            #{number} ·{" "}
            {new Date(t.created).toLocaleString([], {
              day: "numeric",
              month: "short",
              hour: "numeric",
              minute: "2-digit",
            })}
          </small>
        </span>
        <span className={flagged(t) ? "traceFlag" : "traceOk"}>
          {outcome(t)}
        </span>
        <span>
          {elapsed(t.duration)}
          <small>
            {usage.tokens} tokens · {usage.cost}
          </small>
        </span>
      </summary>
      <div className="traceBody">
        <div>
          <b>Route</b>
          <span>
            {x?.route ?? "Unavailable"}
            {x?.citations
              ? " · " +
                x.citations +
                (x.citations === 1 ? " citation" : " citations")
              : ""}
            {t.missing ? " · " + unansweredReason(t) : ""}
          </span>
        </div>
        {lookup && (
          <div>
            <b>BM25</b>
            <span>
              {lookup.candidates} sections · {elapsed(lookup.duration)} ·{" "}
              {lookup.citedRank
                ? "first cited rank " + lookup.citedRank
                : "no citation"}
            </span>
          </div>
        )}
        {x && (x.jobDuration != null || x.listings != null) && (
          <div>
            <b>Jobs</b>
            <span>
              {x.listings != null
                ? x.listings +
                  (x.listings === 1 ? " result" : " results") +
                  (x.pool != null ? " from " + x.pool : "")
                : "Unavailable"}{" "}
              · {elapsed(x.jobDuration)}
            </span>
          </div>
        )}
        {t.meter?.length ? (
          t.meter.map((m, i) => (
            <div key={i}>
              <b>{m.stage}</b>
              <span>
                {m.model} · {m.failure ?? "OK"}
                {m.duration != null ? " · " + elapsed(m.duration) : ""}
                <small>
                  {m.input} in · {m.output} response · {m.thinking} thinking ·{" "}
                  {totals([m]).cost}
                </small>
                {m.stage === "Sentiment" && (
                  <small>Recorded on a later follow-up.</small>
                )}
              </span>
            </div>
          ))
        ) : (
          <div>
            <b>Gemini</b>
            <span>
              {t.limited
                ? "App request limit · local answer path"
                : "No model attempt"}
            </span>
          </div>
        )}
        <div>
          <b>Feedback</b>
          <span>
            {t.rating
              ? "Human · " + t.rating
              : t.estimate
                ? "AI estimate · " + t.estimate
                : "Unrated"}
            {x && x.positive + x.negative > 0 && (
              <small>
                {x.positive} helpful · {x.negative} unhelpful
              </small>
            )}
          </span>
        </div>
        {revisit && (
          <button className="revisit" onClick={revisit}>
            Open reply in chat
          </button>
        )}
      </div>
    </details>
  );
}

export function Traces({
  rows,
  totals,
  revisit,
}: {
  rows: Report[];
  totals: Totals;
  revisit?: (threadId: string, turnId: string) => void;
}) {
  const [onlyIssues, focus] = useState(false);
  const flags = rows.reduce((n, r) => n + r.turns.filter(flagged).length, 0);
  return (
    <div className="traceList">
      <div className="traceIntro">
        <small>
          Open a reply to inspect its citation count, timing and model costs.
        </small>
        <button aria-pressed={onlyIssues} onClick={() => focus(!onlyIssues)}>
          Needs review ({flags})
        </button>
      </div>
      {onlyIssues && (
        <small>
          Showing missing results, model flags and negative human feedback. CSV
          includes all replies in the selected chats and dates.
        </small>
      )}
      {(!rows.length || (onlyIssues && !flags)) && (
        <p>No replies in this view.</p>
      )}
      {rows.map((r, i) => {
        const turns = r.turns
          .map((turn, j) => ({ turn, number: j + 1 }))
          .filter(({ turn }) => !onlyIssues || flagged(turn));
        return turns.length ? (
          <section className="panel" key={r.id}>
            <h3>{r.title || "Conversation " + (i + 1)}</h3>
            {turns.reverse().map(({ turn, number }) => (
              <Trace
                key={turn.id}
                revisit={revisit ? () => revisit(r.id, turn.id) : undefined}
                turn={turn}
                number={number}
                totals={totals}
              />
            ))}
          </section>
        ) : null;
      })}
    </div>
  );
}
