import { useState, useRef, useImperativeHandle, type Ref } from "react";
import {
  ArrowUpRight,
  Bookmark,
  MapPin,
  CalendarDays,
  ArrowRight,
  Check,
  ChevronDown,
  SlidersHorizontal,
  GraduationCap,
  PencilLine,
  Building2,
  MessageCircle,
  ThumbsUp,
  ThumbsDown,
} from "lucide-react";
import { studyPlan } from "../domain/curriculum.mts";
import { display, matchInfo } from "../domain/match.mts";
import { inCity } from "../domain/locations.mts";
import type { Result, Turn, Candidate, JobView } from "../shared.mts";
export type Shortlist = { view: JobView; more: () => void };

export type SavedProps = { saved: Set<string>; toggle: (url: string) => void };
export function JobCard({
  item,
  saved,
  toggle,
  learn,
  ask,
  vote,
}: {
  item: Result;
  vote?: (value: boolean | null) => void;
  learn?: (s: string) => void;
  ask?: () => void;
} & SavedProps) {
  const { job, matched, unverified, experience, group } = item;
  const booked = saved.has(job.url);
  const info = matchInfo(item);
  const gap = learn && studyPlan(unverified)[0]?.gaps[0];
  return (
    <article className="job">
      <div className="jobTitle">
        <span className="companyLogo">
          {job.company ? job.company.charAt(0).toUpperCase() : <Building2 />}
        </span>
        <div>
          <a href={job.url} target="_blank" rel="noreferrer">
            {job.title}
            <ArrowUpRight />
          </a>
          {job.company && <small>{job.company}</small>}
        </div>
        <button
          title={booked ? "Remove from saved jobs" : "Save job"}
          aria-label={(booked ? "Unsave " : "Save ") + job.title}
          aria-pressed={booked}
          onClick={() => toggle(job.url)}
        >
          <Bookmark fill={booked ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="jobDetails">
        {job.location && (
          <span>
            <MapPin />
            {job.location}
          </span>
        )}
        {job.experienceText && (
          <span>
            <CalendarDays />
            {job.experienceText}
          </span>
        )}
        {job.workMode && <span className="tag">{display(job.workMode)}</span>}
      </div>
      {item.points && (
        <div className="matchSummary">
          <span className={"fitBadge " + group}>{info.label}</span>
          <span>{info.requirement}</span>
        </div>
      )}
      {matched.length + unverified.length > 0 && (
        <>
          <div className="matchHeader">
            {matched.length} of {matched.length + unverified.length} listed
            skills in your profile
          </div>
          <div className="skills">
            {matched.map((s) => (
              <span className="matched" key={s}>
                <Check />
                {display(s)}
              </span>
            ))}
            {unverified.map((s) => (
              <span key={s} title="Not confirmed on your profile">
                {display(s)}
              </span>
            ))}
          </div>
        </>
      )}
      {item.points && (
        <details
          className="matchReason"
          onToggle={(e) => {
            if (e.currentTarget.open)
              e.currentTarget.scrollIntoView({ block: "nearest" });
          }}
        >
          <summary>Why this match?</summary>
          <p>{info.rationale}</p>
          <div>
            <span>
              {matched.length + unverified.length
                ? "Skill overlap"
                : "Skills not listed"}
            </span>
            <b>{Number(item.points.skills.toFixed(1))} / 60</b>
          </div>
          <div>
            <span>
              {item.role == null
                ? "Role unknown"
                : item.role
                  ? "Same role family"
                  : "Different role family"}
            </span>
            <b>{item.points.role} / 25</b>
          </div>
          <div>
            <span>
              {experience === "unknown"
                ? "Experience unknown"
                : experience === "meets"
                  ? "Minimum met"
                  : "Below minimum"}
            </span>
            <b>{item.points.experience} / 15</b>
          </div>
          <small>
            Points sort jobs within each group. Unconfirmed skills earn no
            points. Scores don’t predict hiring.
          </small>
        </details>
      )}
      {gap && (
        <button className="learn" onClick={() => learn(display(gap))}>
          <GraduationCap />
          Where can I learn {display(gap)}?<ArrowRight />
        </button>
      )}
      {ask && (
        <button className="learn" onClick={ask}>
          <MessageCircle />
          Ask about this job
        </button>
      )}
      {vote && (
        <div className="jobVote" role="group" aria-label={"Rate " + job.title}>
          Helpful listing?
          {[true, false].map((value) => {
            const Icon = value ? ThumbsUp : ThumbsDown;
            const active = item.helpful === value;
            return (
              <button
                key={String(value)}
                aria-label={value ? "Helpful listing" : "Unhelpful listing"}
                aria-pressed={active}
                onClick={() => vote(active ? null : value)}
              >
                <Icon />
                {value ? "Yes" : "No"}
              </button>
            );
          })}
        </div>
      )}
    </article>
  );
}

export function JobCards({
  ref,
  ask,
  vote,
  turn,
  edit,
  learn,
  ...saved
}: {
  ref?: Ref<Shortlist>;
  vote: (index: number, value: boolean | null) => void;
  ask?: (position: number) => void;
  turn: Turn;
  edit: (c: Candidate) => void;
  learn: (s: string) => void;
} & SavedProps) {
  const jobs = turn.jobs!;
  const [mode, setMode] = useState(""),
    [filter, setFilter] = useState(""),
    [fit, setFit] = useState(""),
    [top, setTop] = useState(3);
  const filtered = jobs.filter(
    ({ job }) =>
      (!mode || job.workMode === mode) &&
      (inCity(job.location ?? job.city ?? "", filter) ||
        [job.title, job.company, job.location, ...(job.requiredSkills || [])]
          .join(" ")
          .toLowerCase()
          .includes(filter.trim().toLowerCase())),
  );
  const results = filtered.filter((item) => !fit || item.group === fit);
  const list = useRef<HTMLDivElement>(null);
  function more() {
    const next = top < results.length ? top : Math.max(0, results.length - 1);
    setTop(Math.min(top + 3, Math.max(3, results.length)));
    requestAnimationFrame(() =>
      list.current
        ?.querySelectorAll("article")
        [next]?.scrollIntoView({ block: "start" }),
    );
  }
  useImperativeHandle(ref, () => ({
    view: {
      turnId: turn.id,
      visible: results.slice(0, top).map((item) => jobs.indexOf(item)),
    },
    more,
  }));
  const groups = [
    ["relevant", "Role match"],
    ["stretch", "Stretch"],
    ["transferable", "Skill overlap"],
    ["unverified", "Limited evidence"],
  ]
    .map(([id, label]) => ({
      id,
      label,
      count: filtered.filter((item) => item.group === id).length,
    }))
    .filter((g) => g.count || g.id === fit);
  return (
    <div className="joblist" ref={list}>
      <div className="jobControls">
        <b>
          Showing {Math.min(top, results.length)} of {results.length}{" "}
          {results.length === 1 ? "result" : "results"}
        </b>
        {turn.profile && (
          <button onClick={() => edit(turn.profile!)}>
            <PencilLine />
            Edit profile
          </button>
        )}
      </div>
      {turn.shortlistSize != null && (
        <small>
          Checked {turn.shortlistSize} portal{" "}
          {turn.shortlistSize === 1 ? "listing" : "listings"}
        </small>
      )}
      <div className="filters">
        <input
          aria-label="Filter results"
          placeholder="Filter by title, city or skill"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setTop(3);
          }}
        />
        <label>
          <SlidersHorizontal />
          <select
            aria-label="Work mode"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setTop(3);
            }}
          >
            <option value="">All modes</option>
            <option value="remote">Remote</option>
            <option value="onsite">Onsite</option>
            <option value="hybrid">Hybrid</option>
          </select>
        </label>
      </div>
      {turn.profile && (groups.length > 1 || fit) && (
        <div
          role="group"
          aria-label="Filter by match type"
          className="fitFilters"
        >
          {[{ id: "", label: "All", count: filtered.length }, ...groups].map(
            ({ id, label, count }) => (
              <button
                key={id}
                type="button"
                aria-pressed={fit === id}
                onClick={() => {
                  setFit(id);
                  setTop(3);
                }}
              >
                {label} <span>{count}</span>
              </button>
            ),
          )}
        </div>
      )}
      {results.slice(0, top).map((item, i) => (
        <JobCard
          key={item.job.url}
          item={item}
          learn={learn}
          ask={ask ? () => ask(i + 1) : undefined}
          vote={(value) => vote(jobs.indexOf(item), value)}
          {...saved}
        />
      ))}
      {!results.length && (
        <div className="noJobs">
          No listings confirm these filters.
          <button
            onClick={() => {
              setMode("");
              setFit("");
              setFilter("");
            }}
          >
            Clear filters
          </button>
        </div>
      )}
      {results.length > 3 && (
        <button
          className="showAll"
          onClick={top < results.length ? more : () => setTop(3)}
        >
          {top < results.length ? "Show more" : "Show fewer"}
          <ChevronDown />
        </button>
      )}
    </div>
  );
}
