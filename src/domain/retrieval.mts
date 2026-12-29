export type Section = {
  id: string;
  page: number;
  heading: string;
  text: string;
};

const stop = new Set(
  "a an the is does are as which with my and or in on into for i how what when will do me it to of if can our be at by should did that from about who where there you".split(
    " ",
  ),
);
const aliases: Record<string, string> = {
  price: "fee",
  cost: "fee",
  fees: "fee",
  tax: "gst",
  tuition: "fee",
  charges: "fee",
  mentoring: "mentorship",
  programmes: "program",
  programme: "program",
  guaranteed: "guarantee",
  job: "jobs",
  employment: "jobs",
  debug: "debugging",
  vp: "vps",
  grades: "assessment",
  classes: "sessions",
  graduates: "graduate",
  alumnus: "alumni",
  mentors: "mentorship",
};
function tokenize(s: string, expand: boolean) {
  const terms =
    s
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  return terms
    .filter((t) => !stop.has(t))
    .map((t) => (expand ? (aliases[t] ?? t) : t));
}

// BM25 over a small immutable collection. Scores order candidates, never certify an answer.
export function buildSearch(sections: Section[], expand = true) {
  const df = new Map<string, number>();
  const docs = sections.map((section) => {
    const terms = tokenize(section.heading + " " + section.text, expand);
    const counts = new Map<string, number>();
    for (const t of terms) counts.set(t, (counts.get(t) ?? 0) + 1);
    for (const t of counts.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    return { section, counts, length: terms.length };
  });
  const mean = docs.reduce((sum, d) => sum + d.length, 0) / docs.length || 1;
  return (query: string, limit = 3) => {
    const terms = new Set(tokenize(query, expand));
    const scored = docs.map(({ section, counts, length }) => {
      let score = 0;
      for (const term of terms) {
        const freq = counts.get(term);
        if (!freq) continue;
        const idf = Math.log((docs.length + 1) / (df.get(term)! + 0.5));
        score +=
          (idf * (freq * 2.2)) / (freq + 1.2 * (0.25 + (0.75 * length) / mean));
      }
      return { section, score };
    });
    return scored
      .filter((d) => d.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  };
}
