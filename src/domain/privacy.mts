import type { Candidate } from "../shared.mts";

// Apply the same check in the editor and before any provider request.
export function hasContact(c: Candidate) {
  return [c.targetRole, c.education, ...c.skills].some(
    (value) =>
      value &&
      /@|https?:\/\/|www\.|\b(?:linkedin\.com|github\.com)\/|(?:\d[\s().+-]*){9,}/i.test(
        value,
      ),
  );
}
