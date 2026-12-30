import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/server/app.mts";
import {
  parseJobs,
  searchTerms,
  roleFor,
  searchIntent,
} from "../src/server/jobs.mts";
import { respond, assess } from "../src/server/agent.mts";
import type { Turn } from "../src/shared.mts";
import { readFileSync } from "node:fs";
import { yearsWorked } from "../src/domain/experience.mts";
import {
  geminiSettings,
  createLimiter,
  failureFor,
} from "../src/server/gemini.mts";

// Keep the test suite offline even when credentials are set in the shell.
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_BASE_URL;
delete process.env.GEMINI_MODEL;
delete process.env.GEMINI_KEY_ENV;
delete process.env.ALUMNX_MCP_URL;

test("42 authored program questions route to the expected supporting sections", async () => {
  const missed: string[] = [];
  for (const file of ["questions.json", "paraphrases.json"]) {
    const examples = JSON.parse(
      readFileSync(new URL(file, import.meta.url), "utf8"),
    );
    for (const [id, q] of examples) {
      const answer = await respond(q, []);
      if (
        answer.missing ||
        !answer.sources?.some((s) => s.id === id && s.excerpt)
      )
        missed.push(q);
    }
  }
  assert.deepEqual(missed, []);
});
test("local replies retain the key facts of common program questions", async () => {
  const checks: [string, RegExp][] = [
    ["Compare Accelerator plans", /₹20,060[\s\S]*₹25,000[\s\S]*₹4,940/],
    ["Does Standard include mock interviews?", /no mock interviews/i],
    ["Which week covers RAG?", /Week 4/],
    ["When are the Saturday project sessions?", /11 AM[–-]4 PM/],
    ["How long is the Accelerator?", /six-week/i],
    ["How many seats are available for mentoring?", /five places/i],
  ];
  for (const [question, fact] of checks) {
    const reply = await respond(question, []);
    assert.match(reply.answer, fact, question);
    assert.ok(reply.sources?.length);
  }
});
test("employment estimates merge overlapping ranges and ignore education and uncertain dates", () => {
  const now = new Date("2026-12-29");
  assert.equal(
    yearsWorked(
      "Work experience\nJan 2025 - Dec 2025\nOct 2025 – Present\nEducation\nJan 2019 to Dec 2022",
      now,
    ),
    2,
  );
  assert.equal(yearsWorked("Education\nJan 2019 to Dec 2022", now), undefined);
  assert.equal(yearsWorked("Experience\nJune 2027 - Present", now), undefined);
  assert.equal(yearsWorked("1.5 years of experience"), 1.5);
});
test("job follow-ups keep hard filters until cleared", async () => {
  const turn: Turn = {
    id: "x",
    topic: "Jobs",
    question: "Find Python jobs",
    answer: "Results",
    keyword: "Python",
    created: "",
    allJobs: [
      {
        title: "Onsite developer",
        url: "https://example.org/1",
        workMode: "onsite",
      },
      {
        title: "Remote developer",
        url: "https://example.org/2",
        workMode: "remote",
      },
    ],
  };
  const filtered = await respond("remote only", [turn]);
  const history = [turn, { ...turn, ...filtered }];
  assert.equal((await respond("Why this job?", history)).jobs?.length, 1);
  assert.equal((await respond("show all jobs", history)).jobs?.length, 2);
});
test("unknown policies and contact details do not prompt a search or a fabricated answer", async () => {
  for (const q of [
    "Can I pay in installments?",
    "Does Standard offer a scholarship?",
    "What is the Accelerator refund policy?",
  ]) {
    assert.equal((await respond(q, [])).missing, true);
  }
  const guarded = await respond("Find jobs for test@example.org", []);
  assert.match(guarded.answer, /without contact details/);
});
test("price questions require a supported subject, including follow-ups", async () => {
  const turn = async (question: string): Promise<Turn> => ({
    ...(await respond(question, [])),
    id: "price",
    created: "",
    question,
  });
  const clarification = await turn("How much does it cost?");
  assert.match(clarification.answer, /Which fee/);
  assert.match((await respond("Standard", [clarification])).answer, /20,060/);
  const context = await turn("What does the Accelerator cost?");
  assert.match((await respond("How much is it?", [context])).answer, /20,060/);
  for (const q of [
    "What does an AWS exam cost?",
    "How much are flights to Hyderabad?",
    "What is the price of an unrelated course?",
  ]) {
    const result = await respond(q, [context]);
    assert.ok(result.missing);
    assert.doesNotMatch(result.answer, /₹/);
  }
});
delete process.env.GEMINI_API_KEY;
delete process.env.ALUMNX_MCP_URL;
test("Gemini SDK contract with simulated provider responses, valid evidence and follow-up sentiment", async () => {
  const original = globalThis.fetch;
  process.env.GEMINI_API_KEY = "test-placeholder";
  let response: unknown = {
    answer: "The project checks capacitor labels.",
    evidence: [{ id: "industry", quote: "capacitor" }],
  };
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [{ text: JSON.stringify(response) }],
              role: "model",
            },
            finishReason: "STOP",
          },
        ],
        usageMetadata: {
          promptTokenCount: 1200,
          candidatesTokenCount: 180,
          thoughtsTokenCount: 20,
          totalTokenCount: 1400,
        },
      }),
      { headers: { "Content-Type": "application/json" } },
    );
  try {
    const q = "How does computer vision inspect capacitor labels?";
    const result = await respond(q, []);
    assert.equal(result.answer, "The project checks capacitor labels.");
    assert.equal(result.meter?.[0].nano, 600000);
    const prev: Turn = {
      ...result,
      id: "a",
      question: q,
      created: new Date().toISOString(),
    };
    response = { sentiment: "Not happy" };
    await assess(prev, "This was unhelpful.");
    assert.equal(prev.estimate, "Not happy");
    assert.equal(prev.meter?.[1].stage, "Sentiment");
    response = {
      answer: "It costs 500 dollars",
      evidence: [{ id: "industry", quote: "capacitor" }],
    };
    const rejected = await respond(q, []);
    assert.equal(rejected.missing, true);
    assert.equal(rejected.meter?.[0].nano, 600000);
    response = { answer: "A claim without evidence", evidence: [] };
    const abstained = await respond(
      "Tell me about the AI Labs team in Hyderabad",
      [],
    );
    assert.equal(abstained.missing, true);
    assert.equal(abstained.meter?.[0].stage, "Knowledge");
    assert.match(abstained.answer, /couldn’t verify/);
    assert.equal(abstained.sources, undefined);
  } finally {
    globalThis.fetch = original;
    delete process.env.GEMINI_API_KEY;
  }
});
test("the shared model limit counts both stages and respects a cooldown", () => {
  const limiter = createLimiter();
  for (let i = 0; i < 30; i++) assert.equal(limiter.reserve(100), true);
  assert.equal(limiter.reserve(60099), false);
  assert.equal(limiter.reserve(60100), true);
  limiter.pause(60200);
  assert.equal(limiter.reserve(120199), false);
  assert.equal(limiter.reserve(120200), true);
  assert.equal(
    failureFor({ status: 429, message: "Monthly budget used up" }),
    "budget",
  );
  assert.equal(
    failureFor({ status: 429, message: "Too many requests" }),
    "rate",
  );
  assert.equal(failureFor({ status: 401 }), "access");
});
test("managed Gemini uses the configured origin for both stages and omits private inputs", async () => {
  const original = globalThis.fetch;
  const urls: string[] = [];
  const bodies: string[] = [];
  process.env.GEMINI_KEY_ENV = "GEMINI_DEMO_KEY";
  process.env.GEMINI_DEMO_KEY = "dummy-credential";
  process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
  try {
    assert.equal(geminiSettings(), undefined);
    process.env.GEMINI_BASE_URL = "http://gateway.invalid";
    assert.equal(geminiSettings(), undefined);
    process.env.GEMINI_BASE_URL = "https://gateway.invalid";
    globalThis.fetch = async (input, init) => {
      const req = new Request(input, init);
      urls.push(req.url);
      bodies.push(await req.text());
      const data =
        urls.length === 1
          ? {
              answer: "It checks capacitor labels.",
              evidence: [{ id: "industry", quote: "checks capacitor labels" }],
            }
          : { sentiment: "Happy" };
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: "model",
                parts: [{ text: JSON.stringify(data) }],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 100,
            candidatesTokenCount: 20,
            totalTokenCount: 120,
          },
        }),
        { headers: { "Content-Type": "application/json" } },
      );
    };
    const question =
      "What does the computer vision application do with capacitor labels and units?";
    const privateTurn: Turn = {
      question: "do not share this note",
      answer: "hidden text",
      topic: "Programs",
      id: "1",
      created: "",
      localOnly: true,
    };
    await respond(question, [], undefined, false);
    const director = await respond("Who is the CEO of Alumnx?", []);
    assert.equal(director.sources?.[0].id, "founder");
    await respond(question + " Contact me at demo@example.org", []);
    await assess(privateTurn, "Thanks");
    assert.equal(urls.length, 0);
    const result = await respond(question, [privateTurn]);
    assert.equal(result.meter?.[0].nano, 80000);
    assert.equal(result.sources?.[0].id, "industry");
    const prev: Turn = { ...result, question, id: "2", created: "" };
    await assess(prev, "My phone number is 9876543210");
    await assess({ ...prev, profile: { skills: ["example"] } }, "Thanks!");
    assert.equal(urls.length, 1);
    await assess(prev, "Thanks!");
    assert.equal(prev.estimate, "Happy");
    assert.equal(urls.length, 2);
    for (const url of urls) {
      assert.equal(new URL(url).origin, "https://gateway.invalid");
      assert.match(url, /gemini-3\.5-flash-lite:generateContent/);
    }
    assert.doesNotMatch(
      bodies.join(" "),
      /hidden text|share this note|dummy-credential|9876543210|demo@example/,
    );
  } finally {
    globalThis.fetch = original;
    for (const key of [
      "GEMINI_KEY_ENV",
      "GEMINI_DEMO_KEY",
      "GEMINI_MODEL",
      "GEMINI_BASE_URL",
    ])
      delete process.env[key];
  }
});
test("portal format handles multiple locations, preserves the apply link and experience", () => {
  const jobs = parseJobs(
    "1. **AI Engineer** at Example\n Experience: 2-4 yrs | Location: Bengaluru | Delhi | Skills: SQL, Python\n Apply: https://example.org/1\n\n2. **UI Developer**\n Mode: remote | Location: India | Experience: Fresher\n Apply: https://example.org/2",
  );
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].minYears, 2);
  assert.equal(jobs[0].location, "Bengaluru | Delhi");
  assert.deepEqual(jobs[0].requiredSkills, ["SQL", "Python"]);
  assert.equal(jobs[1].workMode, "remote");
  assert.equal(jobs[1].url, "https://example.org/2");
  assert.throws(() => parseJobs("Unknown payload"));
});
test("local agent abstains on missing info and distinguishes a missing integration from no jobs", async () => {
  assert.equal((await respond("Is there a refund policy?", [])).missing, true);
  assert.equal((await respond("Find Python jobs", [])).retry, true);
  assert.match(
    (await respond("Does Alumnx guarantee placement?", [])).answer,
    /does not guarantee/,
  );
});
test("server handles session isolation, retry, late rating, aggregate staff view and deletion", async () => {
  process.env.STAFF_TOKEN = crypto.randomUUID();
  const app = await createApp(true);
  try {
    const health = await app.inject({ url: "/api/health" });
    assert.deepEqual(health.json(), { ok: true });
    assert.equal(health.cookies.length, 0);
    const me = await app.inject({ url: "/api/threads" });
    const headers = { cookie: "compass=" + me.cookies[0].value };
    const other = { cookie: "compass=" + crypto.randomUUID() };
    const payload = {
      threadId: crypto.randomUUID(),
      id: crypto.randomUUID(),
      question: "Compare the plans",
    };
    const post = () =>
      app.inject({ method: "POST", url: "/api/turns", headers, payload });
    assert.equal((await post()).statusCode, 200);
    const duplicate = await post();
    assert.equal(duplicate.json().turns.length, 1);
    const rate = (headers: Record<string, string>, rating: string) =>
      app.inject({
        method: "PUT",
        url: "/api/feedback",
        headers,
        payload: { ...payload, rating },
      });
    assert.equal((await rate(other, "Happy")).statusCode, 404);
    assert.equal((await rate(headers, "Neutral")).statusCode, 200);
    assert.equal(
      (await rate(headers, "Happy")).json().turns[0].rating,
      "Happy",
    );
    assert.equal(
      (await app.inject({ url: "/api/threads", headers: other })).json().threads
        .length,
      0,
    );
    assert.equal((await app.inject({ url: "/api/staff" })).statusCode, 403);
    assert.equal(
      (
        await app.inject({
          url: "/api/bookmarks",
          method: "PUT",
          headers,
          payload: { saved: true, url: "https://example.org/unseen" },
        })
      ).statusCode,
      404,
    );
    const staff = await app.inject({
      url: "/api/staff",
      headers: { authorization: "Bearer " + process.env.STAFF_TOKEN },
    });
    assert.equal(staff.json()[0].turns[0].rating, "Happy");
    assert.equal(staff.body.includes(payload.question), false);
    const remove = (headers: Record<string, string>) =>
      app.inject({
        url: "/api/threads/" + payload.threadId,
        method: "DELETE",
        headers,
      });
    await remove(other);
    assert.equal(
      (await app.inject({ url: "/api/threads", headers })).json().threads
        .length,
      1,
    );
    await remove(headers);
    assert.equal(
      (await app.inject({ url: "/api/threads", headers })).json().threads
        .length,
      0,
    );
  } finally {
    await app.close();
  }
});
test("city and work mode constraints survive follow-ups without another search", async () => {
  assert.deepEqual(
    searchTerms("Find remote Python jobs in Bangalore or Pune"),
    { keyword: "Python", cities: ["Bengaluru", "Pune"], mode: "remote" },
  );
  assert.equal(roleFor("Database administrator"), undefined);
  assert.equal(roleFor("Reactive systems"), undefined);
  const job = {
    title: "Backend developer",
    role: "backend",
    minYears: 2,
    requiredSkills: ["NodeJS", "SQL", "Docker"],
  };
  const t: Turn = {
    id: "origin",
    created: "",
    question: "Find jobs",
    topic: "Jobs",
    answer: "",
    profile: {
      skills: ["Node.js", "SQL"],
      years: 2,
      targetRole: "Backend engineer",
    },
    allJobs: [
      {
        ...job,
        location: "Delhi | Bengaluru",
        workMode: "remote",
        url: "https://example.org/1",
      },
      {
        ...job,
        location: "Bangalore, India",
        workMode: "hybrid",
        url: "https://example.org/2",
      },
      {
        ...job,
        location: "Hyderabad",
        workMode: "remote",
        url: "https://example.org/3",
      },
      { ...job, location: "Remote", url: "https://example.org/4" },
    ],
  };
  const history = [t];
  async function ask(q: string) {
    const r = await respond(q, history, undefined, false);
    history.push({ ...r, id: q, created: "", question: q });
    return r;
  }
  assert.equal((await ask("Only in Bangalore")).jobs?.length, 2);
  const first = (await ask("remote only")).jobs!;
  assert.equal(first.length, 1);
  assert.deepEqual(first[0].points, { skills: 40, role: 25, experience: 15 });
  assert.match((await ask("Why this job?")).answer, /2 of 3 listed skills/);
  assert.equal(
    (await ask("What about Hyderabad?")).jobs?.[0].job.url,
    "https://example.org/3",
  );
  assert.equal((await ask("hybrid only")).jobs?.length, 0);
  assert.equal((await ask("all locations")).jobs?.length, 1);
  assert.equal((await ask("Clear filters")).jobs?.length, 4);
  assert.equal(searchIntent("Find remote Java jobs", t).refine, false);
  assert.equal(searchIntent("Explain the Accelerator fee", t).refine, false);
  const waiting = await respond("Show hybrid jobs in Hyderabad", []);
  assert.equal(waiting.awaitingKeyword, true);
  assert.deepEqual(waiting.cities, ["Hyderabad"]);
});
