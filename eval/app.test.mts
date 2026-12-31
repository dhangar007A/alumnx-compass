import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/server/app.mts";
import { createAllowance } from "../src/server/allowance.mts";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  parseJobs,
  searchTerms,
  roleFor,
  searchIntent,
} from "../src/server/jobs.mts";
import { respond, assess } from "../src/server/agent.mts";
import type { Turn } from "../src/shared.mts";
import { existsSync, readFileSync } from "node:fs";
import { rank } from "../src/domain/ranking.mts";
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
test("new subjects and follow-up details stay separate", async () => {
  const turn = async (question: string): Promise<Turn> => ({
    ...(await respond(question, [], undefined, false)),
    id: "1",
    created: "",
    question,
  });
  const mcp = await turn("Which week covers MCP?");
  assert.equal(
    (await respond("Is it taught in week 3?", [mcp], undefined, false)).week,
    6,
  );
  assert.equal((await turn("Is CrewAI covered in week 4?")).week, 2);
  const rag = await respond("What about RAG?", [mcp], undefined, false);
  assert.equal(rag.week, 4);
  assert.equal((await turn("Which week covers security in RAG?")).week, 5);
  const comparison = await turn(
    "What is the difference between RAG and fine-tuning?",
  );
  assert.equal(comparison.sources?.[0].page, 11);
  assert.match(comparison.answer, /retrieves knowledge/i);
  assert.match(
    (await turn("How does the research tool split PDFs?")).answer,
    /passages/,
  );
  const mentorship = await turn("Tell me about mentorship");
  assert.equal(
    (
      await respond(
        "Are the classes live on weekdays?",
        [mentorship],
        undefined,
        false,
      )
    ).missing,
    true,
  );
  const assurance = await turn("Is a job assured after the program?");
  assert.match(assurance.answer, /does not guarantee employment/);
  assert.equal(assurance.sources?.[0].id, "plans");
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
// Direct Gemini sees the active index. The managed gateway always sees the
// public note. Pull a complete sentence from the optional local snapshot.
function supportedVisionReply() {
  if (
    process.env.COMPASS_INDEX !== "bundled" &&
    existsSync("private/knowledge.json")
  ) {
    const { sections } = JSON.parse(
      readFileSync("private/knowledge.json", "utf8"),
    );
    const text: string = sections.find(
      (s: { id: string }) => s.id === "industry",
    ).text;
    const quote = text
      .split(/(?<=[.!?])\s+/)
      .find((line) => /capacitors/i.test(line) && /label/i.test(line));
    assert.ok(quote);
    return { answer: quote, evidence: [{ id: "industry", quote }] };
  }
  return {
    answer: "The project checks capacitor labels.",
    evidence: [{ id: "industry", quote: "checks capacitor labels" }],
  };
}
test("Gemini SDK contract with simulated provider responses, valid evidence and follow-up sentiment", async () => {
  const original = globalThis.fetch;
  process.env.GEMINI_API_KEY = "test-placeholder";
  let response: unknown = supportedVisionReply();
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
    assert.equal(result.answer, supportedVisionReply().answer);
    assert.equal(result.meter?.[0].nano, 600000);
    assert.ok((result.lookup?.citedRank ?? 0) > 0);
    assert.ok(result.meter[0].duration! >= 0);
    const prev: Turn = {
      ...result,
      id: "a",
      question: q,
      created: new Date().toISOString(),
    };
    response = { sentiment: "Not happy" };
    await assess(prev, "Which week covers MCP?");
    await assess(prev, "Show more");
    assert.equal(prev.meter?.length, 1);
    await assess(prev, "This was unhelpful.");
    assert.equal(prev.estimate, "Not happy");
    assert.equal(prev.meter?.[1].stage, "Sentiment");
    assert.ok(prev.meter[1].duration! >= 0);
    response = {
      answer: "It costs 500 dollars",
      evidence: [{ id: "industry", quote: "capacitor" }],
    };
    const rejected = await respond(q, []);
    assert.equal(rejected.missing, true);
    assert.equal(rejected.meter?.[0].nano, 600000);
    for (const answer of [
      "The project does not check capacitor labels.",
      "It checks battery labels.",
      "It checks capacitor labels. It predicts equipment failures.",
      "It checks capacitor labels and guarantees employment.",
    ]) {
      response = { ...supportedVisionReply(), answer };
      const blocked = await respond(q, []);
      assert.equal(blocked.missing, true, answer);
      assert.equal(blocked.sources, undefined);
      assert.equal(blocked.meter?.[0].failure, "unsupported");
      assert.equal(blocked.meter?.[0].nano, 600000);
      assert.doesNotMatch(blocked.answer, /capacitor|equipment|battery/i);
    }
    response = {
      answer: "The project checks capacitor labels.",
      evidence: [{ id: "industry", quote: "capacitor" }],
    };
    assert.equal((await respond(q, [])).missing, true);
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
test("replaying a saved turn never repeats a simulated Gemini call", async () => {
  const original = globalThis.fetch;
  const app = await createApp(true);
  let calls = 0;
  process.env.GEMINI_API_KEY = "test-placeholder";
  globalThis.fetch = async () => {
    calls++;
    const answer = supportedVisionReply();
    return Response.json({
      candidates: [
        {
          content: { role: "model", parts: [{ text: JSON.stringify(answer) }] },
        },
      ],
    });
  };
  try {
    const session = await app.inject({ url: "/api/threads" });
    const headers = { cookie: "compass=" + session.cookies[0].value };
    const payload = {
      threadId: crypto.randomUUID(),
      id: crypto.randomUUID(),
      question: "How does computer vision inspect capacitor labels?",
    };
    const post = () =>
      app.inject({ method: "POST", url: "/api/turns", headers, payload });
    const first = await post();
    assert.equal(first.json().turns[0].answer, supportedVisionReply().answer);
    const replay = await post();
    assert.deepEqual(replay.json().turns, first.json().turns);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = original;
    delete process.env.GEMINI_API_KEY;
    await app.close();
  }
});
test("guest caps reserve knowledge capacity and a failed budget check blocks calls", async () => {
  const get = await createAllowance(async () => [{}], "100");
  for (let i = 0; i < 4; i++) assert.equal(await get("one")("Sentiment"), true);
  assert.equal(await get("one")("Sentiment"), false);
  assert.equal(await get("one")("Knowledge"), true);
  assert.equal(await get("one")("Knowledge"), true);
  assert.equal(await get("one")("Knowledge"), false);
  assert.equal(await get("two")("Knowledge"), true);
  const closed = await createAllowance(async (sql) => {
    if (sql.startsWith("INSERT")) throw Error("offline");
    return [];
  }, "5");
  assert.equal(await closed("one")("Knowledge"), false);
  const limiter = createLimiter();
  for (let i = 0; i < 24; i++) assert.ok(limiter.reserve(0));
  assert.equal(limiter.reserve(0, true), false);
  assert.equal(limiter.reserve(0), true);
});
test("daily allowance survives guest deletion and opt-out keeps the budget available", async (t) => {
  const prior = process.env.COMPASS_AI_DAILY_CALLS;
  const priorStaff = process.env.STAFF_TOKEN;
  process.env.STAFF_TOKEN = crypto.randomUUID();
  process.env.COMPASS_AI_DAILY_CALLS = "1";
  const app = await createApp(true);
  try {
    process.env.GEMINI_API_KEY = "test-placeholder";
    const provider = t.mock.method(globalThis, "fetch", async () =>
      Response.json({
        candidates: [
          {
            content: {
              role: "model",
              parts: [{ text: JSON.stringify(supportedVisionReply()) }],
            },
          },
        ],
      }),
    );
    const guest = { cookie: "compass=" + crypto.randomUUID() },
      other = { cookie: "compass=" + crypto.randomUUID() };
    const question = "How does computer vision inspect capacitor labels?";
    const post = async (
      headers: typeof guest,
      q = question,
      allowModel = true,
    ) => {
      const r = await app.inject({
        url: "/api/turns",
        method: "POST",
        headers,
        payload: {
          threadId: crypto.randomUUID(),
          id: crypto.randomUUID(),
          question: q,
          allowModel,
        },
      });
      assert.equal(r.statusCode, 200);
      return r.json().turns[0] as Turn;
    };
    await post(other, question, false);
    assert.equal(provider.mock.callCount(), 0);
    assert.equal((await post(guest)).meter?.length, 1);
    assert.equal(provider.mock.callCount(), 1);
    const clear = await app.inject({
      url: "/api/threads",
      method: "DELETE",
      headers: guest,
    });
    assert.equal(clear.statusCode, 200);
    assert.equal(
      (await app.inject({ url: "/api/staff?daily=1" })).statusCode,
      403,
    );
    const report = await app.inject({
      url: "/api/staff?daily=1",
      headers: { authorization: "Bearer " + process.env.STAFF_TOKEN },
    });
    assert.deepEqual(report.json().daily, { limit: 1, total: 1, sentiment: 0 });
    const count = async (headers: typeof guest) =>
      (await app.inject({ url: "/api/threads", headers })).json().threads
        .length;
    assert.equal(await count(guest), 0);
    assert.equal(await count(other), 1);
    assert.equal((await post(other)).limited, true);
    assert.equal((await post(guest, "Which week covers MCP?")).week, 6);
    assert.equal((await post(other, "Find Python jobs")).topic, "Jobs");
    assert.equal(provider.mock.callCount(), 1);
  } finally {
    delete process.env.GEMINI_API_KEY;
    if (priorStaff == null) delete process.env.STAFF_TOKEN;
    else process.env.STAFF_TOKEN = priorStaff;
    if (prior == null) delete process.env.COMPASS_AI_DAILY_CALLS;
    else process.env.COMPASS_AI_DAILY_CALLS = prior;
    await app.close();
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
    await assess(prev, "Thanks, that helped!");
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
test("card votes are owner-scoped, reversible and redacted in staff traces", async (t) => {
  const saved = process.env.STAFF_TOKEN;
  process.env.STAFF_TOKEN = crypto.randomUUID();
  process.env.ALUMNX_MCP_URL = "https://api.alumnx.com/mcp/fixture";
  const app = await createApp(true);
  try {
    t.mock.method(Client.prototype, "connect", async () => {});
    t.mock.method(Client.prototype, "callTool", async () => ({
      content: [
        {
          type: "text",
          text: "1. **Private title** at TestLab\nLocation: Pune | Skills: Python\nApply: https://example.org/hidden",
        },
      ],
    }));
    const headers = { cookie: "compass=" + crypto.randomUUID() };
    const ref = { id: crypto.randomUUID(), threadId: crypto.randomUUID() };
    const reply = await app.inject({
      method: "POST",
      url: "/api/turns",
      headers,
      payload: { ...ref, question: "Find Python jobs", allowModel: false },
    });
    assert.equal(reply.json().turns[0].jobs.length, 1);
    const vote = (helpful: boolean | null, index = 0, owner = headers) =>
      app.inject({
        method: "PUT",
        url: "/api/feedback",
        headers: owner,
        payload: { ...ref, helpful, index },
      });
    assert.equal(
      (await vote(true, 0, { cookie: "compass=" + crypto.randomUUID() }))
        .statusCode,
      404,
    );
    assert.equal((await vote(true, 1)).statusCode, 404);
    assert.equal((await vote(true)).json().turns[0].jobs[0].helpful, true);
    await vote(false);
    const stats = await app.inject({
      url: "/api/staff",
      headers: { authorization: "Bearer " + process.env.STAFF_TOKEN },
    });
    const turn = stats.json()[0].turns[0];
    assert.deepEqual(
      [turn.trace.route, turn.trace.positive, turn.trace.negative, turn.rating],
      ["Keyword search", 0, 1, undefined],
    );
    assert.doesNotMatch(
      stats.body,
      /Python|example\.org|TestLab|Private title|Pune|question|profile|jobs":/i,
    );
    assert.equal((await vote(null)).json().turns[0].jobs[0].helpful, undefined);
  } finally {
    delete process.env.ALUMNX_MCP_URL;
    if (saved === undefined) delete process.env.STAFF_TOKEN;
    else process.env.STAFF_TOKEN = saved;
    await app.close();
  }
});
test("edited contact fields are rejected before any search or write", async (t) => {
  const app = await createApp(true);
  const provider = t.mock.method(globalThis, "fetch", async () => {
    throw Error("unexpected");
  });
  try {
    const headers = { cookie: "compass=" + crypto.randomUUID() };
    for (const field of [
      { targetRole: "person@example.org" },
      { skills: ["+91 98765 43210"] },
      { education: "https://example.org/profile" },
    ]) {
      const r = await app.inject({
        method: "POST",
        url: "/api/turns",
        headers,
        payload: {
          id: crypto.randomUUID(),
          threadId: crypto.randomUUID(),
          question: "Match my resume",
          candidate: { skills: ["Python"], ...field },
        },
      });
      assert.equal(r.statusCode, 400);
      assert.match(r.json().error, /Remove email/);
    }
    assert.equal(provider.mock.callCount(), 0);
    assert.deepEqual(
      (await app.inject({ url: "/api/threads", headers })).json().threads,
      [],
    );
  } finally {
    await app.close();
  }
});
test("server handles session isolation, retry, late rating, aggregate staff view and deletion", async () => {
  process.env.STAFF_TOKEN = crypto.randomUUID();
  const app = await createApp(true);
  try {
    const health = await app.inject({ url: "/api/health" });
    assert.equal(health.json().ok, true);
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
test("chat explains a filtered stretch with the exact gap while keyword search keeps portal order", async () => {
  const seed: Turn = {
    id: "origin",
    created: "",
    question: "",
    answer: "",
    topic: "Jobs",
    keyword: "API",
    allJobs: [
      {
        title: "Support Associate",
        workMode: "remote",
        requiredSkills: ["Excel"],
        url: "https://example.org/a",
      },
      {
        title: "API Developer",
        workMode: "remote",
        requiredSkills: ["Node.js", "REST APIs"],
        experienceText: "18 months",
        url: "https://example.org/b",
      },
      {
        title: "Backend Engineer",
        workMode: "onsite",
        requiredSkills: ["NodeJS", "REST"],
        minYears: 1,
        url: "https://example.org/c",
      },
    ],
  };
  const keyword = await respond("Remote only", [seed], undefined, false);
  assert.deepEqual(
    keyword.jobs?.map((x) => x.job.title),
    ["Support Associate", "API Developer"],
  );
  assert.ok(keyword.jobs?.every((x) => !x.points && x.group === "search"));
  seed.profile = {
    targetRole: "Backend developer",
    skills: ["NodeJS", "Excel", "REST"],
    years: 1,
  };
  const remote = await respond("Remote only", [seed], undefined, false);
  const follow = await respond(
    "Why this job?",
    [{ ...seed, ...remote }],
    undefined,
    false,
  );
  assert.equal(follow.jobs?.length, 2);
  assert.match(
    follow.answer,
    /API Developer.*Stretch role.*2 of 2 listed skills.*6 months below/,
  );
  assert.equal(follow.jobs?.[0].points?.experience, 0);
  assert.deepEqual(
    follow.allJobs?.map((j) => j.url),
    seed.allJobs?.map((j) => j.url),
  );
});
test("listing questions use visible offsets, keep the selected job and cite only reviewed gaps", async () => {
  const profile = { skills: ["Python"], years: 1, targetRole: "Backend" };
  const jobs = rank(
    profile,
    ["Java", "Redis", "RAG"].map((gap, i) => ({
      title: "Backend Engineer " + i,
      company: "Studio " + i,
      requiredSkills: ["Python", gap],
      url: "https://example.org/" + i,
      minYears: 1.5,
      location: "Pune",
      workMode: "hybrid" as const,
    })),
  );
  const history: Turn[] = [
    {
      id: "seed",
      created: "",
      question: "",
      answer: "",
      topic: "Jobs",
      jobs,
      profile,
    },
  ];
  async function ask(question: string, visible = [1, 2], turnId = "seed") {
    const result = await respond(question, history, undefined, true, {
      turnId,
      visible,
    });
    assert.equal(result.meter, undefined);
    history.push({
      ...result,
      question,
      id: String(history.length),
      created: "",
    });
    return result;
  }
  assert.match((await ask("Why this job?")).answer, /Backend Engineer 1/);
  assert.match(
    (await ask("What skills am I missing for the second job?")).answer,
    /Unconfirmed · RAG/,
  );
  const learn = await ask("Where can I learn those skills?");
  assert.match(learn.answer, /Week 4.*RAG chatbot/);
  assert.equal(learn.sources?.[0].page, 6);
  assert.equal((await ask("Is it remote?")).jobRef?.index, 2);
  assert.match(
    (await ask("How much experience does it require?")).answer,
    /6 months below/,
  );
  assert.equal((await ask("What salary does it pay?")).missing, true);
  const noLesson = await ask("Where can I learn those skills?", [1]);
  assert.equal(noLesson.sources, undefined);
  assert.match(noLesson.answer, /Redis/);
  for (const visible of [[], [1, 1], [0, 99], [2, 1]])
    assert.equal((await ask("Why this job?", visible)).jobRef, undefined);
  assert.equal((await ask("Tell me about job 3")).missing, true);
  assert.equal(
    (await ask("Why this job?", [0], "other-chat")).jobRef,
    undefined,
  );
});
test("the API rejects foreign listing references without model or portal calls", async () => {
  const app = await createApp(true);
  const original = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = async () => {
      calls++;
      throw new Error("No external requests expected");
    };
    process.env.GEMINI_API_KEY = "test-placeholder";
    const headers = { cookie: "compass=" + crypto.randomUUID() };
    const threadId = crypto.randomUUID();
    const post = (question: string, jobView?: unknown) =>
      app.inject({
        method: "POST",
        url: "/api/turns",
        headers,
        payload: { threadId, id: crypto.randomUUID(), question, jobView },
      });
    await post("Compare Accelerator plans");
    const row = await post("Why this job?", {
      turnId: crypto.randomUUID(),
      visible: [0],
    });
    const last = row.json().turns.at(-1);
    assert.equal(last.localOnly, true);
    assert.equal(last.missing, true);
    assert.equal(last.jobRef, undefined);
    assert.equal(calls, 0);
    assert.equal(
      (
        await post("Tell me about job 1", {
          turnId: crypto.randomUUID(),
          visible: [-1],
        })
      ).statusCode,
      400,
    );
  } finally {
    delete process.env.GEMINI_API_KEY;
    globalThis.fetch = original;
    await app.close();
  }
});
test("portal units, ranges and onsite spellings preserve eligibility", () => {
  const listing = (duration: string) =>
    parseJobs(
      "1. **Backend Developer** at Example\n Experience: " +
        duration +
        " | Mode: On-site | Location: Pune | Skills: Python\n Apply: https://example.org/job",
    )[0];
  for (const [text, min] of [
    ["6 months", 0.5],
    ["1.5 years", 1.5],
    ["Minimum 3 years", 3],
    ["2 to 4 yrs", 2],
    ["6-12 months", 0.5],
    ["2+ years", 2],
    ["1 year 3 months", 1.25],
    ["Fresher", 0],
    ["0-1 years", 0],
    ["3 projects", undefined],
    ["Unspecified", undefined],
  ] as const) {
    const job = listing(text);
    assert.equal(job.minYears, min, text);
    assert.equal(job.experienceText, text);
    assert.equal(job.workMode, "onsite");
    assert.equal(
      rank({ skills: ["Python"], years: 1 }, [job])[0].experience,
      min == null ? "unknown" : min <= 1 ? "meets" : "below",
    );
  }
});
test("resume durations preserve months and ignore non-work dates", () => {
  assert.equal(yearsWorked("18 months of industry experience"), 1.5);
  assert.equal(yearsWorked("2 years and 6 months of experience"), 2.5);
  assert.equal(yearsWorked("5 months experience"), 5 / 12);
  assert.equal(
    yearsWorked("Work Experience\nJan 2024 - May 2024\nEducation\n2020 - 2023"),
    5 / 12,
  );
  assert.equal(
    yearsWorked("Training for 3 months. No work experience."),
    undefined,
  );
});
test("distinguishes informational questions from portal requests", () => {
  for (const q of [
    "What is your office's opening time?",
    "At what time is the office opening?",
    "How much does it cost to apply for Alumnx jobs?",
    "What does a Data Analyst role involve?",
  ])
    assert.equal(searchIntent(q).find, false, q);
  for (const q of [
    "What jobs are there for data analysts?",
    "Find me a job on the Alumnx jobs portal",
    "Find remote Python jobs",
    "Are there any backend openings?",
  ])
    assert.equal(searchIntent(q).find, true, q);
  assert.equal(searchTerms("Show me non-remote Python jobs").keyword, "Python");
  assert.equal(
    searchTerms("Find me a job on the Alumnx jobs portal").keyword,
    "",
  );
  assert.equal(
    searchTerms("What jobs are there for data analysts?").keyword,
    "data analysts",
  );
  assert.equal(
    searchTerms("Can you show me jobs that are not remote?").keyword,
    "",
  );
  assert.equal(roleFor("Forward Deployed Engineer"), "FDE");
  assert.equal(roleFor("Financial Analyst"), undefined);
});
test("combined, excluded and conflicting modes on a stored shortlist", async () => {
  const seed: Turn = {
    id: "a",
    question: "Python jobs",
    topic: "Jobs",
    created: "",
    keyword: "Python",
    answer: "Results",
    allJobs: (["remote", "hybrid", "onsite", undefined] as const).map(
      (workMode, i) => ({
        workMode,
        city: i === 2 ? "Pune" : "Delhi",
        title: "Python",
        url: "https://example.org/" + i,
      }),
    ),
  };
  const history = [seed];
  async function ask(q: string) {
    const r = await respond(q, history, undefined, false);
    history.push({ ...r, id: q, question: q, created: "" });
    return r;
  }
  const modes = (r: Awaited<ReturnType<typeof ask>>) =>
    r.jobs?.map((j) => j.job.workMode);
  assert.deepEqual(modes(await ask("Remote or hybrid")), ["remote", "hybrid"]);
  assert.deepEqual(modes(await ask("Why this job?")), ["remote", "hybrid"]);
  assert.deepEqual(modes(await ask("Exclude remote jobs")), ["hybrid"]);
  assert.deepEqual(modes(await ask("All modes")), [
    "remote",
    "hybrid",
    "onsite",
    undefined,
  ]);
  assert.deepEqual(modes(await ask("Non-remote only")), ["hybrid", "onsite"]);
  assert.deepEqual(modes(await ask("Only in Delhi")), ["hybrid"]);
  assert.deepEqual(modes(await ask("Show all jobs")), [
    "remote",
    "hybrid",
    "onsite",
    undefined,
  ]);
  assert.deepEqual(modes(await ask("No remote jobs please")), [
    "hybrid",
    "onsite",
  ]);
  const conflict = await ask("Remote only but exclude remote");
  assert.equal(conflict.topic, "Jobs");
  assert.match(conflict.answer, /which work mode/i);
  assert.equal(conflict.retry, undefined);
  assert.deepEqual(modes(await ask("On-site only")), ["onsite"]);
  await ask("Remote only but exclude remote in Delhi");
  const clarified = await ask("On-site only");
  assert.deepEqual(clarified.cities, ["Delhi"]);
  assert.deepEqual(modes(clarified), []);
  const pending = await respond("Find jobs in Pune", []);
  const excluded = await respond(
    "No remote jobs",
    [{ ...pending, id: "b", question: "Find jobs in Pune", created: "" }],
    undefined,
    false,
  );
  assert.equal(excluded.awaitingKeyword, true);
  assert.deepEqual(excluded.cities, ["Pune"]);
  assert.deepEqual(excluded.workModes?.sort(), ["hybrid", "onsite"]);
});
