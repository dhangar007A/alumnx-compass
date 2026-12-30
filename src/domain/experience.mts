// Keep the API in years for existing chats, but parse and compare in months.
const amount = String.raw`\d{1,2}(?:\.\d{1,2})?`;
const yearUnit = "years?|yrs?";
const monthUnit = "months?|mos?|mths?";
const unit = "(?:" + yearUnit + "|" + monthUnit + ")";
const duration = new RegExp(
  String.raw`\b(${amount})\s*\+?\s*(${unit})\b(?:\s*(?:and\s+|,\s*)?(${amount})\s*(${monthUnit})\b)?`,
  "i",
);
const declared = new RegExp(
  duration.source +
    String.raw`(?:\s+of)?\s+(?:(?:professional|work|industry|relevant)\s+)?experience\b`,
  "i",
);
const range = new RegExp(
  String.raw`^(${amount})\s*(${unit})?\s*(?:[-–—]|to)\s*(${amount})\s*(${unit})\b`,
  "i",
);
function monthsFor(value: string, unit: string) {
  return Math.round(Number(value) * (/^m/i.test(unit) ? 1 : 12));
}
function yearsFromMatch(m: RegExpMatchArray) {
  const total = monthsFor(m[1], m[2]) + Number(m[3] ?? 0);
  return total <= 840 ? total / 12 : undefined;
}
export function minimumYears(raw?: string) {
  if (!raw) return;
  const text = raw
    .trim()
    .replace(/^(?:min(?:imum)?\.?\s*(?:of\s+|:\s*)?|at least\s+|from\s+)/i, "");
  if (/^(?:freshers?|no experience required)\b/i.test(text)) return 0;
  const bounds = text.match(range);
  if (bounds) {
    const low = monthsFor(bounds[1], bounds[2] || bounds[4]);
    const high = monthsFor(bounds[3], bounds[4]);
    return low <= high && low <= 840 ? low / 12 : undefined;
  }
  const m = text.match(duration);
  if (m?.index === 0) return yearsFromMatch(m);
}
export function experienceLabel(years: number) {
  const total = Math.round(years * 12),
    whole = Math.floor(total / 12),
    rest = total % 12;
  const parts = [];
  if (whole || !rest) parts.push(whole + (whole === 1 ? " year" : " years"));
  if (rest) parts.push(rest + (rest === 1 ? " month" : " months"));
  return parts.join(" ");
}

// Fallback to employment dates, merging overlaps and excluding education.
const months = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
const datePattern =
  "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?[ ,]+((?:19|20)\\d{2})";
const dates = new RegExp(
  datePattern +
    "\\s*(?:-|–|—|to)\\s*(?:" +
    datePattern +
    "|present|current|now)\\b",
  "gi",
);
const monthId = (month: string, year: string) =>
  Number(year) * 12 + months.indexOf(month.slice(0, 3).toLowerCase());
export function experienceEstimate(text: string, now = new Date()) {
  const explicit = text.match(declared);
  if (explicit) {
    const years = yearsFromMatch(explicit);
    // Only the duration pattern is eligible for preview, never the surrounding line.
    if (years != null)
      return {
        years,
        evidence: "Resume says “" + explicit[0].replace(/\s+/g, " ") + "”",
      };
    return;
  }
  const body = text.split(
    /^\s*(?:(?:employment|work|professional|relevant|industry)\s+)?(?:experience|employment|work history|employment history)\s*:?\s*$/im,
  )[1];
  if (!body) return;
  const employment = body.split(
    /^\s*(?:education|certifications?|projects?|skills|awards|volunteering|qualifications?|technical skills|personal projects)\s*:?\s*$/im,
  )[0];
  const covered = new Set<number>();
  const current = now.getUTCFullYear() * 12 + now.getUTCMonth();
  for (const [, m, y, endM, endY] of employment.matchAll(dates)) {
    const start = monthId(m, y),
      end = endM ? monthId(endM, endY) : current;
    if (start > end || end > current || current - start >= 70 * 12) continue;
    for (let date = start; date <= end; date++) covered.add(date);
  }
  if (covered.size)
    return {
      years: covered.size / 12,
      evidence: "Estimated from employment dates, counting each month once",
    };
}
export function yearsWorked(text: string, now = new Date()) {
  return experienceEstimate(text, now)?.years;
}
