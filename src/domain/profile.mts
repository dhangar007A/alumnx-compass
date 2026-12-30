import { experienceEstimate } from "./experience.mts";
const skills = [
  "JavaScript",
  "TypeScript",
  "Python",
  "Java",
  "C++",
  "C#",
  "Go",
  "Rust",
  "SQL",
  "HTML",
  "CSS",
  "PHP",
  "Kotlin",
  "React",
  "Vue",
  "Angular",
  "Next.js",
  "Node.js",
  "Express",
  "Fastify",
  "FastAPI",
  "Django",
  "Flask",
  "Spring Boot",
  "REST",
  "GraphQL",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "Git",
  "Docker",
  "Kubernetes",
  "AWS",
  "Azure",
  "GCP",
  "Linux",
  "CI/CD",
  "Excel",
  "Power BI",
  "Tableau",
  "Pandas",
  "NumPy",
  "PyTorch",
  "TensorFlow",
  "Scikit-learn",
  "Machine Learning",
  "Deep Learning",
  "Computer Vision",
  "NLP",
  "LLM",
  "RAG",
  "MCP",
  "Generative AI",
  "LangChain",
  "LangGraph",
  "Gemini",
  "OpenAI",
  "Figma",
  "UX",
  "Tailwind",
  "Data Science",
  "Data Analysis",
  "Spark",
];
const tokens = skills.map((name) => ({
  name,
  pattern: new RegExp(
    "(?:^|[^a-z0-9])" + name.replace(/[+.]/g, "\\$&") + "(?=$|[^a-z0-9])",
    "i",
  ),
}));
// Avoid treating a goal or a denial as work experience. Keep positive clauses
// that follow a contrast, e.g. "No AWS experience, but built Azure services".
const unsupported =
  /\b(?:want to learn|hoping to learn|plan to learn|interested in learning|no (?:prior )?(?:experience|knowledge|exposure)(?: (?:in|with|of|to))?|not (?:yet )?(?:familiar|experienced) with|(?:have not|haven't|never|not) (?:yet )?(?:used|worked with|worked in|built with|learned)|no hands-on experience|no background in|not proficient in|no\b(?=.{0,50}\bexperience\b))\b/i;

function normalizeSkills(text: string) {
  return text
    .replace(/\breact[. ]?js\b/gi, "React")
    .replace(/\bvue[. ]?js\b/gi, "Vue")
    .replace(/\bnext[. ]?js\b/gi, "Next.js")
    .replace(/\bnode[. ]?js\b/gi, "Node.js")
    .replace(/(?<![.\w])JS\b/gi, "JavaScript")
    .replace(/(?<![.\w])TS\b/gi, "TypeScript")
    .replace(/\bK8s\b/gi, "Kubernetes")
    .replace(/\bpostgres\b/gi, "PostgreSQL")
    .replace(/\bLLMs\b/gi, "LLM")
    .replace(/\bretrieval[ -]augmented generation\b/gi, "RAG")
    .replace(/\bmodel context protocol\b/gi, "MCP");
}

function hasGo(line: string) {
  // A language in a list or a technical phrase, not “go to work”.
  return (
    /\bgolang\b/i.test(line) ||
    /(?:^|[,;:|/•])\s*go\s*(?=$|[,;|/•.(])/i.test(line) ||
    /\bgo (?:programming|language|developer|engineer|services?|microservices?|backend|modules?|runtime|apis?)\b/i.test(
      line,
    ) ||
    /\b(?:using|with|in|learned|used|skills?:?)\s+Go\b(?![- ]to\b)/.test(line)
  );
}

export function extractProfile(text: string) {
  // PDF text often wraps between the denial and the skill. Join continuations
  // before splitting clauses, without swallowing a new heading or bullet.
  const joined = text.replace(
    /\b(never|not|worked|with|using|to|in|or|and|learn|have|experience|knowledge|of)[ \t]*(?:\r?\n[ \t]*)+(?=[a-z0-9])(?![a-z ]{1,25}:)/gi,
    "$1 ",
  );
  const lines = normalizeSkills(joined)
    .split(/\n|[.;!?]\s+|\b(?:but|however|whereas)\b/i)
    .map((line) => line.split(unsupported, 1)[0].trim())
    .filter(Boolean);
  const found = tokens
    .filter(({ name, pattern }) =>
      lines.some((line) => (name === "Go" ? hasGo(line) : pattern.test(line))),
    )
    .map((s) => s.name);
  const education =
    text.match(/\bB\.E\.(?=\s|$)/i)?.[0] ??
    text.match(
      /\b(?:B\.?\s?Tech|M\.?\s?Tech|B\.?Sc|M\.?Sc|BCA|MCA|MBA|PhD|Bachelors?|Masters?|B\.E)\b/i,
    )?.[0];
  const targetRole = text.match(
    /\b(?:FDE|SRE|(?:forward[ -]?deployed(?: software)?|full[ -]?stack|front[ -]?end|back[ -]?end|AI|ML|software|data|cloud(?: infrastructure)?|DevOps|machine learning|business intelligence|BI|site reliability|platform|UI|API)\s+(?:engineer|developer|analyst|scientist))\b/i,
  )?.[0];
  const experience = experienceEstimate(text);
  return {
    skills: found,
    years: experience?.years,
    experienceEvidence: experience?.evidence,
    education,
    targetRole,
  };
}
