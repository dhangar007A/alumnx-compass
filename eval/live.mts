// Opt-in integration check. Synthetic questions, isolated database and no job calls.
import assert from "node:assert/strict";
import { geminiSettings } from "../src/server/gemini.mts";
import type { Thread } from "../src/shared.mts";

process.env.COMPASS_INDEX = "bundled";
delete process.env.ALUMNX_MCP_URL;
delete process.env.DATABASE_URL;
const { createApp } = await import("../src/server/app.mts");
const settings = geminiSettings();
if (!settings) throw Error("Configure Gemini before running this live check.");

const app = await createApp(true);
try {
  const session = await app.inject("/api/threads");
  const headers = { cookie: "compass=" + session.cookies[0].value };
  const threadId = crypto.randomUUID();
  async function post(
    question: string,
    id = crypto.randomUUID(),
    thread = threadId,
  ) {
    const response = await app.inject({
      url: "/api/turns",
      method: "POST",
      headers,
      payload: { question, threadId: thread, id },
    });
    assert.equal(response.statusCode, 200);
    return response.json<Thread>().turns;
  }
  const id = crypto.randomUUID();
  const question =
    "What does the computer vision application do with capacitor labels and units?";
  const [first] = await post(question, id);
  const check = first.meter?.[0];
  assert.equal(check?.stage, "Knowledge");
  assert.equal(check?.failure, undefined);
  assert.ok(check?.nano != null);
  assert.ok(
    first.sources?.some(
      (s) => s.id === "industry" && /capacitor/i.test(s.excerpt || ""),
    ),
  );
  assert.match(first.answer, /capacitor|label/i);
  assert.equal((await post(question, id)).length, 1);
  const [rated, thanks] = await post("Thanks!");
  assert.equal(thanks.meter?.length ?? 0, 0);
  assert.equal(rated.meter?.[1]?.stage, "Sentiment");
  assert.equal(rated.estimate, "Happy");
  const [unknown] = await post(
    "What are the operating hours of the capacitor factory?",
    crypto.randomUUID(),
    crypto.randomUUID(),
  );
  assert.equal(unknown.missing, true);
  assert.equal(unknown.meter?.[0]?.failure, "unsupported");
  const history = (await app.inject({ url: "/api/threads", headers })).json<{
    threads: Thread[];
  }>();
  const attempts = history.threads.flatMap((row) =>
    row.turns.flatMap((t) => t.meter ?? []),
  );
  assert.equal(attempts.length, 3);
  assert.ok(
    attempts.every((m) => m.nano != null && m.model === settings.rates.model),
  );
  console.table(attempts);
  console.log(
    "Verified cited answer, duplicate replay, sentiment, abstention and persisted usage.",
  );
  console.log(
    "Estimated USD",
    attempts.reduce((sum, m) => sum + (m.nano ?? 0), 0) / 1e9,
  );
} finally {
  await app.close();
}
