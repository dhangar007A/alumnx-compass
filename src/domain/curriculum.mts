// Page 6 of the overview, ordered by week. The same text backs citations and
// individual project answers in both index modes.
export const curriculum = [
  {
    topic: "Week 1 covers generative AI, LLM foundations and APIs.",
    project: "an eCommerce chatbot",
  },
  {
    topic:
      "Week 2 covers AI agents, LangChain, LangGraph, CrewAI, Google ADK, Agno, agent observability and evaluation.",
    project: "a pet store WhatsApp agent",
  },
  {
    topic:
      "Week 3 covers production applications, memory, deployment and guardrails.",
    project: "the Agentic App",
  },
  {
    topic: "Week 4 covers RAG, embeddings, vector databases and chunking.",
    project: "a RAG chatbot",
  },
  {
    topic:
      "Week 5 covers RAG evaluation, observability, hybrid retrieval, graph RAG and security.",
    project: "a knowledge base",
  },
  {
    topic: "Week 6 covers integration with MCP.",
    project:
      "the MCP Toolbox using local and remote servers, connect agents and secure the servers",
  },
] as const;
export const weeks = curriculum.map(
  ({ topic, project }) => topic + " You build " + project + ".",
);
export function weekProject(week: number) {
  return (
    "In week " + week + ", you build " + curriculum[week - 1].project + "."
  );
}

// Use exact, reviewed skill names. The broader question router can match
// phrases that are insufficient evidence for a specific skill recommendation.
const lessons = [
  ["llm", "llms", "generative ai", "llm apis"],
  [
    "langchain",
    "langgraph",
    "crewai",
    "google adk",
    "agno",
    "ai agents",
    "agent observability",
  ],
  ["guardrails", "agent memory"],
  ["rag", "embeddings", "vector databases", "chunking"],
  ["rag evaluation", "hybrid retrieval", "graph rag"],
  ["mcp"],
];
export function studyPlan(skills: string[]) {
  return lessons.flatMap((names, i) => {
    const gaps = [...new Set(skills.filter((skill) => names.includes(skill)))];
    return gaps.length ? [{ week: i + 1, gaps, text: weeks[i] }] : [];
  });
}
// A week refers to the immediately preceding, unambiguous curriculum reply.
// No search of older messages after a change of subject.
const names = [
  "one first",
  "two second",
  "three third",
  "four fourth",
  "five fifth",
  "six sixth",
];
const topics = [
  /\bllms?\b|generative ai|ecommerce chatbot/i,
  /\b(?:crewai|crew ai|google adk|agno|langchain|langgraph|agentic ai|ai agents|agent (?:observability|evals?|evaluation))\b/i,
  /production applications?|agent memory|guardrails|spec.driven development/i,
  /\brag\b|retrieval[ -]augmented generation|vector databases?|embeddings|chunking/i,
  /knowledge bases?|rag (?:evaluation|evals?|observability|security)|(?:evaluation|observability|security) (?:of|in|for) rag|hybrid (?:rag|retrieval)|graph rag|agentic rag/i,
  /\bmcp\b|model context protocol/i,
];
export function curriculumWeeks(
  question: string,
  previous?: number,
): number[] | "clarify" | undefined {
  if (previous) {
    if (
      /^(?:and )?(?:what comes next|what follows(?: that)?|what about the next one|what about the one after that|next)[?.! ]*$/i.test(
        question,
      )
    )
      return [previous + 1];
    if (
      /^(?:and )?(?:what came before(?: that)?|what about the previous one)[?.! ]*$/i.test(
        question,
      )
    )
      return [previous - 1];
    if (
      /^what (?:do|will) (?:we|i) (?:build|make|create)(?: then| there)?[?.! ]*$/i.test(
        question,
      )
    )
      return [previous];
  }
  if (
    /\b(?:price|fees?|cost|money|refund|salary|workshops?|exams?|interviews?|certificates?)\b/i.test(
      question,
    )
  )
    return;
  const relative = question.match(
    /\b(?:that|this|same|following|next|previous|prior) week\b/i,
  );
  if (
    relative &&
    !/\b(?:job|opening|start|date|cohort|batch|available|join|session|schedule)\b/i.test(
      question,
    )
  ) {
    if (!previous) return "clarify";
    const delta = /next|following/i.test(relative[0])
      ? 1
      : /previous|prior/i.test(relative[0])
        ? -1
        : 0;
    return [previous + delta];
  }
  const numbered = [
    ...question.matchAll(
      /\b(?:week\s+(one|two|three|four|five|six|\d+)|(first|second|third|fourth|fifth|sixth)\s+week)\b/gi,
    ),
  ];
  if (
    numbered.length &&
    previous &&
    /\bis (?:it|that) (?:taught|covered|introduced) in week\b/i.test(question)
  )
    return [previous];
  if (
    numbered.length &&
    /\b(?:taught|covered|introduced) in week\b/i.test(question)
  ) {
    const matching = topicWeeks(question);
    if (matching.length) return matching;
  }
  if (numbered.length)
    return numbered.map((m) => {
      const word = (m[1] || m[2]).toLowerCase();
      return (
        Number(word) ||
        names.findIndex((pair) => pair.split(" ").includes(word)) + 1
      );
    });
  const asksWeek = /\b(which|what) weeks?\b/i.test(question);
  if (
    !asksWeek &&
    !(previous && /^(?:what about|how about|and)\b/i.test(question)) &&
    !/\b(?:where can i learn|when .*(?:learn|study|cover|teach)|learn (?:rag|mcp|crewai|google adk|agno)|do (?:we|you) (?:cover|teach|study|learn))\b/i.test(
      question,
    )
  )
    return;
  const weeks = topicWeeks(question);
  if (!weeks.length && /\bevaluations?\b/i.test(question)) return [2, 5];
  return weeks.length || asksWeek ? weeks : undefined;
}

function topicWeeks(question: string) {
  // Specialized RAG topics belong to week 5, the fundamentals to week 4.
  return topics.flatMap((re, i) =>
    re.test(question) && !(i === 3 && topics[4].test(question)) ? [i + 1] : [],
  );
}
