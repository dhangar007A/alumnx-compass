import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BookmarkCheck,
  Check,
  Columns2,
  GraduationCap,
  PencilLine,
  Plus,
} from "lucide-react";
import { kbUrl, type Result, type Candidate, type Thread } from "../shared.mts";
import { compareJobs, reviewedProfiles } from "../domain/comparison.mts";
import { display, matchInfo } from "../domain/match.mts";
import { experienceLabel } from "../domain/experience.mts";
import { JobCard, type SavedProps } from "./Jobs";
import { ProfileForm } from "./ProfileForm";

type Props = SavedProps & {
  items: Result[];
  threads: Thread[];
  find: () => void;
};
export function SavedJobs({ items, threads, find, saved, toggle }: Props) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [step, setStep] = useState<"list" | "review" | "results">("list");
  const [profile, setProfile] = useState<Candidate>();
  const [source, setSource] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const modal = panel.current?.closest("dialog");
    if (modal) modal.scrollTop = 0;
    if (step !== "list") panel.current?.querySelector("h3")?.focus();
  }, [step]);
  if (!items.length)
    return (
      <div className="emptySaved">
        <BookmarkCheck />
        <h3>Keep a shortlist</h3>
        <p>
          Bookmark two jobs to compare them with the same skills and experience.
        </p>
        <button className="primary" onClick={find}>
          Find jobs
        </button>
      </div>
    );
  const selected = chosen.filter((url) => saved.has(url));
  const pair = selected.flatMap((url) =>
    items.filter((x) => x.job.url === url),
  );
  const profiles = reviewedProfiles(threads);
  const report =
    step === "results" && profile
      ? compareJobs(
          profile,
          pair.map((item) => item.job),
        )
      : undefined;
  const pick = (url: string) =>
    setChosen(
      selected.includes(url)
        ? selected.filter((u) => u !== url)
        : [...selected, url],
    );
  return (
    <div ref={panel} className="savedPanel">
      {step === "list" ? (
        <>
          <div className="compareBar">
            <div>
              <strong>Compare saved jobs</strong>
              <small aria-live="polite">
                {items.length < 2
                  ? "Save one more job to compare."
                  : selected.length + " of 2 selected"}
              </small>
            </div>
            <button
              className="primary"
              disabled={pair.length !== 2}
              onClick={() => setStep("review")}
            >
              <Columns2 />
              Compare
            </button>
          </div>
          <div className="joblist">
            {items.map((item) => {
              const url = item.job.url;
              const checked = selected.includes(url);
              return (
                <div className="savedItem" key={url}>
                  <JobCard
                    item={item}
                    saved={saved}
                    toggle={(url) => {
                      if (checked) pick(url);
                      toggle(url);
                    }}
                  />
                  <button
                    className="chooseRole"
                    aria-label={
                      "Compare " +
                      item.job.title +
                      " at " +
                      (item.job.company ?? "unlisted company")
                    }
                    aria-pressed={checked}
                    disabled={!checked && selected.length === 2}
                    onClick={() => pick(url)}
                  >
                    {checked ? <Check /> : <Plus />}
                    {checked ? "Selected" : "Add to comparison"}
                  </button>
                </div>
              );
            })}
          </div>
          <small>
            Deleting the last chat containing a listing removes its bookmark.
          </small>
        </>
      ) : (
        <>
          <button className="returnList" onClick={() => setStep("list")}>
            <ArrowLeft />
            Change jobs
          </button>
          {step === "review" ? (
            <div className="profile comparisonForm">
              <h3 tabIndex={-1}>Confirm one profile</h3>
              <div className="pairNames">
                {pair.map(({ job }, i) => (
                  <div key={job.url}>
                    <b>{i ? "B" : "A"}</b>
                    {job.title}
                    {job.company && " · " + job.company}
                  </div>
                ))}
              </div>
              {!!profiles.length && (
                <label>
                  Start from
                  <select
                    value={source}
                    onChange={(e) => {
                      setSource(Number(e.target.value));
                      setProfile(undefined);
                    }}
                  >
                    {profiles.map((p, i) => (
                      <option key={i} value={i}>
                        {i + 1}. {p.targetRole || "Reviewed profile"} ·{" "}
                        {p.skills.slice(0, 3).join(", ")}
                        {p.years != null
                          ? " · " + experienceLabel(p.years)
                          : ""}
                      </option>
                    ))}
                    <option value={-1}>Enter skills manually</option>
                  </select>
                </label>
              )}
              <ProfileForm
                local
                key={source}
                candidate={profile ?? profiles[source] ?? { skills: [] }}
                submit={(c) => {
                  setProfile(c);
                  setStep("results");
                }}
              />
            </div>
          ) : report && profile ? (
            <Comparison
              report={report}
              profile={profile}
              edit={() => setStep("review")}
            />
          ) : (
            <p>
              These listings can’t be compared. Choose two different original
              job links.
            </p>
          )}
        </>
      )}
    </div>
  );
}

