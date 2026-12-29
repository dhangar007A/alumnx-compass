import { readFileSync } from "node:fs";
import { buildSearch, type Section } from "../src/domain/retrieval.mts";
import { overview } from "../src/server/overview.mts";

const full = process.argv.includes("--full");
const sections: Section[] = full
  ? JSON.parse(readFileSync("private/knowledge.json", "utf8")).sections
  : overview;
console.log(
  full ? "Local index" : "Bundled notes",
  sections.length,
  "sections",
);
const results = [];
for (const file of ["questions.json", "paraphrases.json"]) {
  const questions: string[][] = JSON.parse(
    readFileSync(new URL(file, import.meta.url), "utf8"),
  );
  for (const aliases of [false, true]) {
    const search = buildSearch(sections, aliases);
    let first = 0,
      top3 = 0;
    for (const [target, query] of questions) {
      if (!sections.some((s) => s.id === target))
        throw Error("Unknown label " + target);
      const ids = search(query, 3).map((r) => r.section.id);
      if (ids[0] === target) first++;
      if (ids.includes(target)) top3++;
      if (process.argv.includes("--details") && ids[0] !== target)
        console.log({ file, aliases, query, target, ids });
    }
    results.push({ file, aliases, first, top3, total: questions.length });
  }
}
console.table(results);
