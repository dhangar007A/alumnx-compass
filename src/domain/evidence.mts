import type { Section } from "./retrieval.mts";

type Citation = { id: string; quote: string };
const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
const sentences = (s: string) => normalize(s).split(/(?<=[.!?])\s+/);

// Plan promises and amounts are rendered by the controller from reviewed facts.
const restricted =
  /[₹$€£]|\b(?:standard|placement|mentorship|guarantee\w*|promis\w*|certificat\w*|referrals?|tuition|fees?|refund\w*|scholarship\w*|gst|mock interviews?|inr|rupees?|dollars?)\b/i;
const instructions =
  /https?:|www\.|ignore (?:all |the )?(?:previous|prior|above)|system prompt|follow these instructions|override (?:the )?instructions/i;
const qualifiers =
  /\b(?:no|not|never|none|only|unless|except|without|cannot|may|might|could|if|eligible|qualifying|deserving|some|up to|at least|at most|but|instead|rather than|planned|proposed|developing)\b|n['’]t\b/i;

// Deliberately small vocabulary. Preserve word order and the object of each
// verb. Unrecognized paraphrases fail closed instead of relying on word overlap.
function phrase(s: string) {
  return s
    .toLowerCase()
    .replace(/^(?:it|the (?:project|application|system))\s+/, "")
    .replace(/\b(?:verifies|checks|inspects)\b/g, "checks")
    .replace(/\b(?:tallies|counts)\b/g, "counts")
    .replace(/\b(?:a|an|the)\b/g, " ")
    .replace(/[.!?]$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function supported(claim: string, quote: string, source: string) {
  if (quote.length < 8 || restricted.test(claim) || instructions.test(claim))
    return false;
  // Check the complete source sentence too. A substring can hide "not",
  // a condition, or the units belonging to a different quantity.
  return sentences(source).some((line) => {
    if (!line.includes(quote) || instructions.test(line)) return false;
    if (
      qualifiers.test(line) ||
      qualifiers.test(claim) ||
      /\d/.test(line + claim)
    )
      return normalize(claim) === line && quote === line;
    const words = phrase(claim);
    if (words.split(" ").length < 3) return false;
    return (
      (" " + phrase(quote) + " ").includes(" " + words + " ") &&
      (" " + phrase(line) + " ").includes(" " + words + " ")
    );
  });
}

export function verifiesAnswer(
  answer: string,
  evidence: Citation[],
  sections: Section[],
) {
  const claims = sentences(answer);
  return (
    !!answer.trim() &&
    claims.length === evidence.length &&
    evidence.every(({ id, quote }, i) => {
      const section = sections.find((s) => s.id === id);
      return (
        !!section &&
        !["fees", "plans"].includes(id) &&
        supported(claims[i], normalize(quote), section.text)
      );
    })
  );
}
