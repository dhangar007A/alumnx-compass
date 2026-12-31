import { roleFor } from "./roles.mts";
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
  ["rest api", "rest"],
  ["rest apis", "rest"],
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
export function canonical(s: string) {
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

export function uniqueListings<T extends Listing>(listings: T[]) {
  const seen = new Set<string>();
  return listings.filter((job) => {
    if (!portalLink(job.url) || !job.title.trim()) return false;
    const key = new URL(job.url);
    key.hash = "";
    if (seen.has(key.href)) return false;
    seen.add(key.href);
    return true;
  });
}

export function rank<T extends Listing>(profile: Profile, listings: T[]) {
  const evidence = new Set(profile.skills.map(canonical).filter(Boolean));
  const target = roleFor(profile.targetRole ?? "");
  const eligible = listings.filter(
    (job) =>
      (!profile.remoteOnly || job.workMode === "remote") &&
      (!profile.cityOnly ||
        inCity(job.location ?? job.city ?? "", profile.cityOnly)),
  );
  const ranked = uniqueListings(eligible).map((job) => {
    const required = [
      ...new Set((job.requiredSkills ?? []).map(canonical).filter(Boolean)),
    ];
    const matched = required.filter((s) => evidence.has(s));
    const unverified = required.filter((s) => !evidence.has(s));
    const family = roleFor(job.title) ?? roleFor(job.role ?? "");
    const role = target && family ? target === family : null;
    const gapMonths =
      profile.years == null || job.minYears == null
        ? undefined
        : Math.max(
            0,
            Math.round(job.minYears * 12) - Math.round(profile.years * 12),
          );
    const experience =
      gapMonths == null ? "unknown" : gapMonths ? "below" : "meets";
    const points = {
      skills: required.length ? (60 * matched.length) / required.length : 0,
      role: role ? 25 : 0,
      experience: experience === "meets" ? 15 : 0,
    };
    // A direct match needs a matching role and at least half the skill list.
    // A near stretch keeps its place ahead of cross-role suggestions.
    const aligned = role === true && matched.length * 2 >= required.length;
    const group = !matched.length
      ? "unverified"
      : experience === "below"
        ? "stretch"
        : aligned
          ? "relevant"
          : "transferable";
    const nearStretch =
      group === "stretch" && aligned && gapMonths != null && gapMonths <= 12;
    const total = points.skills + points.role + points.experience;
    return {
      job,
      matched,
      unverified,
      requiredCount: required.length,
      role,
      experience,
      points,
      gapMonths,
      nearStretch,
      family,
      target,
      total,
      group,
    };
  });
  return ranked.sort(compareFit);
}
type Fit = {
  group: string;
  nearStretch: boolean;
  total: number;
  matched: string[];
};
function priority(item: Fit) {
  if (item.group === "relevant") return 0;
  if (item.nearStretch) return 1;
  if (item.group === "transferable") return 2;
  if (item.group === "stretch") return 3;
  return 4;
}
// Stable sorting preserves portal order when the evidence is identical.
export function compareFit(a: Fit, b: Fit) {
  return (
    priority(a) - priority(b) ||
    b.total - a.total ||
    b.matched.length - a.matched.length
  );
}
