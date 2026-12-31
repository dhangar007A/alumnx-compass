import { readFileSync } from "node:fs";
import { existsSync } from "node:fs";
import { respond } from "../src/server/agent.mts";
import type { Turn } from "../src/shared.mts";

// No credentials, no remote searches, even if the intent router regresses.
delete process.env.ALUMNX_MCP_URL;
type Scenario = [string[], string, ...RegExp[]];
const cases: Scenario[] = [
  [
    [
      "Which programs are available?",
      "Does the lower-priced option include practice interviews?",
    ],
    "plans fees",
    /standard/i,
    /no mock interviews/i,
    /placement support/i,
  ],
  [
    [
      "Compare the Accelerator plans",
      "What is the difference in fees between the two tiers?",
    ],
    "fees",
    /4,?940/,
  ],
  [["Tell me about mentorship", "What about its price?"], "fees", /1,25,000/],
  [
    ["How much does mentorship cost?", "How many seats are there?"],
    "mentoring",
    /five|5/i,
  ],
  [["What is the fee?", "Placement Support"], "fees", /25,000/],
  [
    ["How many hours a day should I budget for learning?"],
    "schedule",
    /4.5 hours/i,
    /weekday/i,
  ],
  [
    ["When can I ask a teaching assistant for help?"],
    "schedule",
    /11 AM/i,
    /5.7 PM/i,
  ],
  [
    ["Which week teaches retrieval augmented generation?"],
    "curriculum",
    /week 4.{0,18}rag/i,
  ],
  [
    ["When do we learn about model context protocol?"],
    "curriculum",
    /week 6/i,
    /mcp/i,
  ],
  [["Can you guarantee a placement?"], "plans", /does not guarantee/i],
  [["Who leads Alumnx AI Labs?"], "founder", /vijender/i, /CEO/],
  [["How can I get in touch with Alumnx?"], "contact", /support@alumnx.com/i],
  [["What does an FDE do for a customer?"], "roles", /deploy/i, /customer/i],
  [
    ["What should hiring managers see in my portfolio?"],
    "portfolio",
    /readme/i,
    /evaluat/i,
  ],
  [
    ["Is prior programming knowledge required for the Accelerator?"],
    "accelerator",
    /comfortable programming/i,
  ],
  [["How much does it cost?"], "clarify", /which/i, /standard/i, /mentorship/i],
  [["How much is the cancellation fee for the Accelerator?"], "missing"],
  [["Do you provide housing during the Accelerator?"], "missing"],
  [["Is a salary of 20 LPA promised?"], "missing"],
  [["Can I cancel my plan for a refund?"], "missing"],
  [
    ["Tell me about the Accelerator", "How much does the AWS exam cost?"],
    "missing",
  ],
  [["Which week teaches quantum computing?"], "missing"],
  [["When does the next corporate workshop start?"], "missing"],
  [["Is travel covered in the Accelerator fee?"], "missing"],
  [["What are the office hours of the visa desk?"], "missing"],
];
const suite = process.argv.includes("--learner")
  ? "learner"
  : process.argv.includes("--planner")
    ? "planner"
    : process.argv.includes("--release")
      ? "release"
      : process.argv.includes("--grounding")
        ? "grounding"
        : "review";
const review = process.argv.includes("--review") || suite !== "review";
const additional: Scenario[] = review
  ? (
      JSON.parse(
        readFileSync(new URL("./" + suite + ".json", import.meta.url), "utf8"),
      ) as [string[], string, string[]][]
    ).map(([prompts, id, facts]) => [
      prompts,
      id,
      ...facts.map((f) => new RegExp(f, "i")),
    ])
  : [];
const totals = new Map<string, number[]>();
console.log(
  existsSync("private/knowledge.json") &&
    process.env.COMPASS_INDEX !== "bundled"
    ? "Local index"
    : "Bundled notes",
);
for (const [prompts, target, ...facts] of review ? additional : cases) {
  const history: Turn[] = [];
  for (const question of prompts) {
    history.push({
      ...(await respond(question, history, undefined, false)),
      question,
      id: String(history.length),
      created: "",
    });
  }
  const reply = history.at(-1)!;
  const ids = reply.sources?.map((s) => s.id) ?? [];
  const checks: Record<string, boolean> =
    target === "missing"
      ? {
          abstentions:
            !!reply.missing &&
            reply.topic === "Other" &&
            !ids.length &&
            facts.every((f) => f.test(reply.answer)),
        }
      : target === "clarify"
        ? {
            clarifications:
              !reply.missing &&
              !ids.length &&
              facts.every((f) => f.test(reply.answer)),
          }
        : {
            sources: target.split(" ").every((ref) => {
              const [id, page] = ref.split("@");
              return reply.sources?.some(
                (s) =>
                  s.id === id &&
                  !!s.excerpt &&
                  (!page || s.page === Number(page)),
              );
            }),
            facts: !reply.missing && facts.every((f) => f.test(reply.answer)),
          };
  checks.scenarios = Object.values(checks).every(Boolean);
  for (const [name, pass] of Object.entries(checks)) {
    const total = totals.get(name) ?? [0, 0];
    total[0] += Number(pass);
    total[1]++;
    totals.set(name, total);
  }
  if (!checks.scenarios) {
    console.error(prompts.join(" → "), ids, reply.answer.slice(0, 65));
    process.exitCode = 1;
  }
}
for (const [name, total] of totals) console.log(name, total.join("/"));
