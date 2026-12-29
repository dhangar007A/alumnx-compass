import type { Section } from "../domain/retrieval.mts";

// Concise factual notes keyed to the 17-page Alumnx overview supplied for the hunt.
// These notes also give a clean checkout a retrieval index without redistributing the PDF.
const notes: [string, number, string, string][] = [
  [
    "company",
    2,
    "Alumnx AI Labs",
    "Vijender Pochampally founded Alumnx AI Labs in Hyderabad. The company builds AI products, runs training programs and corporate workshops, and maintains a jobs board.",
  ],
  [
    "contact",
    3,
    "Contact",
    "For help with programs, email support@alumnx.com. The office is on the fifth floor of CS Coworking Spaces in Whitefields, Kondapur, Hyderabad, Telangana 500084.",
  ],
  [
    "founder",
    4,
    "Founder and instructor",
    "Vijender Pochampally is the founder, CEO and lead instructor. He earned his B.Tech at IIT Guwahati and MBA at SIBM Pune. He worked at TCS, Infosys, Deloitte, BuzzBoard and HighRadius.",
  ],
  [
    "fees",
    5,
    "Fees and plans",
    "AI FDE Accelerator fees including GST are ₹20,060 for Standard and ₹25,000 for Placement Support. Personalised AI Mentorship is ₹1,25,000 per participant.",
  ],
  [
    "accelerator",
    5,
    "Accelerator",
    "The live six-week AI FDE Accelerator runs from 18 January to 26 February 2027. It is for engineers with 1–8 years of experience. You should be comfortable programming, but you can start with no prior AI experience.",
  ],
  [
    "schedule",
    5,
    "Weekly schedule",
    "On weekdays, assessments run 7:30–8 PM and live classes run 9–10 PM. Teaching assistants are available 11 AM–1 PM and 5–7 PM. Plan for 4–5 hours total each weekday. Saturday projects run 11 AM–4 PM. Demo day is 27 February 2027. All times are IST.",
  ],
  [
    "curriculum",
    6,
    "Week-by-week curriculum",
    "Week 1 covers LLMs and a shopping chatbot. Week 2 covers agents, LangChain, LangGraph and a pet store WhatsApp assistant. Week 3 covers production applications. Week 4 covers RAG and vector databases. Week 5 covers knowledge bases and evaluation. Week 6 covers MCP tools and servers. The Saturday capstone is the AI Orchard Agent.",
  ],
  [
    "outcomes",
    7,
    "Learning outcomes",
    "Learners deploy AI applications, integrate tools, evaluate agent performance and explain technical choices to a customer.",
  ],
  [
    "plans",
    7,
    "Plan comparison",
    "Both plans include daily interview preparation and a personal referral for the top 10 graduates. Only Placement Support includes mock interviews and placement training. Support for qualifying participants does not guarantee a job.",
  ],
  [
    "mentoring",
    7,
    "Personalised AI Mentorship",
    "Senior professionals apply for one of five places per cohort. Vijender provides individual guidance and a tailored AI implementation roadmap. Priority support lasts six months.",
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
    "Career advice",
    "Practise explaining your decisions. Avoid jumping between tutorials, ignoring evaluation or neglecting privacy. Early-career developers can add AI features to familiar applications and build interview examples.",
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
  [
    "hunt",
    16,
    "FDE Talent Hunt",
    "Solo participants build an AI agent. The top two receive a paid two-month internship. Places three through five receive a personal referral. The top ten get interview calls. Final submission closes 3 January 2027 at 23:59:59 IST.",
  ],
  [
    "deliverables",
    17,
    "Talent Hunt deliverables",
    "Provide the deployed app, a GitHub repository accessible to reviewers and a two to three minute video anyone with the link can view. Invite the organizers as collaborators if the repository is private.",
  ],
];
export const overview: Section[] = notes.map(([id, page, heading, text]) => ({
  id,
  page,
  heading,
  text,
}));
