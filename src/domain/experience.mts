// Infer a duration only from month ranges in the employment section.
// Ignore education and project dates. Merge overlaps and allow profile corrections.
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
export function yearsWorked(
  text: string,
  now = new Date(),
): number | undefined {
  const declared = text.match(
    /\b(\d{1,2}(?:\.\d)?)\+?\s*(?:years?|yrs?)(?:\s+of)?\s+(?:(?:professional|work|industry|relevant)\s+)?experience/i,
  );
  if (declared && Number(declared[1]) <= 70) return Number(declared[1]);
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
  return covered.size ? Math.floor((covered.size / 12) * 10) / 10 : undefined;
}
