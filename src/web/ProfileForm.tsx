import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { experienceLabel } from "../domain/experience.mts";
import type { Candidate } from "../shared.mts";
import { hasContact } from "../domain/privacy.mts";

export type ProfilePreview = Candidate & { experienceEvidence?: string };
export function ProfileForm({
  candidate,
  submit,
  local = false,
}: {
  candidate: ProfilePreview;
  local?: boolean;
  submit: (c: Candidate) => void;
}) {
  const [error, setError] = useState("");
  const [years, setYears] = useState(
    candidate.years == null ? "" : String(Number(candidate.years.toFixed(2))),
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget),
          get = (k: string) => String(form.get(k) || "").trim();
        const skills = get("skills")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        if (!skills.length) return setError("Enter at least one skill.");
        const profile = {
          skills,
          targetRole: get("role"),
          education: get("education"),
          years: get("years") ? Number(get("years")) : undefined,
        };
        if (!local && hasContact(profile))
          return setError(
            "Remove email addresses, phone numbers and links before searching.",
          );
        submit(profile);
      }}
    >
      {local ? (
        <p>
          Use the same skills and experience for both roles. Changes stay in
          this dialog.
        </p>
      ) : (
        <p>
          Correct any missing information. Only the fields below will be sent to
          Alumnx Jobs and saved with this chat. Leave out personal contact
          details. Delete the chat to remove your saved profile. Clearing
          cookies alone leaves it on the server.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <label>
        Skills, separated by commas
        <textarea
          name="skills"
          required
          maxLength={900}
          defaultValue={candidate.skills.join(", ")}
          placeholder="Python, SQL, React"
        />
      </label>
      <label>
        Target role
        <input name="role" maxLength={80} defaultValue={candidate.targetRole} />
      </label>
      {!local && (
        <label>
          Qualifications
          <input
            name="education"
            maxLength={100}
            defaultValue={candidate.education}
          />
        </label>
      )}
      <label>
        Years of experience
        <input
          type="number"
          min="0"
          max="70"
          step="any"
          name="years"
          value={years}
          onChange={(e) => setYears(e.target.value)}
        />
        {candidate.experienceEvidence && (
          <small>{candidate.experienceEvidence}</small>
        )}
        {years && Number(years) >= 0 && Number(years) <= 70 && (
          <small>For matching · {experienceLabel(Number(years))}</small>
        )}
      </label>
      <button className="primary">
        <ClipboardCheck />
        {local ? "Compare these jobs" : "Confirm and search jobs"}
      </button>
    </form>
  );
}
