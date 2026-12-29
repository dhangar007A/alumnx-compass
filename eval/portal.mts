import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const client = new Client({ name: "compass-check", version: "1" });
try {
  const u = new URL(process.env.ALUMNX_MCP_URL!);
  if (u.origin !== "https://api.alumnx.com" || !u.pathname.startsWith("/mcp/"))
    throw Error();
  await client.connect(
    new StreamableHTTPClientTransport(u, {
      requestInit: { redirect: "error" },
    }),
    { timeout: 12000 },
  );
  const { tools } = await client.listTools();
  for (const t of tools.filter((t) =>
    ["search_jobs_by_keyword", "search_jobs_by_resume"].includes(t.name),
  )) {
    console.log(
      t.name,
      JSON.stringify(t.inputSchema)
        .replaceAll(u.href, "[redacted]")
        .slice(0, 1400),
    );
    if (process.argv.includes("--fixture")) {
      const args =
        t.name === "search_jobs_by_keyword"
          ? { keyword: "Python", topN: 2 }
          : {
              resumeText:
                "Fictional sample. Backend developer with 2 years of experience in Python, SQL, FastAPI and Docker. B.Tech Computer Science.",
              topN: 2,
            };
      const result = await client.callTool({ name: t.name, arguments: args });
      console.log(
        JSON.stringify(result)
          .replaceAll(u.href, "[redacted]")
          .replace(/https?:[^\s"\\]+/g, "[link]")
          .slice(0, 1800),
      );
    }
  }
} catch (e) {
  console.log(
    "Could not inspect job searches",
    (e as any)?.code,
    (e as any)?.cause?.code,
  );
  process.exitCode = 1;
} finally {
  await client.close().catch(() => {});
}
