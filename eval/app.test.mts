import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/server/app.mts";
import { parseJobs } from "../src/server/jobs.mts";
import { respond, assess } from "../src/server/agent.mts";
import type { Turn } from "../src/shared.mts";
import { readFileSync } from "node:fs";
import { yearsWorked } from "../src/domain/experience.mts";

// Keep the test suite offline even when credentials are set in the shell.
delete process.env.GEMINI_API_KEY;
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
delete process.env.GEMINI_API_KEY;
delete process.env.ALUMNX_MCP_URL;
test("Gemini SDK contract with simulated provider responses, valid evidence and follow-up sentiment", async () => {
  const original = globalThis.fetch;
  process.env.GEMINI_API_KEY = "test-placeholder";
  let response: unknown = {
    answer: "The CEO is Vijender Pochampally.",
    evidence: [{ id: "founder", quote: "Vijender Pochampally" }],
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
    const q = "Who is the CEO of Alumnx?";
    const result = await respond(q, []);
    assert.equal(result.answer, "The CEO is Vijender Pochampally.");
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
      evidence: [{ id: "founder", quote: "Vijender Pochampally" }],
    };
    assert.notEqual((await respond(q, [])).answer, "It costs 500 dollars");
  } finally {
    globalThis.fetch = original;
    delete process.env.GEMINI_API_KEY;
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
