// Read-only release probe. Do not send credentials, ask questions or spend credits.
const [origin, expected] = process.argv.slice(2);
const url = new URL(origin || "http://127.0.0.1:4173");
if (
  (url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )) ||
  url.username ||
  url.password ||
  url.pathname !== "/" ||
  url.search ||
  url.hash
)
  throw Error("Provide a service origin");
if (expected && !/^[a-f0-9]{12,40}$/i.test(expected))
  throw Error("Expected a commit ID of at least 12 characters");
async function check(path: string, status = 200) {
  const r = await fetch(new URL(path, url), {
    signal: AbortSignal.timeout(90000),
    redirect: "error",
  });
  console.log(path, r.status);
  if (r.status !== status) throw Error("Unexpected release response");
  return r;
}
const health = await (await check("/api/health")).json();
if (health.ok !== true) throw Error("Database health check failed");
const revision =
  typeof health.revision === "string" && /^[a-f0-9]{12}$/i.test(health.revision)
    ? health.revision
    : undefined;
console.log("Build", revision ?? "unreported");
const home = await check("/");
const html = await home.text();
const asset = html.match(/src="(\/assets\/[-_a-z0-9]+\.js)"/i)?.[1];
if (!asset) throw Error("Missing application entry");
const script = await check(asset);
if (!script.headers.get("content-type")?.includes("javascript"))
  throw Error("Expected JavaScript");
const guest = await check("/api/threads");
const cookie = guest.headers
  .getSetCookie()
  .find((c) => c.startsWith("compass="));
if (
  !cookie ||
  !/HttpOnly/i.test(cookie) ||
  !/SameSite=Lax/i.test(cookie) ||
  (url.protocol === "https:" && !/; Secure/i.test(cookie))
)
  throw Error("Unexpected guest cookie settings");
const data = await guest.json();
if (data.threads?.length !== 0 || data.saved?.length !== 0)
  throw Error("Unexpected fresh-session data");
console.log("Configured integrations", {
  jobs: !!data.jobs,
  gemini: !!data.gemini,
});
if (expected && revision?.toLowerCase() !== expected.slice(0, 12).toLowerCase())
  throw Error("Expected release is not confirmed");
