import { experienceLabel } from "./experience.mts";
import type { Result } from "../shared.mts";

// Keep the explanation in chat and in saved cards consistent. Older chat
// records may have points but no parsed families or month difference.
export function matchInfo(item: Result) {
  const { group, role, target, family, experience, gapMonths } = item;
  const label =
    group === "stretch"
      ? "Stretch role"
      : group === "unverified"
        ? "Limited evidence"
        : group === "transferable"
          ? role === true
            ? "Partial match"
            : "Transferable skills"
          : role && item.matched.length
            ? "Role match"
            : "Skill overlap";
  let rationale: string;
  if (!item.matched.length) {
    rationale = item.unverified.length
      ? "Your profile confirms none of the listed skills."
      : "The listing does not specify skills.";
  } else if (role && target) {
    rationale = "This fits your target role in " + target + ".";
    if (item.nearStretch)
      rationale +=
        " It ranks ahead of transferable roles because you match at least half the skills and the experience gap is at most one year.";
    if (group === "transferable")
      rationale += " Fewer than half of the listed skills are confirmed.";
  } else if (role === false && family && target) {
    rationale =
      "The listing is in " + family + ". Your target is " + target + ".";
  } else if (role == null) {
    rationale = target
      ? "I couldn’t identify the listing’s role family."
      : "No target role was identified for comparison.";
  } else {
    rationale = role
      ? "The role matches your target."
      : "The listing is in a different role family.";
  }
  const requirement =
    experience === "meets"
      ? "Meets the experience minimum"
      : experience === "below"
        ? gapMonths
          ? experienceLabel(gapMonths / 12) + " below the minimum"
          : "Below the experience minimum"
        : "Experience unverified";
  return { label, rationale, requirement };
}

const knownNames: Record<string, string> = {
  rag: "RAG",
  "rag evaluation": "RAG evaluation",
  "ai agents": "AI agents",
  "llm apis": "LLM APIs",
  "graph rag": "Graph RAG",
  mcp: "MCP",
  sql: "SQL",
  javascript: "JavaScript",
  typescript: "TypeScript",
  postgresql: "PostgreSQL",
  "node.js": "Node.js",
  llms: "LLMs",
  llm: "LLM",
  langchain: "LangChain",
  crewai: "CrewAI",
  "google adk": "Google ADK",
  langgraph: "LangGraph",
  fastapi: "FastAPI",
  "rest apis": "REST APIs",
  rest: "REST",
  "power bi": "Power BI",
  "next.js": "Next.js",
  "ci/cd": "CI/CD",
  aws: "AWS",
  react: "React",
  ai: "AI",
};
export function display(s: string) {
  return Object.hasOwn(knownNames, s)
    ? knownNames[s]
    : s.slice(0, 1).toUpperCase() + s.slice(1);
}
