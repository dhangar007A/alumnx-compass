import { useState } from "react";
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
} from "lucide-react";
import { inCity } from "../domain/locations.mts";
import type { Result, Turn, Candidate } from "../shared.mts";

export type SavedProps = { saved: Set<string>; toggle: (url: string) => void };
const knownNames: Record<string, string> = {
  rag: "RAG",
  mcp: "MCP",
  sql: "SQL",
  javascript: "JavaScript",
  typescript: "TypeScript",
  postgresql: "PostgreSQL",
  "node.js": "Node.js",
  llms: "LLMs",
  llm: "LLM",
  langchain: "LangChain",
  langgraph: "LangGraph",
  fastapi: "FastAPI",
  "rest apis": "REST APIs",
  aws: "AWS",
  "ci/cd": "CI/CD",
  react: "React",
  ai: "AI",
};
function display(s: string) {
  return Object.hasOwn(knownNames, s)
    ? knownNames[s]
    : s.slice(0, 1).toUpperCase() + s.slice(1);
}

export function JobCard({
  item,
  saved,
  toggle,
  learn,
}: { item: Result; learn?: (s: string) => void } & SavedProps) {
  const { job, matched, unverified, experience, group } = item;
  const booked = saved.has(job.url);
  const gap =
    learn &&
    unverified.find((s) =>
      /^(rag|mcp|langchain|langgraph|llms?|generative ai|vector databases|ai agents|agentic ai)$/i.test(
        s,
      ),
    );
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
      {group === "stretch" ? (
        <small>Stretch role · Below the listed minimum experience</small>
      ) : group === "unverified" ? (
        <small>Limited evidence of fit</small>
      ) : (
        experience === "meets" && <small>Meets minimum experience</small>
      )}
      {item.points && (
        <details className="matchReason">
          <summary>Why this match?</summary>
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
            Points order jobs within each group. Unconfirmed skills earn no
            points. These scores don’t predict hiring.
          </small>
        </details>
      )}
      {gap && (
        <button className="learn" onClick={() => learn(display(gap))}>
          <GraduationCap />
          Where can I learn {display(gap)}?<ArrowRight />
        </button>
      )}
    </article>
  );
}

export function JobCards({
  turn,
  edit,
  learn,
  ...saved
}: {
  turn: Turn;
  edit: (c: Candidate) => void;
  learn: (s: string) => void;
} & SavedProps) {
  const jobs = turn.jobs!;
  const [mode, setMode] = useState(""),
    [filter, setFilter] = useState(""),
    [top, setTop] = useState(3);
  const results = jobs.filter(
    ({ job }) =>
      (!mode || job.workMode === mode) &&
      (inCity(job.location ?? job.city ?? "", filter) ||
        [job.title, job.company, job.location, ...(job.requiredSkills || [])]
          .join(" ")
          .toLowerCase()
          .includes(filter.trim().toLowerCase())),
  );
  return (
    <div className="joblist">
      <div className="jobControls">
        <b>
          {results.length} {results.length === 1 ? "result" : "results"}
        </b>
        {turn.profile && (
          <button onClick={() => edit(turn.profile!)}>
            <PencilLine />
            Edit profile
          </button>
        )}
      </div>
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
      {results.slice(0, top).map((item) => (
        <JobCard key={item.job.url} item={item} learn={learn} {...saved} />
      ))}
      {!results.length && (
        <div className="noJobs">
          No listings confirm these filters.
          <button
            onClick={() => {
              setMode("");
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
          onClick={() => setTop(top === 3 ? results.length : 3)}
        >
          {top === 3 ? "Show all " + results.length + " results" : "Show fewer"}
          <ChevronDown />
        </button>
      )}
    </div>
  );
}
