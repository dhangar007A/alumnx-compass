import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { discover, parseJobs } from "../src/server/jobs.mts";
import type { Candidate, Turn } from "../src/shared.mts";

// Use one-based positions in each fictional portal response. Labels live
// outside the input to the parser and ranker, including the filter oracle.
type Case = {
  profile: Candidate;
  filter: string;
  excluded: number[];
  useful: number[];
  rows: [string, string, string, string, string][];
};
delete process.env.ALUMNX_MCP_URL;
const cases: Case[] = JSON.parse(
  readFileSync(new URL("./jobs.json", import.meta.url), "utf8"),
);
const results = [];
let portal = 0,
  compass = 0,
  violations = 0,
  total = 0;
for (const { profile, filter, excluded, useful, rows } of cases) {
  const raw = rows
    .map(
      ([title, skills, experience, mode, city], i) =>
        `${i + 1}. **${title}** at Example ${i + 1}\n Experience: ${experience} | Mode: ${mode} | Location: ${city} | Skills: ${skills}\n Apply: https://example.org/jobs/${i + 1}`,
    )
    .join("\n\n");
  const allJobs = parseJobs(raw);
  assert.equal(allJobs.length, rows.length);
  const seed: Turn = {
    id: "seed",
    created: "",
    topic: "Jobs",
    answer: "",
    question: "",
    profile,
    allJobs,
  };
  const refined = await discover(filter, undefined, seed);
  assert.ok(refined.jobs && !refined.retry, filter);
  const eligible = rows
    .map((_, i) => i + 1)
    .filter((i) => !excluded.includes(i));
  const order = refined.jobs.map((x) =>
    Number(new URL(x.job.url).pathname.split("/").at(-1)),
  );
  const invalid = order.filter((i) => !eligible.includes(i)).length;
  const hits = (ids: number[]) =>
    ids.slice(0, 3).filter((i) => useful.includes(i)).length;
  assert.ok(useful.every((i) => eligible.includes(i)));
  assert.deepEqual(
    [...order].sort((a, b) => a - b),
    eligible,
    filter,
  );
  results.push({
    role: profile.targetRole,
    filter,
    original: eligible.slice(0, 3).join(" "),
    ranked: order.slice(0, 3).join(" "),
    before: hits(eligible),
    after: hits(order),
    invalid,
  });
  violations += invalid;
  total += order.length;
  portal += hits(eligible);
  compass += hits(order);
}
console.table(results);
console.log(
  `Useful in top three: fixture order ${portal}/${cases.length * 3}, Compass ${compass}/${cases.length * 3}. Filter violations: ${violations}/${total}.`,
);
assert.equal(cases.length, 5);
assert.equal(violations, 0);
for (const row of results) assert.equal(row.after, 3, row.role);
