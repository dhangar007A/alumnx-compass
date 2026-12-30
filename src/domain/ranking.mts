import { inCity } from "./locations.mts";
/** Pure ranking over normalized evidence. No assumptions about the remote wire format. */
export type Profile = {
  skills: string[];
  years?: number;
  targetRole?: string;
  remoteOnly?: boolean;
  cityOnly?: string;
};
export type Listing = {
  url: string;
  title: string;
  role?: string;
  city?: string;
  location?: string;
  workMode?: "remote" | "hybrid" | "onsite";
  requiredSkills?: string[];
  minYears?: number;
};
const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const aliases = new Map([
  ["nodejs", "node.js"],
  ["node js", "node.js"],
  ["js", "javascript"],
  ["postgres", "postgresql"],
  ["react.js", "react"],
  ["reactjs", "react"],
  ["react js", "react"],
  ["vue.js", "vue"],
  ["vuejs", "vue"],
  ["vue js", "vue"],
  ["nextjs", "next.js"],
  ["next js", "next.js"],
  ["ts", "typescript"],
  ["k8s", "kubernetes"],
  ["golang", "go"],
  ["llms", "llm"],
  ["retrieval augmented generation", "rag"],
  ["model context protocol", "mcp"],
]);
function canonical(s: string) {
  const name = clean(s);
  return aliases.get(name) ?? name;
}
function portalLink(url: string) {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      !parsed.username &&
      !parsed.password &&
      !/[\s\\\u0000-\u001f]/.test(url)
    );
  } catch {
    return false;
  }
}

export function rank(profile: Profile, listings: Listing[]) {
  const evidence = new Set(profile.skills.map(canonical).filter(Boolean));
  const seen = new Set<string>();
  const ranked = [];
  for (const job of listings) {
    if (!portalLink(job.url) || !job.title.trim()) continue;
    if (profile.remoteOnly && job.workMode !== "remote") continue;
    if (
      profile.cityOnly &&
      !inCity(job.location ?? job.city ?? "", profile.cityOnly)
    )
      continue;
    const key = new URL(job.url);
    key.hash = "";
    if (seen.has(key.href)) continue;
    seen.add(key.href);
    const required = [
      ...new Set((job.requiredSkills ?? []).map(canonical).filter(Boolean)),
    ];
    const matched = required.filter((s) => evidence.has(s));
    const unverified = required.filter((s) => !evidence.has(s));
    const role =
      profile.targetRole && job.role
        ? clean(profile.targetRole) === clean(job.role)
        : null;
    const experience =
      profile.years == null || job.minYears == null
        ? "unknown"
        : Math.round(profile.years * 12) >= Math.round(job.minYears * 12)
          ? "meets"
          : "below";
    const points = {
      skills: required.length ? (60 * matched.length) / required.length : 0,
      role: role ? 25 : 0,
      experience: experience === "meets" ? 15 : 0,
    };
    // Experience alone is insufficient evidence of relevance.
    const group =
      !matched.length && !role
        ? "unverified"
        : experience === "below"
          ? "stretch"
          : "relevant";
    const total = points.skills + points.role + points.experience;
    ranked.push({
      job,
      matched,
      unverified,
      requiredCount: required.length,
      role,
      experience,
      points,
      total,
      group,
    });
  }
  const order = ["relevant", "stretch", "unverified"];
  return ranked.sort(
    (a, b) =>
      order.indexOf(a.group) - order.indexOf(b.group) ||
      b.total - a.total ||
      b.matched.length - a.matched.length ||
      a.job.url.localeCompare(b.job.url),
  );
}
