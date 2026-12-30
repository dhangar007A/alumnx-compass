import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { inCity, locations } from "../domain/locations.mts";
import { minimumYears, experienceLabel } from "../domain/experience.mts";
import { rank } from "../domain/ranking.mts";
import type { Job, Candidate, Reply, Turn } from "../shared.mts";

export function roleFor(text: string) {
  return [
    ["FDE", /\bfde\b|forward[ -]deployed (?:software )?engineer/i],
    ["full stack", /full[ -]?stack/i],
    ["frontend", /\b(?:front[ -]?end|react(?:js)?|angular)\b/i],
    ["backend", /back[ -]?end|node\.?js|fastapi/i],
    ["data science", /data scien/i],
    ["data", /\bdata\b/i],
    ["AI", /\b(ml|ai|llm)\b|machine learning/i],
    ["DevOps", /devops|cloud/i],
    ["software", /software|developer/i],
  ].find(([, re]) => (re as RegExp).test(text))?.[0] as string | undefined;
}

export function parseJobs(text: string) {
  const rows: Job[] = [];
  for (const block of text.split(/(?:^|\n)\s*\d+\.\s+(?=\*\*)/).slice(1)) {
    const title = block.match(/^\*\*(.+?)\*\*(?: at (.+))?/);
    const url = block.match(/Apply:\s*(https:\/\/[^\s]+)/i)?.[1];
    if (!title || !url || /\/mcp\//i.test(url)) continue;
    const field = (key: string) =>
      block
        .match(
          new RegExp(key + String.raw`:\s*(.+?)(?=\s*\|\s*\w+:|\r?\n|$)`, "i"),
        )?.[1]
        ?.trim();
    const exp = field("Experience"),
      loc = field("Location");
    const mode = field("Mode") || loc || "";
    rows.push({
      title: title[1],
      company: title[2]?.trim(),
      url,
      role: roleFor(title[1]),
      location: loc,
      city: loc?.split(",")[0],
      workMode: /hybrid/i.test(mode)
        ? "hybrid"
        : /\bremote\b/i.test(mode)
          ? "remote"
          : /\b(?:office|on[ -]?site)\b/i.test(mode)
            ? "onsite"
            : undefined,
      minYears: minimumYears(exp),
      experienceText: exp,
      requiredSkills: field("Skills")
        ?.split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });
  }
  if (
    !rows.length &&
    !/no (?:matching |relevant |suitable )?(?:jobs|results|matches)|couldn.t find|no .* found/i.test(
      text,
    )
  )
    throw Error("Unrecognized response");
  return rows;
}

export function portalEndpoint() {
  const u = new URL(process.env.ALUMNX_MCP_URL || "");
  if (
    u.origin !== "https://api.alumnx.com" ||
    !/^\/mcp\/.+/.test(u.pathname) ||
    u.username ||
    u.password
  )
    throw Error();
  return u;
}

export async function searchPortal(
  keyword: string,
  profile?: Candidate,
): Promise<Job[]> {
  const u = portalEndpoint();
  const client = new Client({ name: "alumnx-compass", version: "0.1.0" });
  const name = profile ? "search_jobs_by_resume" : "search_jobs_by_keyword";
  const args = profile
    ? {
        resumeText: [
          profile.targetRole,
          profile.education,
          profile.years != null
            ? experienceLabel(profile.years) + " experience"
            : "",
          "Skills: " + profile.skills.join(", "),
        ]
          .filter(Boolean)
          .join("\n"),
        topN: 15,
      }
    : { keyword, topN: 15 };
  try {
    await client.connect(
      new StreamableHTTPClientTransport(u, {
        requestInit: { redirect: "error" },
      }),
      { timeout: 8500 },
    );
    const result = await client.callTool({ name, arguments: args }, undefined, {
      timeout: 14000,
    });
    if (result.isError || !Array.isArray(result.content)) throw Error();
    const text = result.content
      .filter((x) => x.type === "text")
      .map((x) => x.text)
      .join("\n");
    if (text.includes(u.pathname)) throw Error();
    return parseJobs(text);
  } finally {
    await client.close().catch(() => {});
  }
}

type Mode = NonNullable<Job["workMode"]>;
const allModes: Mode[] = ["remote", "hybrid", "onsite"];
const modeTerm =
  /\b(?:(non|not|no|except|exclude|excluding|without|avoid|don't want|do not want)[ -]+)?(remote|hybrid|on[ -]?site)\b/gi;

export function searchTerms(q: string) {
  const places = locations(q);
  const include = new Set<Mode>(),
    exclude = new Set<Mode>();
  let lastEnd = -1,
    negated = false;
  let raw = q.replace(
    modeTerm,
    (
      match: string,
      negative: string | undefined,
      word: string,
      offset: number,
    ) => {
      const join = lastEnd < 0 ? "" : q.slice(lastEnd, offset);
      negated = !!negative || (negated && /^\s*(?:,|and|or)\s*$/i.test(join));
      lastEnd = offset + match.length;
      const mode = word.replace(/[ -]/g, "").toLowerCase() as Mode;
      (negated ? exclude : include).add(mode);
      return " ";
    },
  );
  for (const place of places) raw = raw.replace(place.text, " ");
  const keyword = raw
    .replace(
      /\b(?:on (?:the )?alumnx (?:jobs? )?portal|i(?:'m| am) (?:a fresher )?looking|i (?:want|need)|looking|that|a|an|i|there|please|me|show|find|for|are|any|can|you|search|jobs?|openings?|available|roles?|only|hiring|positions?|opportunities|which|what|in|from|near|around|based|at|location|filter|now|about|or|and|but|either|modes?)\b/gi,
      " ",
    )
    .replace(/[?!,]|\.(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 75);
  const cities = [...new Set(places.map((p) => p.name))];
  const [mode] = include;
  return {
    keyword,
    cities,
    mode: include.size === 1 ? mode : undefined,
    ...(include.size > 1 ? { modes: [...include] } : {}),
    ...(exclude.size ? { excluded: [...exclude] } : {}),
  };
}

export function searchIntent(q: string, previous?: Turn) {
  const { keyword, cities, mode, modes, excluded } = searchTerms(q);
  const refine =
    !!previous?.allJobs &&
    (/^(?:show |filter |now )?(?:all (?:jobs|roles|locations|modes)|clear filters|show more|(?:why|explain) (?:this (?:job|role|match|listing)|these (?:jobs|roles|matches)|is this (?:job|role|listing) (?:first|recommended)|the match))[.!? ]*$/i.test(
      q,
    ) ||
      (!keyword && !!(mode || modes || excluded || cities.length)));
  const informational =
    /\b(?:opening (?:time|hours?)|office(?:'s)? opening|cost|fees?|prices?|charges?|salary|salaries)\b/i.test(
      q,
    ) ||
    /guarantee|placement|difference|mean\b|curriculum|career advice|interview prep|hiring managers?|referral|\bvs\.?\b|versus/i.test(
      q,
    ) ||
    (/\bportal\b/i.test(q) &&
      !/\b(?:find|search|show|openings?|hiring|vacancies)\b/i.test(q));
  const find =
    !informational &&
    /\b(jobs?|openings?|vacancies|internships?|positions?|roles?|hiring|opportunities)\b/i.test(
      q,
    ) &&
    (!/\b(what|which|why|how|explain|compare|learn|become|describe)\b/i.test(
      q,
    ) ||
      /\b(openings?|hiring|available|apply|vacancies|match|fit|suit|open roles?|open jobs?|(?:what|which) (?:jobs|roles|positions) (?:are|can))\b/i.test(
        q,
      ));
  return { find, refine };
}

function resolveModes(terms: ReturnType<typeof searchTerms>, prior?: Turn) {
  const previous =
    prior?.workModes ?? (prior?.workMode ? [prior.workMode] : undefined);
  const include = terms.modes ?? (terms.mode ? [terms.mode] : undefined);
  const { excluded } = terms;
  if (!excluded) return include ?? previous;
  const allowed = include ?? previous ?? allModes;
  return allowed.filter((mode) => !excluded.includes(mode));
}

export async function discover(
  q: string,
  profile?: Candidate,
  previous?: Turn,
): Promise<Reply> {
  const refine = !profile && searchIntent(q, previous).refine;
  const candidate = refine ? previous?.profile : profile;
  if (!candidate && !refine && (/@|https?:|\d{8}/i.test(q) || q.length > 110))
    return {
      topic: "Jobs",
      answer:
        "Please give me just the role or skill to search, without contact details. For example, “Find Python jobs”.",
    };
  const terms = searchTerms(q);
  const keyword = refine
    ? previous?.keyword
    : terms.keyword ||
      (previous?.awaitingKeyword ? previous.keyword : undefined);
  const reset = /\b(all (jobs|roles)|clear filters)\b/i.test(q);
  const carry =
    !profile && (refine || previous?.awaitingKeyword) && !reset
      ? previous
      : undefined;
  const modes = resolveModes(terms, /all modes/i.test(q) ? undefined : carry);
  if (modes?.length === 0)
    return {
      topic: "Jobs",
      answer:
        "Those filters conflict. Which work mode should I use — remote, hybrid or onsite?",
      awaitingKeyword: !refine,
      awaitingMode: true,
      keyword,
      cities: terms.cities.length ? terms.cities : carry?.cities,
    };
  const mode = modes?.length === 1 ? modes[0] : undefined;
  const modeLabel = modes?.join(" or ");
  const cities = terms.cities.length
    ? terms.cities
    : !/all locations/i.test(q)
      ? carry?.cities
      : undefined;
  if (!candidate && !keyword && !refine)
    return {
      topic: "Jobs",
      awaitingKeyword: true,
      workMode: mode,
      workModes: modes,
      cities,
      answer:
        "Which role or skill should I search for? Try “Python jobs” or attach a resume for a personalized shortlist.",
    };
  try {
    // Reparse older shortlists from their original labels on refinement.
    // Saved history stays unchanged, even if it used an earlier parser.
    const raw = refine
      ? previous!.allJobs!.map((job) => ({
          ...job,
          role: roleFor(job.title) ?? job.role,
          minYears: job.experienceText
            ? minimumYears(job.experienceText)
            : job.minYears,
        }))
      : await searchPortal(keyword || "", candidate);
    const normalized = {
      ...candidate,
      skills: candidate?.skills ?? [],
      targetRole: roleFor(candidate?.targetRole || keyword || ""),
    };
    const safe = rank(normalized, raw);
    const allJobs = candidate
      ? safe.map((x) => x.job)
      : raw.filter((j) => safe.some((x) => x.job === j));
    const filtered = allJobs.filter(
      (j) =>
        (!modes || (!!j.workMode && modes.includes(j.workMode))) &&
        (!cities?.length ||
          cities.some((city) => inCity(j.location ?? j.city ?? "", city))),
    );
    const filters = [
      modeLabel,
      cities?.length ? "in " + cities.join(" or ") : undefined,
    ]
      .filter(Boolean)
      .join(" ");
    const jobs = candidate
      ? rank(normalized, filtered)
      : filtered.map((job) => ({
          job,
          matched: [],
          unverified: [],
          experience: "unknown",
          group: "search",
        }));
    let answer = jobs.length
      ? candidate
        ? "I ranked the listings by skills, role and experience. Open a role to check its full requirements."
        : "Here are the results from Alumnx Jobs for “" + keyword + "”."
      : filters && raw.length
        ? "No listings in this shortlist explicitly match " +
          filters +
          ". Say “show all jobs” to remove the filters."
        : "No matching listings were returned. Try another skill or a broader role.";
    if (jobs.length && filters)
      answer =
        "Showing only " +
        (modeLabel ? modeLabel + " " : "") +
        "listings" +
        (cities?.length ? " in " + cities.join(" or ") : "") +
        " from this shortlist.";
    if (jobs.length && /why |explain/i.test(q)) {
      const first = jobs[0];
      const n = first.matched.length + first.unverified.length;
      const skills = n
        ? first.matched.length +
          " of " +
          n +
          " listed skills match your profile."
        : "The listing gives no skill requirements.";
      const exp =
        first.experience === "unknown"
          ? "I can’t compare experience."
          : first.experience === "meets"
            ? "You meet the listed minimum experience."
            : "Your experience is below the listed minimum.";
      answer = candidate
        ? "For " +
          first.job.title +
          ", " +
          skills +
          " " +
          exp +
          " Expand “Why this match?” for the ranking breakdown."
        : "These are in the portal’s original search order. Upload a resume for a personal comparison.";
    }
    return {
      topic: "Jobs",
      answer,
      profile: candidate,
      keyword,
      allJobs,
      workMode: mode,
      workModes: modes,
      cities,
      jobs,
      missing: !jobs.length,
    };
  } catch {
    return {
      topic: "Jobs",
      answer:
        "I couldn’t reach or verify Alumnx Jobs. You can retry the search or keep asking about programs.",
      missing: true,
      retry: true,
      profile: candidate,
    };
  }
}
