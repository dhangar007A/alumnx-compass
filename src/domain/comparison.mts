import { rank, compareFit } from "./ranking.mts";
import { roleFor } from "./roles.mts";
import { minimumYears } from "./experience.mts";
import { studyPlan } from "./curriculum.mts";
import { matchInfo } from "./match.mts";
import type { Candidate, Job, Thread } from "../shared.mts";

// Reuse only matching fields. No file content, education or chat text.
export function reviewedProfiles(threads: Thread[]): Candidate[] {
  const profiles = new Map<string, Candidate>();
  for (const turn of threads
    .flatMap((t) => t.turns)
    .sort((a, b) => b.created.localeCompare(a.created))) {
    if (!turn.profile?.skills.length) continue;
    const { skills, targetRole, years } = turn.profile;
    const key = JSON.stringify([targetRole, years, [...skills].sort()]);
    if (!profiles.has(key)) profiles.set(key, { skills, targetRole, years });
  }
  return [...profiles.values()];
}

export function compareJobs(profile: Candidate, jobs: Job[]) {
  if (jobs.length !== 2) return;
  // Recalculate both sides, including old saved results and keyword searches.
  const sorted = rank(
    {
      skills: profile.skills,
      targetRole: profile.targetRole,
      years: profile.years,
    },
    jobs.map((job) => ({
      ...job,
      role: roleFor(job.title),
      minYears: job.experienceText
        ? minimumYears(job.experienceText)
        : job.minYears,
    })),
  );
  if (sorted.length !== 2) return;
  const [best, other] = sorted;
  const rows = jobs.map((job) =>
    sorted.find((row) => row.job.url === job.url)!,
  );
  const lessons = studyPlan(rows.flatMap((row) => row.unverified));
  if (!best.matched.length || rows.some((row) => !row.requiredCount))
    return {
      rows,
      lessons,
      reason:
        "There isn’t enough skill evidence to choose a role. Check the original requirements before deciding.",
    };
  if (compareFit(best, other) === 0)
    return {
      rows,
      lessons,
      reason:
        "Both roles have equal support in this profile. Compare the locations, work arrangements and unconfirmed skills before choosing.",
    };
  const why =
    best.role && !other.role
      ? "It aligns with your target role."
      : best.experience === "meets" && other.experience === "below"
        ? "You meet its experience minimum. For the other role, you’re " +
          matchInfo(other).requirement +
          "."
        : best.points.skills > other.points.skills
          ? `Your profile covers ${best.matched.length} of ${best.requiredCount} listed skills here, compared with ${other.matched.length} of ${other.requiredCount} for the other role.`
          : best.nearStretch && !other.nearStretch
            ? "Your role aligns and the experience gap is within a year."
            : best.matched.length > other.matched.length
              ? "More listed skills are confirmed."
              : "It has stronger evidence across role, skills and experience.";
  const caution =
    best.experience === "unknown"
      ? " Verify the minimum experience before applying."
      : best.experience === "below"
        ? " Your profile is " + matchInfo(best).requirement + "."
        : "";
  return { rows, lessons, preferred: best.job.url, reason: why + caution };
}
