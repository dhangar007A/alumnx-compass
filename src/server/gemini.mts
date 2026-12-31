import type { GenerateContentParameters } from "@google/genai";
import type { Rates } from "../domain/usage.mts";
import type { Meter } from "../shared.mts";

const tariffs = {
  "gemini-3.1-flash-lite": { input: 0.25, output: 1.5 },
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5 },
};
export function geminiSettings() {
  if (process.env.COMPASS_TEST === "1") return;
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
  if (!Object.hasOwn(tariffs, model)) return;
  const rates: Rates = {
    model,
    ...tariffs[model as keyof typeof tariffs],
    revision: "2026-12-30",
  };
  const keyName = process.env.GEMINI_KEY_ENV?.trim();
  const origin = process.env.GEMINI_BASE_URL?.trim();
  // A gateway key is scoped to its configured HTTPS origin. Never fall back to Google.
  if (keyName || origin) {
    if (
      !keyName ||
      !/^GEMINI_[A-Z0-9_]+_KEY$/.test(keyName) ||
      !origin ||
      !URL.canParse(origin)
    )
      return;
    const url = new URL(origin);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      return;
    const apiKey = process.env[keyName]?.trim();
    if (apiKey) return { apiKey, baseUrl: url.origin, rates };
    return;
  }
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) return { apiKey, baseUrl: undefined, rates };
}
export type GeminiSettings = NonNullable<ReturnType<typeof geminiSettings>>;
type Failure = NonNullable<Meter["failure"]>;
export function failureFor(err: unknown): Failure {
  const e = err as { status?: number; message?: string };
  if (e?.status === 401 || e?.status === 403) return "access";
  if (e?.status === 429)
    return /budget|monthly/i.test(e.message || "") ? "budget" : "rate";
  if (e?.status === 400) return "request";
  return "unavailable";
}
export function createLimiter() {
  const recent: number[] = [];
  let until = 0;
  return {
    reserve(now: number, sentiment = false) {
      while (recent.length && recent[0] <= now - 60000) recent.shift();
      if (now < until || recent.length >= (sentiment ? 24 : 30)) return false;
      recent.push(now);
      return true;
    },
    pause(now: number) {
      until = now + 60000;
    },
  };
}
const limiter = createLimiter();
export async function requestGemini(
  settings: GeminiSettings,
  attempt: Meter,
  contents: string,
  config: NonNullable<GenerateContentParameters["config"]>,
) {
  const { apiKey, baseUrl, rates } = settings;
  const params = { model: rates.model, contents, config };
  // Reserve room for SDK serialization and reject oversize inputs before any request.
  if (
    Buffer.byteLength(JSON.stringify(params)) > 175000 ||
    (config.maxOutputTokens ?? 0) > 4096
  ) {
    attempt.failure = "request";
    attempt.nano = 0;
    return;
  }
  if (!limiter.reserve(Date.now(), attempt.stage === "Sentiment")) {
    attempt.failure = "rate";
    attempt.nano = 0;
    return;
  }
  const started = performance.now();
  try {
    const { GoogleGenAI } = await import("@google/genai");
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { baseUrl, retryOptions: { attempts: 1 }, timeout: 20000 },
    });
    return await ai.models.generateContent(params);
  } catch (err) {
    attempt.failure = failureFor(err);
    if (baseUrl && (attempt.failure === "rate" || attempt.failure === "budget"))
      limiter.pause(Date.now());
    // Never include upstream error bodies, credentials or prompts in a chat or log.
    return;
  } finally {
    attempt.duration = Math.round(performance.now() - started);
  }
}
