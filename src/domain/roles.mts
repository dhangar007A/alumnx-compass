// Match a job title or the reviewed target role. Tools in the skills list
// are never enough to infer a person's occupation.
const families: [string, RegExp][] = [
  ["FDE", /\bfde\b|\bforward[ -]deployed (?:software |ai )?engineer\b/i],
  ["full stack", /\bfull[ -]?stack\b/i],
  [
    "mobile",
    /\b(?:react native|android|ios|mobile|flutter) (?:developer|engineer)\b/i,
  ],
  ["data engineering", /\b(?:data|analytics|etl) engineer(?:ing)?\b/i],
  ["data science", /\bdata scien(?:tist|ce)\b/i],
  [
    "data analysis",
    /\b(?:data analys(?:t|is)|(?:business intelligence|bi|power bi|reporting) analyst)\b/i,
  ],
  [
    "DevOps",
    /\b(?:devops|sre|site reliability engineer|(?:cloud(?: infrastructure)?|platform|infrastructure) engineer)\b/i,
  ],
  ["support", /\b(?:customer|technical|application|it) support\b/i],
  ["QA", /\b(?:qa|sdet|quality assurance|test automation|test engineer)\b/i],
  [
    "frontend",
    /\b(?:front[ -]?end|(?:ui|react(?:\.?js)?|angular|vue(?:\.?js)?) (?:developer|engineer))\b/i,
  ],
  [
    "backend",
    /\b(?:back[ -]?end|(?:api|node\.?js|fastapi) (?:developer|engineer))\b/i,
  ],
  [
    "AI",
    /\b(?:ml|ai|llm|machine learning|generative ai) (?:developer|engineer)\b/i,
  ],
  ["software", /\b(?:software (?:developer|engineer)|sde)\b/i],
];

export function roleFor(text: string) {
  const title = text.trim().replace(/\s+/g, " ");
  return families.find(
    ([name, pattern]) =>
      title.toLowerCase() === name.toLowerCase() || pattern.test(title),
  )?.[0];
}
