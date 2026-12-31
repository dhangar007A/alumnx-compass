import { useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Check,
  Route,
  Columns2,
  Download,
} from "lucide-react";
import { kbUrl, type Job, type Thread } from "../shared.mts";
import { display } from "../domain/match.mts";
import { reviewedProfiles } from "../domain/comparison.mts";
import { goals, learningPath } from "../domain/path.mts";
import {
  suggestPlan,
  standard,
  placement,
  difference,
  guarantee,
} from "../domain/plans.mts";
import "./planner.css";

function Source({ pages }: { pages: string }) {
  return (
    <a href={kbUrl} target="_blank" rel="noreferrer">
      Alumnx overview · {pages} <ArrowUpRight />
    </a>
  );
}

function Plans() {
  const [budget, setBudget] = useState("");
  const [mocks, setMocks] = useState(false);
  const valid = budget === "" || Number(budget) >= 0;
  return (
    <>
      <h3>AI FDE Accelerator</h3>
      <p>Both plans include GST. Placement Support costs {difference} more.</p>
      <table aria-label="Accelerator plan comparison">
        <thead>
          <tr>
            <th scope="col">Included</th>
            <th scope="col">
              Standard<strong>{standard}</strong>
            </th>
            <th scope="col">
              Placement Support<strong>{placement}</strong>
            </th>
          </tr>
        </thead>
        <tbody>
          {[
            "Daily interview prep",
            "Saturday sessions",
            "AI agent project and certificate",
            "Mock interviews",
            "Placement training",
          ].map((name, i) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{i < 3 ? "Yes" : "No"}</td>
              <td>Yes</td>
            </tr>
          ))}
          <tr>
            <th scope="row">Placement support</th>
            <td>No</td>
            <td>For deserving candidates</td>
          </tr>
        </tbody>
      </table>
      <p>
        Both plans offer a personal referral to the top 10 graduates.{" "}
        {guarantee}
      </p>
      <Source pages="pp. 5 and 7" />
      <div className="planFit">
        <h3>Which plan fits?</h3>
        <label>
          Maximum fee in ₹ (optional)
          <input
            type="number"
            min="0"
            placeholder="No limit"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </label>
        <label className="need">
          <input
            type="checkbox"
            checked={mocks}
            onChange={(e) => setMocks(e.target.checked)}
          />
          I need mock interviews
        </label>
        <strong aria-live="polite">
          {valid
            ? suggestPlan(budget === "" ? undefined : Number(budget), mocks)
            : "Enter a non-negative budget."}
        </strong>
      </div>
    </>
  );
}
const names = (skills: string[]) => skills.map(display).join(", ");
export default function Planner({
  plans,
  threads,
  jobs,
  ask,
}: {
  plans: boolean;
  threads: Thread[];
  jobs: Job[];
  ask: (q: string) => void;
}) {
  const [compare, setCompare] = useState(plans);
  const profiles = reviewedProfiles(threads);
  const [target, setTarget] = useState(0);
  const [skills, setSkills] = useState(profiles[0]?.skills.join(", ") ?? "");
  const [profile, setProfile] = useState(profiles.length ? 0 : -1);
  const [done, mark] = useState<number[]>([]);
  const options = [
    ...goals,
    ...jobs.map((j) => ({
      title: [j.title, j.company].filter(Boolean).join(" · "),
      skills: j.requiredSkills ?? [],
    })),
  ];
  const goal = options[target] ?? options[0];
  const job = jobs[target - goals.length];
  const { targets, covered, steps, unmapped, gaps } = learningPath(
    goal.skills,
    skills.split(","),
  );
  function edit(value: string) {
    setSkills(value);
    mark([]);
  }
  function save() {
    const lines = [
      goal.title,
      "Confirmed · " + (names(covered) || "None"),
      "To practice · " + (names(gaps) || "No unconfirmed target skills"),
      ...steps.map((s) => (done.includes(s.week) ? "[x] " : "[ ] ") + s.text),
      ...(unmapped.length ? ["No verified activity · " + names(unmapped)] : []),
      ...(steps.length ? ["Alumnx overview, p. 6", kbUrl] : []),
      ...(job ? [job.url] : []),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([lines.join("\n\n")], { type: "text/plain;charset=utf-8" }),
    );
    a.download = "compass-learning-path.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return (
    <div className="plannerBody">
      <div className="planTabs">
        <button
          aria-pressed={!compare}
          onClick={(e) => {
            setCompare(false);
            e.currentTarget.closest("dialog")?.scrollTo(0, 0);
          }}
        >
          <Route />
          Learning path
        </button>
        <button
          aria-pressed={compare}
          onClick={(e) => {
            setCompare(true);
            e.currentTarget.closest("dialog")?.scrollTo(0, 0);
          }}
        >
          <Columns2 />
          Compare plans
        </button>
      </div>
      <div hidden={!compare}>
        <Plans />
      </div>
      <div hidden={compare}>
        <div className="planFields">
          <label>
            Learning goal
            <select
              value={target}
              onChange={(e) => {
                setTarget(Number(e.target.value));
                mark([]);
              }}
            >
              <optgroup label="Practice goals">
                {goals.map((g, i) => (
                  <option key={i} value={i}>
                    {g.title}
                  </option>
                ))}
              </optgroup>
              {!!jobs.length && (
                <optgroup label="Saved jobs">
                  {options.slice(goals.length).map((g, i) => (
                    <option key={i} value={i + goals.length}>
                      {g.title}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          {!!profiles.length && (
            <label>
              Start from
              <select
                value={profile}
                onChange={(e) => {
                  const i = Number(e.target.value);
                  setProfile(i);
                  edit(profiles[i]?.skills.join(", ") ?? "");
                }}
              >
                <option value="-1">Manual entry</option>
                {profiles.map((p, i) => (
                  <option key={i} value={i}>
                    {i + 1}. {p.targetRole || "Reviewed profile"} ·{" "}
                    {p.skills.slice(0, 3).join(", ")}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {job ? (
          <a href={job.url} target="_blank" rel="noreferrer">
            Original listing <ArrowUpRight />
          </a>
        ) : (
          <small>
            Practice goals use selected curriculum topics. Save a job to use its
            listed skills.
          </small>
        )}
        <label>
          Skills you already use
          <textarea
            rows={2}
            value={skills}
            maxLength={900}
            placeholder="For example, Python, RAG, embeddings"
            onChange={(e) => {
              setProfile(-1);
              edit(e.target.value);
            }}
          />
        </label>
        <small>
          Comma-separated. Edits stay in this dialog and reset your checklist.
        </small>
        {targets.length ? (
          <>
            <div className="coverage" aria-live="polite">
              <h3>
                {covered.length} of {targets.length} target skills confirmed
              </h3>
              <progress max={targets.length} value={covered.length} />
              {!!covered.length && <p>Confirmed · {names(covered)}</p>}
              <p>
                {gaps.length
                  ? "To practice · " + names(gaps)
                  : "All target skills are listed. Try demonstrating them in a project."}
              </p>
              <small>
                This checks skill names only. It cannot assess proficiency or
                hiring chances.
              </small>
            </div>
            {!!steps.length && (
              <>
                <h3>
                  Your practice checklist{" "}
                  <small>
                    {done.length} of {steps.length} done
                  </small>
                </h3>
                <small>
                  Download your checklist before closing the planner or asking
                  in chat.
                </small>
                {steps.map((s) => (
                  <div className="lesson" key={s.week}>
                    <button
                      className="markStep"
                      aria-label={"Complete week " + s.week}
                      aria-pressed={done.includes(s.week)}
                      onClick={() =>
                        mark(
                          done.includes(s.week)
                            ? done.filter((n) => n !== s.week)
                            : [...done, s.week],
                        )
                      }
                    >
                      {done.includes(s.week) && <Check />}
                    </button>
                    <div>
                      <b>
                        Week {s.week} · {names(s.gaps)}
                      </b>
                      <p>{s.text}</p>
                      <button
                        className="askWeek"
                        onClick={() =>
                          ask("What will I build in week " + s.week + "?")
                        }
                      >
                        Ask about week {s.week}
                        <ArrowRight />
                      </button>
                    </div>
                  </div>
                ))}
                <Source pages="p. 6" />
              </>
            )}
            {!!unmapped.length && (
              <p>No verified curriculum activity for {names(unmapped)}.</p>
            )}
            <button className="primary" onClick={save}>
              <Download />
              Download learning path
            </button>
          </>
        ) : (
          <p>
            This listing has no skill requirements to compare. Choose another
            goal.
          </p>
        )}
      </div>
    </div>
  );
}
