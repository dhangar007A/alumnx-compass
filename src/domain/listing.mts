import type { JobView, Reply, Turn } from "../shared.mts";
import { display, matchInfo } from "./match.mts";
import { studyPlan } from "./curriculum.mts";
import { experienceLabel } from "./experience.mts";

const ordinals = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
  "eleventh",
  "twelfth",
  "thirteenth",
  "fourteenth",
  "fifteenth",
];
function position(text: string) {
  const numbered = text.match(
    /(?:\b(?:job|role|listing|result|option|position)\s*(?:number\s*)?#?\s*|#)(\d+)\b|\b(\d+)(?:st|nd|rd|th) (?:job|role|one|listing|result)\b/i,
  );
  if (numbered) return Number(numbered[1] || numbered[2]) - 1;
  for (const ordinal of text.matchAll(
    /\b([a-z]+) (?:job|role|one|listing|result|option)\b/g,
  )) {
    if (ordinals.includes(ordinal[1])) return ordinals.indexOf(ordinal[1]);
  }
}

export function listingIntent(question: string) {
  const q = question.trim().toLowerCase();
  const index = position(q);
  const direct =
    /\b(?:this|that|the) (?:job|role|match|listing|position|company)\b|\b(?:it|its)\b/.test(
      q,
    );
  if (
    index == null &&
    /\b(?:program|course|week|mentorship|accelerator|plan|cohort|curriculum|fees?|workshops?)\b/.test(
      q,
    )
  )
    return;
  if (index == null && /^(?:show|find|search|filter)\b/.test(q)) return;
  if (
    /\b(?:salary|pay range|compensation|benefits|deadline|visa|sponsor|eligibility|guarantee)\b/.test(
      q,
    ) &&
    (direct || index != null)
  )
    return "unknown";
  if (
    /\b(?:learn|practi[sc]e|study|improve)\b/.test(q) &&
    /\b(?:gaps?|missing|these skills|those skills|skills for)\b/.test(q)
  )
    return "learn";
  if (
    /\b(?:skills?|gaps?|missing|requirements?)\b/.test(q) &&
    (direct ||
      index != null ||
      /what.*(?:missing|skills|gaps)|which skills/.test(q))
  )
    return "skills";
  if (
    /\b(?:experience|years|minimum)\b/.test(q) &&
    (direct || index != null || /experience.*required/.test(q))
  )
    return "experience";
  if (
    (direct || index != null) &&
    /\b(?:remote|hybrid|onsite|on-site|location|where|city|based|work mode)\b/.test(
      q,
    )
  )
    return "location";
  if (
    index != null ||
    /^(?:why|explain|tell me about) (?:this (?:role|job|match|listing)|the match|is this (?:job|role|listing) (?:first|recommended))\b/.test(
      q,
    ) ||
    (direct && /\b(?:apply|fit|company|hiring|match)\b/.test(q))
  )
    return "overview";
}

// Only offsets into an owned, saved turn cross the API. Never use a title,
// profile, link or skill list supplied as part of the question as evidence.
export function answerListing(
  question: string,
  history: Turn[],
  view: JobView,
): Reply {
  const source = history.find((t) => t.id === view.turnId);
  const intent = listingIntent(question);
  const invalid: Reply = {
    topic: "Jobs",
    answer:
      "I can’t identify that listing. Choose a visible job in the shortlist.",
    missing: true,
  };
  if (
    !source?.jobs ||
    !intent ||
    view.visible.some(
      (i, k) => !source.jobs?.[i] || (k > 0 && i <= view.visible[k - 1]),
    )
  )
    return invalid;
  const previous = history.at(-1)?.jobRef;
  const pos = position(question.toLowerCase());
  const index =
    pos != null
      ? view.visible[pos]
      : previous?.turnId === view.turnId &&
          view.visible.includes(previous.index)
        ? previous.index
        : view.visible[0];
  const item = source.jobs[index];
  if (!item) return invalid;
  const { job, matched, unverified } = item;
  const title = job.title + (job.company ? " at " + job.company : "");
  const reply = (text: string): Reply => ({
    topic: "Jobs",
    jobRef: { turnId: source.id, index },
    answer: title + "\n\n" + text,
  });
  const location = [
    job.location || job.city || "Location not listed",
    job.workMode ? display(job.workMode) : "Work mode not listed",
  ].join(" · ");
  const info = matchInfo(item);
  const experience =
    job.experienceText ||
    (job.minYears != null
      ? experienceLabel(job.minYears)
      : "Minimum not listed");
  const years = experience + (item.points ? " · " + info.requirement : "");
  const count = matched.length + unverified.length;
  const skills = job.requiredSkills?.length
    ? job.requiredSkills.join(", ")
    : "No skills listed";
  if (intent === "unknown")
    return {
      ...reply(
        "I can’t verify that detail from this saved listing. Check the original posting.",
      ),
      missing: true,
    };
  if (intent === "location") return reply(location);
  if (intent === "experience") return reply("Experience · " + years);
  if (!source.profile || !item.points)
    return reply(
      [
        location,
        "Experience · " + experience,
        "Skills · " + skills,
        "Keyword results follow portal order. Review a profile to check personal skill gaps.",
      ].join("\n"),
    );
  if (intent === "learn") {
    const plan = studyPlan(unverified);
    if (!plan.length)
      return {
        ...reply(
          unverified.length
            ? "I couldn’t verify a curriculum activity for " +
                unverified.map(display).join(", ") +
                "."
            : count
              ? "No unconfirmed skills in this listing."
              : "This listing gives no skills to compare.",
        ),
        missing: !!unverified.length,
      };
    const excerpt = plan.map((l) => l.text).join("\n");
    const other = unverified.filter(
      (skill) => !plan.some((l) => l.gaps.includes(skill)),
    );
    return {
      ...reply(
        excerpt +
          (other.length
            ? "\nNo verified activity for " +
              other.map(display).join(", ") +
              "."
            : ""),
      ),
      sources: [
        {
          id: "curriculum",
          page: 6,
          heading: "Weekly curriculum and capstone",
          excerpt,
        },
      ],
    };
  }
  const summary = count
    ? matched.length + " of " + count + " listed skills match your profile."
    : "No skills are listed.";
  if (intent === "skills")
    return reply(
      [
        summary,
        matched.length ? "Confirmed · " + matched.map(display).join(", ") : "",
        unverified.length
          ? "Unconfirmed · " + unverified.map(display).join(", ")
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  return reply(
    [info.label + " · " + years, location, summary, info.rationale].join("\n"),
  );
}
