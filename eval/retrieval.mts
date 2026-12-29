import { readFileSync } from "node:fs";
import { buildSearch, type Section } from "../src/domain/retrieval.mts";

const input = process.argv.includes("--paraphrases")
  ? "paraphrases.json"
  : "questions.json";
const questions: string[][] = JSON.parse(
  readFileSync(new URL(input, import.meta.url), "utf8"),
);
const snapshot: { sections: Section[]; sha256: string } = JSON.parse(
  readFileSync(0, "utf8"),
);
console.log(
  "Local overview",
  snapshot.sha256,
  snapshot.sections.length,
  "sections",
);
for (const expand of [false, true]) {
  const search = buildSearch(snapshot.sections, expand);
  let first = 0,
    top3 = 0;
  for (const [target, query] of questions) {
    if (!snapshot.sections.some((d) => d.id === target))
      throw Error("Unknown label " + target);
    const ids = search(query).map((r) => r.section.id);
    if (ids[0] === target) first++;
    if (ids.includes(target)) top3++;
    if (ids[0] !== target)
      console.log(
        ids.includes(target) ? "lower" : "miss",
        query,
        "=>",
        ids.join(", "),
      );
  }
  console.log({ aliases: expand, first, top3, total: questions.length });
}
