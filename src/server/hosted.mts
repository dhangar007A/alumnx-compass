// Hosted entry point. Environment variables come from the service, never a local .env.
import { existsSync } from "node:fs";
import { geminiSettings } from "./gemini.mts";
import { portalEndpoint } from "./jobs.mts";

const env = process.env;
if (!existsSync("dist/index.html"))
  throw Error("Run npm run build before hosting.");
if (env.COMPASS_TEST === "1")
  throw Error("Test mode must be disabled when hosting.");
const db = env.DATABASE_URL;
if (
  !db ||
  !URL.canParse(db) ||
  !["postgresql:", "postgres:"].includes(new URL(db).protocol) ||
  !new URL(db).hostname
)
  throw Error("Provide a PostgreSQL DATABASE_URL for hosted storage.");
if (
  (env.GEMINI_API_KEY || env.GEMINI_KEY_ENV || env.GEMINI_BASE_URL) &&
  !geminiSettings()
)
  throw Error(
    "Incomplete Gemini configuration. Check the model, credential and gateway settings.",
  );
if (env.ALUMNX_MCP_URL) {
  try {
    portalEndpoint();
  } catch {
    throw Error("Invalid ALUMNX_MCP_URL.");
  }
}
env.NODE_ENV = "production";
env.HOST = "0.0.0.0";
try {
  await import("./index.mts");
} catch {
  console.error(
    "Compass startup failed. Verify the port, database connection and schema permissions.",
  );
  process.exit(1);
}
