import { createAllowance } from "./allowance.mts";
import { hasContact } from "../domain/privacy.mts";
import Fastify from "fastify";
import multipart from "@fastify/multipart";
import cookies from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import assets from "@fastify/static";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { fork } from "node:child_process";
import { z } from "zod";
import { respond, assess } from "./agent.mts";
import { geminiSettings } from "./gemini.mts";
import { summarize } from "../domain/report.mts";
import type { Thread, Turn } from "../shared.mts";

declare module "fastify" {
  interface FastifyRequest {
    owner: string;
  }
}
const profile = z.object({
  skills: z.array(z.string().trim().min(1).max(60)).min(1).max(80),
  education: z.string().max(100).optional(),
  years: z.number().min(0).max(70).optional(),
  targetRole: z.string().max(80).optional(),
});
const uuid = z.string().uuid();
const publicTurn = ({ allJobs, ...rest }: Turn) => rest;
const visible = (row: Thread) => ({ ...row, turns: row.turns.map(publicTurn) });

export async function createApp(test = false) {
  const app = Fastify({ logger: false, bodyLimit: 30000 });
  const pool =
    !test && process.env.DATABASE_URL
      ? new pg.Pool({ connectionString: process.env.DATABASE_URL })
      : null;
  if (!pool && !test && process.env.COMPASS_TEST !== "1")
    mkdirSync("private", { recursive: true });
  const local = pool
    ? null
    : new PGlite(
        test || process.env.COMPASS_TEST === "1"
          ? "memory://"
          : "private/postgres",
      );
  const query = async <T = Thread,>(sql: string, params: unknown[] = []) => {
    const result = pool
      ? await pool.query(sql, params)
      : await local!.query(sql, params);
    return result.rows as T[];
  };
  await query(
    "CREATE TABLE IF NOT EXISTS compass_threads (id uuid PRIMARY KEY, owner uuid NOT NULL, title text NOT NULL, updated timestamptz DEFAULT now(), turns jsonb NOT NULL)",
  );
  await query(
    "CREATE INDEX IF NOT EXISTS by_owner ON compass_threads(owner,updated DESC)",
  );
  await query(
    "CREATE TABLE IF NOT EXISTS compass_bookmarks(owner uuid NOT NULL,url text NOT NULL,created timestamptz DEFAULT now(),PRIMARY KEY(owner,url))",
  );
  const allowance = await createAllowance(query);
  async function bookmarks(owner: string) {
    return (
      await query<{ url: string }>(
        "SELECT url FROM compass_bookmarks WHERE owner=$1 ORDER BY created DESC",
        [owner],
      )
    ).map((r) => r.url);
  }
  const hasListing =
    "SELECT 1 FROM compass_threads t WHERE t.owner=$1 AND t.turns @> jsonb_build_array(jsonb_build_object('jobs',jsonb_build_array(jsonb_build_object('job',jsonb_build_object('url', TARGET_URL)))))";
  app.put("/api/bookmarks", async (req, res) => {
    const { url, saved } = z
      .object({ url: z.string().url().max(1800), saved: z.boolean() })
      .parse(req.body);
    return locked(req.owner, "bookmarks-" + req.owner, async () => {
      if (saved) {
        const [found] = await query(
          hasListing.replace("TARGET_URL", "$2::text"),
          [req.owner, url],
        );
        if (!found)
          return res
            .code(404)
            .send({ error: "This listing is no longer in your chats." });
        await query(
          "INSERT INTO compass_bookmarks(owner,url) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [req.owner, url],
        );
      } else
        await query("DELETE FROM compass_bookmarks WHERE owner=$1 AND url=$2", [
          req.owner,
          url,
        ]);
      return bookmarks(req.owner);
    });
  });
  app.addHook("onClose", async () => {
    await pool?.end();
    await local?.close();
  });
  await app.register(cookies);
  await app.register(multipart, {
    limits: { fileSize: 5 * 1024 * 1024, files: 1, parts: 1 },
  });
  await app.register(rateLimit, {
    max: 160,
    timeWindow: 60000,
    // Each isolated browser context downloads the entire bundle from one IP.
    allowList: (req) =>
      process.env.COMPASS_TEST === "1" &&
      process.env.NODE_ENV === "test" &&
      req.method === "GET" &&
      (req.url === "/" ||
        req.url.startsWith("/assets/") ||
        req.url === "/compass.svg"),
  });
  app.setErrorHandler((err: any, _, reply) => {
    const status = err instanceof z.ZodError ? 400 : err.statusCode || 500;
    reply.code(status).send({
      error:
        status === 429
          ? "Too many requests. Try again in a minute."
          : status === 413
            ? "Choose a file smaller than 5 MB."
            : status === 400
              ? "Please check your input."
              : "Could not complete your request. Please try again.",
    });
  });
  app.decorateRequest("owner", "");
  app.addHook("onRequest", async (req, res) => {
    res
      .header("X-Content-Type-Options", "nosniff")
      .header("Referrer-Policy", "no-referrer");
    res.header(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    );
    if (!req.url.startsWith("/api/")) return;
    res.header("Cache-Control", "no-store");
    if (req.url === "/api/health") return;
    if (
      req.headers.origin &&
      !["https://" + req.host, "http://" + req.host].includes(
        req.headers.origin,
      )
    )
      return res.code(403).send({ error: "Cross-origin requests blocked." });
    const session = uuid.safeParse(req.cookies.compass);
    req.owner = session.success ? session.data : randomUUID();
    if (!session.success)
      res.setCookie("compass", req.owner, {
        httpOnly: true,
        path: "/",
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 86400,
      });
  });
  app.get("/api/health", async () => {
    await query("SELECT 1");
    const revision = process.env.RENDER_GIT_COMMIT;
    return {
      ok: true,
      revision:
        revision && /^[a-f0-9]{40}$/i.test(revision)
          ? revision.slice(0, 12)
          : undefined,
    };
  });
  app.get("/api/threads", async (req) => {
    const ai = geminiSettings();
    return {
      saved: await bookmarks(req.owner),
      threads: (
        await query(
          "SELECT id,title,updated,turns FROM compass_threads WHERE owner=$1 ORDER BY updated DESC",
          [req.owner],
        )
      ).map(visible),
      jobs: !!process.env.ALUMNX_MCP_URL,
      gemini: !!ai,
      model: ai?.rates.model,
      gateway: !!ai?.baseUrl,
      staff: !!process.env.STAFF_TOKEN,
    };
  });
  const busy = new Map<string, string>();
  const clearing = new Set<string>();
  const locked = async (
    owner: string,
    id: string,
    fn: () => Promise<unknown>,
  ) => {
    if (busy.has(id) || clearing.has(owner))
      throw Object.assign(Error(), { statusCode: 409 });
    busy.set(id, owner);
    try {
      return await fn();
    } finally {
      busy.delete(id);
    }
  };
  app.post(
    "/api/turns",
    { config: { rateLimit: { max: 25, timeWindow: 60000 } } },
    async (req, res) => {
      const { threadId, id, question, candidate, allowModel, jobView } = z
        .object({
          threadId: uuid,
          id: uuid,
          question: z.string().trim().min(1).max(1500),
          allowModel: z.boolean().default(true),
          candidate: profile.optional(),
          jobView: z
            .object({
              turnId: uuid,
              visible: z.array(z.number().int().nonnegative()).max(15),
            })
            .optional(),
        })
        .parse(req.body);
      if (candidate && hasContact(candidate))
        return res.code(400).send({
          error:
            "Remove email addresses, phone numbers and links from the profile.",
        });
      return locked(req.owner, threadId, async () => {
        const [existing] = await query(
          "SELECT id,title,updated,turns FROM compass_threads WHERE owner=$1 AND id=$2",
          [req.owner, threadId],
        );
        if (
          !existing &&
          (await query("SELECT 1 FROM compass_threads WHERE id=$1", [threadId]))
            .length
        )
          return res.code(404).send({ error: "Chat unavailable." });
        const reserve = allowance(req.owner);
        const turns = existing?.turns ?? [];
        if (existing && turns.some((t) => t.id === id))
          return visible(existing);
        if (turns.length >= 100)
          return res.code(400).send({ error: "Start a new chat to continue." });
        const started = performance.now();
        const [result] = await Promise.all([
          respond(
            question,
            turns,
            candidate,
            allowModel && !jobView,
            jobView,
            reserve,
          ),
          !allowModel || candidate || jobView
            ? undefined
            : assess(turns.at(-1), question, reserve),
        ]);
        turns.push({
          ...result,
          localOnly: !allowModel || !!jobView || undefined,
          duration: Math.round(performance.now() - started),
          id,
          question,
          created: new Date().toISOString(),
        });
        const [saved] = await query(
          "INSERT INTO compass_threads (id,owner,title,turns) VALUES ($1,$2,$3,$4) ON CONFLICT(id) DO UPDATE SET turns=EXCLUDED.turns,updated=now() WHERE compass_threads.owner=$2 RETURNING id,title,updated,turns",
          [threadId, req.owner, question.slice(0, 65), JSON.stringify(turns)],
        );
        if (!saved) return res.code(404).send({ error: "Chat unavailable." });
        return visible(saved);
      });
    },
  );
  app.put("/api/feedback", async (req, res) => {
    const feedback = z
      .union([
        z.object({
          id: uuid,
          threadId: uuid,
          rating: z.enum(["Happy", "Neutral", "Not happy"]),
        }),
        z.object({
          id: uuid,
          threadId: uuid,
          index: z.number().int().nonnegative(),
          helpful: z.boolean().nullable(),
        }),
      ])
      .parse(req.body);
    const { id, threadId } = feedback;
    return locked(req.owner, threadId, async () => {
      const [thread] = await query(
        "SELECT id,title,updated,turns FROM compass_threads WHERE id=$1 AND owner=$2",
        [threadId, req.owner],
      );
      const message = thread?.turns.find((t) => t.id === id);
      if (!message) return res.code(404).send({ error: "Reply unavailable." });
      if ("rating" in feedback) message.rating = feedback.rating;
      else {
        const item = message.jobs?.[feedback.index];
        if (!item) return res.code(404).send({ error: "Listing unavailable." });
        if (feedback.helpful === null) delete item.helpful;
        else item.helpful = feedback.helpful;
      }
      await query(
        "UPDATE compass_threads SET turns=$1 WHERE id=$2 AND owner=$3",
        [JSON.stringify(thread.turns), threadId, req.owner],
      );
      return visible(thread);
    });
  });
  app.delete("/api/threads", async (req, res) => {
    if (clearing.has(req.owner) || [...busy.values()].includes(req.owner))
      return res
        .code(409)
        .send({ error: "Wait for the current change to finish." });
    clearing.add(req.owner);
    try {
      await query(
        "WITH cleared AS (DELETE FROM compass_threads WHERE owner=$1) DELETE FROM compass_bookmarks WHERE owner=$1",
        [req.owner],
      );
      return { ok: true, saved: [] };
    } finally {
      clearing.delete(req.owner);
    }
  });
  app.delete("/api/threads/:id", async (req) => {
    const { id } = z.object({ id: uuid }).parse(req.params);
    return locked(req.owner, id, async () => {
      await query("DELETE FROM compass_threads WHERE owner=$1 AND id=$2", [
        req.owner,
        id,
      ]);
      await query(
        "DELETE FROM compass_bookmarks b WHERE owner=$1 AND NOT EXISTS (" +
          hasListing.replace("TARGET_URL", "b.url") +
          ")",
        [req.owner],
      );
      return { ok: true, saved: await bookmarks(req.owner) };
    });
  });
  app.get(
    "/api/staff",
    { config: { rateLimit: { max: 8, timeWindow: 60000 } } },
    async (req, res) => {
      if (
        !process.env.STAFF_TOKEN ||
        req.headers.authorization !== "Bearer " + process.env.STAFF_TOKEN
      )
        return res
          .code(403)
          .send({ error: "Staff access requires a valid token." });
      const rows = await query(
        "SELECT id,turns FROM compass_threads ORDER BY updated DESC",
      );
      const reports = rows.map(({ id, turns }) => ({
        id,
        turns: turns.map(summarize),
      }));
      if ((req.query as { daily?: string }).daily !== "1") return reports;
      const [current] = await query<{ total: number; sentiment: number }>(
        "SELECT total,sentiment FROM compass_calls WHERE day=(now() AT TIME ZONE 'UTC')::date",
      );
      return {
        reports,
        daily: {
          limit: allowance.limit,
          total: current?.total ?? 0,
          sentiment: current?.sentiment ?? 0,
        },
      };
    },
  );
  app.post(
    "/api/preview",
    { config: { rateLimit: { max: 8, timeWindow: 60000 } } },
    async (req, res) => {
      const file = await req.file();
      if (!file)
        return res.code(400).send({ error: "Select a PDF or Word file." });
      const bytes = await file.toBuffer();
      const ext = file.filename.split(".").at(-1)?.toLowerCase();
      const data = await new Promise((resolve) => {
        // A crash in a native PDF dependency must not bring down the web process.
        const worker = fork(new URL("./extract.mjs", import.meta.url), [], {
          env: {},
          execArgv: ["--experimental-strip-types", "--max-old-space-size=192"],
          serialization: "advanced",
          stdio: ["ignore", "ignore", "ignore", "ipc"],
        });
        const timer = setTimeout(() => finish(null), 10000);
        function finish(v: unknown) {
          clearTimeout(timer);
          resolve(v);
          if (worker.exitCode === null && !worker.killed) worker.kill();
        }
        worker.once("message", finish);
        worker.once("error", () => finish(null));
        worker.once("exit", () => finish(null));
        worker.send({ bytes, ext }, (err) => {
          if (err) finish(null);
        });
      });
      if (!data)
        return res.code(422).send({
          error:
            "I couldn’t read that file. Use a text-based PDF (up to 15 pages), DOC or DOCX under 5 MB.",
        });
      return data;
    },
  );
  if (!test) await app.register(assets, { root: resolve("dist") });
  return app;
}
