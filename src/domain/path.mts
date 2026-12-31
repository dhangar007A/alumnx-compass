import { canonical } from "./ranking.mts";
import { studyPlan } from "./curriculum.mts";

export const goals = [
  {
    title: "Build an AI agent",
    skills: ["llm", "ai agents", "guardrails", "mcp"],
  },
  {
    title: "Build a RAG assistant",
    skills: ["llm", "embeddings", "rag", "hybrid retrieval", "rag evaluation"],
  },
  {
    title: "Connect agents to tools",
    skills: ["ai agents", "agent memory", "guardrails", "mcp"],
  },
];

export function learningPath(requirements: string[], skills: string[]) {
  const known = new Set(skills.map(canonical));
  const targets = [...new Set(requirements.map(canonical).filter(Boolean))];
  const covered = targets.filter((s) => known.has(s));
  const gaps = targets.filter((s) => !known.has(s));
  const steps = studyPlan(gaps);
  const unmapped = gaps.filter((s) => !steps.some((l) => l.gaps.includes(s)));
  return { targets, covered, gaps, steps, unmapped };
}
