import type { FieldGroup } from "@/lib/mock-data";

export type FieldReviewDraft = Record<string, { suggestion: string; notes: string; uncertain: boolean }>;
export type AdminFinalValues = Record<string, string>;

type FieldReviewProps = {
  groups: FieldGroup[];
  mode: "admin" | "reviewer";
  draft?: FieldReviewDraft;
  onDraftChange?: (fieldLabel: string, value: { suggestion: string; notes: string; uncertain: boolean }) => void;
  finalValues?: AdminFinalValues;
  onFinalValueChange?: (fieldLabel: string, value: string) => void;
};

export function FieldReview({ groups, mode, draft = {}, onDraftChange, finalValues = {}, onFinalValueChange }: FieldReviewProps) {
  function updateDraft(fieldLabel: string, patch: Partial<{ suggestion: string; notes: string; uncertain: boolean }>) {
    const current = draft[fieldLabel] || { suggestion: "", notes: "", uncertain: false };
    onDraftChange?.(fieldLabel, { ...current, ...patch });
  }

  return (
    <div className="fields">
      {groups.map((group) => (
        <section className="field-group" key={group.group}>
          <h3>{group.group}</h3>
          {group.fields.map((field) => (
            <article className={`field-row ${mode === "admin" ? "field-row--admin" : ""}`} key={field.label}>
              <div className="source-values">
                <p>{field.label}</p>
                <dl>
                  <div>
                    <dt>AI Reading</dt>
                    <dd>{field.aiReading || "-"}</dd>
                  </div>
                  <div>
                    <dt>AI Uncertainty</dt>
                    <dd>{field.aiUncertainty}</dd>
                  </div>
                </dl>
              </div>
              {mode === "admin" ? (
                <label className="field small approved-export-field">
                  <span>Approved Export Value (Make changes here if AI is not accurate)</span>
                  <input
                    aria-label={`${field.label} approved export value`}
                    value={finalValues[field.label] ?? (field as { finalApprovedValue?: string }).finalApprovedValue ?? field.aiReading}
                    onChange={(event) => onFinalValueChange?.(field.label, event.target.value)}
                  />
                </label>
              ) : (
                <>
                  <label className="field small">
                    <span>Suggestion</span>
                    <input
                      aria-label={`${field.label} suggestion`}
                      value={draft[field.label]?.suggestion || ""}
                      onChange={(event) => updateDraft(field.label, { suggestion: event.target.value })}
                    />
                  </label>
                  <label className="check-field">
                    <input
                      aria-label={`${field.label} uncertain`}
                      checked={draft[field.label]?.uncertain || false}
                      type="checkbox"
                      onChange={(event) => updateDraft(field.label, { uncertain: event.target.checked })}
                    />
                    <span>Uncertain</span>
                  </label>
                </>
              )}
              {mode === "reviewer" && (
                <label className="field comment">
                  <span>Notes</span>
                  <input
                    placeholder="Optional note"
                    aria-label={`${field.label} notes`}
                    value={draft[field.label]?.notes || ""}
                    onChange={(event) => updateDraft(field.label, { notes: event.target.value })}
                  />
                </label>
              )}
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}
