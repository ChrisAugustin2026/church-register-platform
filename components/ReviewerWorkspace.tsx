"use client";

import { useEffect, useMemo, useState } from "react";
import { FieldReview, type FieldReviewDraft } from "@/components/FieldReview";
import type { FieldGroup } from "@/lib/mock-data";

type ReviewerWorkspaceProps = {
  groups: FieldGroup[];
  recordCount: number;
};

export function ReviewerWorkspace({ groups, recordCount }: ReviewerWorkspaceProps) {
  const [assignedGroups, setAssignedGroups] = useState<FieldGroup[]>(groups);
  const [assignedRecordNumber, setAssignedRecordNumber] = useState(1);
  const [assignedRecordCount, setAssignedRecordCount] = useState(recordCount);
  const [draft, setDraft] = useState<FieldReviewDraft>({});
  const [status, setStatus] = useState("Draft not saved yet.");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function loadAssignmentFields() {
      const response = await fetch("/api/reviewer/assigned-records", {
        headers: { "x-demo-role": "reviewer" }
      });
      const result = await response.json();
      const firstRecord = result.records?.[0];

      if (!isMounted || !firstRecord?.fields) return;

      setAssignedGroups(firstRecord.fields);
      setAssignedRecordNumber(firstRecord.recordNumber || 1);
      setAssignedRecordCount(result.records?.length || recordCount);
      setStatus(`Loaded assigned Record ${firstRecord.recordNumber || 1}.`);
    }

    loadAssignmentFields().catch(() => {
      if (isMounted) {
        setStatus("Could not load assigned fields. Showing sample fields.");
      }
    });

    return () => {
      isMounted = false;
    };
  }, [recordCount]);

  const fieldPayload = useMemo(
    () =>
      Object.entries(draft).map(([fieldLabel, value]) => ({
        fieldLabel,
        suggestion: value.suggestion,
        notes: value.notes,
        uncertain: value.uncertain
      })),
    [draft]
  );

  function updateDraft(fieldLabel: string, value: { suggestion: string; notes: string; uncertain: boolean }) {
    setDraft((current) => ({ ...current, [fieldLabel]: value }));
  }

  async function saveReview(action: "draft" | "submit") {
    setIsSaving(true);

    try {
      const response = await fetch("/api/reviewer/reviews", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-demo-role": "reviewer"
        },
        body: JSON.stringify({
          action,
          recordNumber: assignedRecordNumber,
          fields: fieldPayload
        })
      });
      const result = await response.json();
      setStatus(`${result.message} Persistence: ${result.persistence}.`);
    } catch {
      setStatus("Could not save review. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="field-editor">
      <div className="record-header">
        <div>
          <p className="eyebrow">Reviewer Workspace</p>
          <h2>Record {assignedRecordNumber} of {assignedRecordCount}</h2>
          <p className="helper">Reviewers correct or suggest values. They cannot choose AI models or approve records.</p>
        </div>
        <span className="status">Assigned</span>
      </div>
      <FieldReview groups={assignedGroups} mode="reviewer" draft={draft} onDraftChange={updateDraft} />
      <div className="saved-state">{status}</div>
      <div className="actions">
        <button className="secondary" disabled={isSaving} type="button" onClick={() => saveReview("draft")}>
          {isSaving ? "Saving..." : "Save Draft"}
        </button>
        <button className="primary" disabled={isSaving} type="button" onClick={() => saveReview("submit")}>
          Submit to Admin
        </button>
      </div>
    </section>
  );
}
