import type { Section } from "../domain/retrieval.mts";

// Page 6 of the overview, ordered by week. The same text backs citations and
// individual project answers in both index modes.
const curriculum = [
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
export const capstone =
  "The Saturday capstone project across all six weeks is the AI Orchard Agent. By demo day, it plans a farm survey, finds ripe fruit and produces a harvest report.";
export const ragComparison =
  "RAG retrieves knowledge when the user asks a question. Fine-tuning changes how the model behaves.";

// Reviewed facts from pages 3, 5 and 7. Amounts are in whole rupees.
export const contact =
  "For questions about a program, email the support team at support@alumnx.com. For calls and WhatsApp, use +91 99490 14298. The office is on the fifth floor of CS Coworking Spaces in Whitefields, Kondapur, Hyderabad, Telangana 500084.";
export const workshops =
  "Alumnx runs hands-on workshops in Hyderabad and online. Topics include RAG, agents, MCP, Claude automations and spec-driven development.";
const fees = { standard: 20060, placement: 25000, mentoring: 125000 };
const rupees = (amount: number) => "₹" + amount.toLocaleString("en-IN");
export const standard = rupees(fees.standard);
export const placement = rupees(fees.placement);
export const mentoring = rupees(fees.mentoring);
export const difference = rupees(fees.placement - fees.standard);
export const acceleratorFees = `The Accelerator’s Standard plan is ${standard}. Placement Support is ${placement}. Both include GST. Placement Support costs ${difference} more.`;
export const mentoringFee = `Personalised AI Mentorship costs ${mentoring} per participant.`;
export const certificate =
  "Both Accelerator plans include Saturday sessions and an AI agent project with a certificate.";
export const guarantee =
  "Alumnx offers placement assistance, but it does not guarantee employment.";
export const benefits =
  "Both plans include daily interview preparation and a personal referral for the top 10 graduates. Only Placement Support includes placement training, mock interviews and placement support for deserving candidates.";
export const comparison = `Standard costs ${standard} and includes daily interview preparation, but no mock interviews.\n\nPlacement Support costs ${placement} and adds placement training, mock interviews and support for deserving candidates. Both prices include GST. The difference is ${difference}.`;

// Concise factual notes keyed to the Alumnx overview.
// These notes also give a clean checkout a retrieval index without redistributing the PDF.
const notes: [string, number, string, string][] = [
  [
    "company",
    2,
    "Alumnx AI Labs",
    "Vijender Pochampally founded Alumnx AI Labs in Hyderabad. The company builds AI products, runs training programs and corporate workshops, and maintains a jobs board.",
  ],
  ["contact", 3, "Workshops and support contacts", workshops + " " + contact],
  [
    "founder",
    4,
    "Founder and instructor",
    "Vijender Pochampally is the founder, CEO and lead instructor. He earned his B.Tech at IIT Guwahati and MBA at SIBM Pune. He worked at TCS, Infosys, Deloitte, BuzzBoard and HighRadius.",
  ],
  ["fees", 5, "Fees and plans", acceleratorFees + " " + mentoringFee],
  [
    "accelerator",
    5,
    "Accelerator",
    "The live six-week AI FDE Accelerator runs from 18 January to 26 February 2027. It is for engineers with 1–8 years of experience. You should be comfortable programming, but you can start with no prior AI experience.",
  ],
  [
    "schedule",
    5,
    "Weekly schedule and TA support",
    "On weekdays, assessments run 7:30–8 PM and live classes run 9–10 PM. Teaching assistants help with questions and debugging from 11 AM–1 PM and 5–7 PM. Plan for 4–5 hours total each weekday, including self-paced videos. Saturday project sessions run 11 AM–4 PM. Demo day is 27 February 2027. All times are IST.",
  ],
  [
    "curriculum",
    6,
    "Weekly curriculum and capstone",
    [...weeks, capstone].join(" "),
  ],
  [
    "outcomes",
    7,
    "Learning outcomes",
    "Learners deploy AI applications, integrate tools, evaluate agent performance and explain technical choices to a customer.",
  ],
  ["plans", 7, "Plan comparison", [certificate, benefits, guarantee].join(" ")],
  [
    "mentoring",
    7,
    "Personalised AI Mentorship",
    "Senior leaders apply for one of five places per cohort. Vijender provides one-on-one guidance and a tailored AI implementation roadmap. Priority support lasts six months.",
  ],
  [
    "mentoring-audience",
    8,
    "Mentorship eligibility",
    "Mentoring is open to senior leaders including VPs and department heads in any industry. No previous technical or AI background is required. Priority support is available by email and WhatsApp.",
  ],
  [
    "training",
    8,
    "Projects and practice",
    "Participants build a weekly project alongside a larger Saturday project with computer vision. Both Accelerator plans include interview preparation.",
  ],
  [
    "roles",
    9,
    "AI career paths",
    "AI engineers build applications using existing models. ML engineers train and deploy models. Data scientists work with data, SQL and statistics. A Forward Deployed Engineer works directly with a customer to build and deploy AI in that customer’s workflow.",
  ],
  [
    "portfolio",
    10,
    "Career roadmap",
    "Start with a chatbot using an LLM API. Add retrieval, tools and evaluations. Deploy the result and write a README explaining setup, design decisions and trade-offs. A short recorded walkthrough and evaluation results help hiring managers review the work.",
  ],
  [
    "career",
    11,
    "Career advice and common mistakes",
    "Practise explaining your decisions. Avoid jumping between tutorials, ignoring evaluation or neglecting privacy. Early-career developers can add AI features to familiar applications and build interview examples. " +
      ragComparison,
  ],
  [
    "clinic",
    12,
    "Clinic assistant",
    "The pet clinic WhatsApp assistant can accept photos, answer routine questions and book an appointment to connect owners with a human.",
  ],
  [
    "research",
    13,
    "Research assistant",
    "The research project splits hundreds of PDFs into passages, searches embeddings and uses the retrieved evidence to answer questions.",
  ],
  [
    "industry",
    13,
    "Industrial projects",
    "Projects include stock screening and backtesting, plus a computer vision application that checks capacitor labels and counts units.",
  ],
  [
    "drone",
    14,
    "Farm yield project",
    "The team is developing a solar-powered drone to estimate farm yield by detecting produce with computer vision.",
  ],
  [
    "stories",
    14,
    "Alumni stories",
    "Reported individual outcomes include Deepanshu Sonwane at DataBeat, Sai Santhosh Mandava at EPAM and Sravan Kumar Potharaju at SuperPe. These examples do not guarantee future outcomes.",
  ],
  [
    "stories-more",
    15,
    "More alumni stories",
    "Ramu Nukavarapu joined GlobalData as a Python developer. Saathvik Sheerla qualified for GATE.",
  ],
];
export const overview: Section[] = notes.map(([id, page, heading, text]) => ({
  id,
  page,
  heading,
  text,
}));