type Report = NonNullable<ReturnType<typeof compareJobs>>;
function Comparison({
  report,
  profile,
  edit,
}: {
  report: Report;
  profile: Candidate;
  edit: () => void;
}) {
  const { rows, lessons, reason, preferred } = report;
  const first = rows.find((r) => r.job.url === preferred);
  const fields: [string, (row: Report["rows"][number]) => string][] = [
    [
      "Matched skills",
      (r) =>
        !r.requiredCount
          ? "Skills not listed"
          : r.matched.map(display).join(", ") || "None confirmed",
    ],
    [
      "Unconfirmed skills",
      (r) =>
        !r.requiredCount
          ? "Skills not listed"
          : r.unverified.map(display).join(", ") ||
            "None listed beyond your skills",
    ],
    [
      "Experience",
      (r) =>
        [
          r.job.experienceText ??
            (r.job.minYears != null
              ? experienceLabel(r.job.minYears)
              : "Minimum not listed"),
          matchInfo(r).requirement,
        ].join(" · "),
    ],
    ["Location", (r) => r.job.location || r.job.city || "Not listed"],
    [
      "Work mode",
      (r) => (r.job.workMode ? display(r.job.workMode) : "Not listed"),
    ],
  ];
  const gaps = [...new Set(rows.flatMap((r) => r.unverified))];
  const unmapped = gaps.filter((s) => !lessons.some((l) => l.gaps.includes(s)));
  return (
    <section className="sideBySide">
      <div className="compareIntro">
        <h3 tabIndex={-1}>Job comparison</h3>
        <button onClick={edit}>
          <PencilLine />
          Edit profile
        </button>
      </div>
      <small>
        {[
          profile.targetRole,
          profile.skills.length === 1
            ? "1 skill"
            : profile.skills.length + " skills",
          profile.years != null
            ? experienceLabel(profile.years)
            : "Experience unknown",
        ]
          .filter(Boolean)
          .join(" · ")}
      </small>
      <div className="recommend">
        <strong>
          {first
            ? "Review " +
              first.job.title +
              (first.job.company ? " at " + first.job.company : "") +
              " first"
            : "No clear first choice"}
        </strong>
        <p>{reason}</p>
      </div>
      <table aria-label="Side-by-side job comparison">
        <thead>
          <tr>
            {rows.map((r) => (
              <th scope="col" key={r.job.url}>
                <a href={r.job.url} target="_blank" rel="noreferrer">
                  {r.job.title} <ArrowUpRight />
                </a>
                <small>{r.job.company || "Company not listed"}</small>
                <span className={"fitBadge " + r.group}>
                  {matchInfo(r).label}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        {fields.map(([field, value]) => (
          <tbody key={field}>
            <tr>
              <th colSpan={2} scope="rowgroup">
                {field}
              </th>
            </tr>
            <tr>
              {rows.map((row) => (
                <td key={row.job.url}>{value(row)}</td>
              ))}
            </tr>
          </tbody>
        ))}
      </table>
      <small>
        Unconfirmed skills are absent from the reviewed profile. Check each
        original listing before applying.
      </small>
      {!!gaps.length && (
        <div className="practice">
          <h3>
            <GraduationCap />
            Practice for these roles
          </h3>
          {lessons.map((l) => (
            <div className="activity" key={l.week}>
              <b>{l.gaps.map(display).join(", ")}</b>
              <p>{l.text}</p>
            </div>
          ))}
          {!!lessons.length && (
            <a target="_blank" rel="noreferrer" href={kbUrl}>
              Accelerator curriculum · p. 6 <ArrowUpRight />
            </a>
          )}
          {!!unmapped.length && (
            <p>
              No verified curriculum activity for{" "}
              {unmapped.map(display).join(", ")}.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
