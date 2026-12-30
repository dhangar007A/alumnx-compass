import { useState } from "react";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  GraduationCap,
  FileText,
  Route,
  RefreshCw,
  MessageCircleQuestion,
  ArrowRight,
} from "lucide-react";

const cards = [
  {
    name: "Explore programs",
    desc: "Compare plans, fees and schedules",
    icon: GraduationCap,
    action: "What programs does Alumnx offer?",
  },
  {
    name: "Find jobs",
    desc: "Search live openings by role or skill",
    icon: BriefcaseBusiness,
    action: "jobs",
  },
  {
    name: "Review my resume",
    desc: "See which roles fit your experience",
    icon: FileText,
    action: "upload",
  },
  {
    name: "Career guidance",
    desc: "Discover your path into AI engineering",
    icon: Route,
    action: "How do I get started as an AI engineer?",
  },
];
const examples = [
  ["What does an FDE do?", "Compare Accelerator plans", "Find Python jobs"],
  [
    "When is the next cohort?",
    "Who teaches the courses?",
    "Find AI engineer jobs",
  ],
  [
    "Which week covers MCP?",
    "Is placement guaranteed?",
    "Show me alumni stories",
  ],
  [
    "What will I build?",
    "Can I join without AI experience?",
    "Find React jobs",
  ],
];
export default function Welcome({
  gemini,
  busy,
  send,
  open,
}: {
  gemini: boolean;
  busy: boolean;
  send: (q: string) => void;
  open: (m: string) => void;
}) {
  const [page, change] = useState(0);
  return (
    <div className="welcome">
      <div className="hero">
        <div className="heroText">
          <h1>
            Hi, I’m <span>Compass.</span>
          </h1>
          <p>
            Explore Alumnx programs, find jobs and plan your next career move.
          </p>
        </div>
      </div>
      <div className="quickHeading">
        <h2>How can I help?</h2>
      </div>
      <div className="cards">
        {cards.map(({ name, desc, icon: Icon, action }, i) => (
          <button
            key={name}
            disabled={busy}
            onClick={() =>
              action === "jobs" || action === "upload"
                ? open(action)
                : send(action)
            }
          >
            <span className={"badge c" + i}>
              <Icon />
            </span>
            <ArrowUpRight />
            <strong>{name}</strong>
            <small>{desc}</small>
          </button>
        ))}
      </div>
      <section className="ideas">
        <div className="quickHeading">
          <h2>Try asking</h2>
          <button
            title="Show different questions"
            onClick={() => change((page + 1) % examples.length)}
          >
            <RefreshCw />
            Shuffle
          </button>
        </div>
        <div className="suggestions">
          {(gemini && page === 0
            ? ["How is computer vision used?", ...examples[page].slice(1)]
            : examples[page]
          ).map((q) => (
            <button disabled={busy} key={q} onClick={() => send(q)}>
              <MessageCircleQuestion />
              {q}
              <ArrowRight />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
