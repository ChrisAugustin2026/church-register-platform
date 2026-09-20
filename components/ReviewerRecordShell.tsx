"use client";

import { useEffect, useMemo, useState } from "react";
import { FieldReview, type FieldReviewDraft } from "@/components/FieldReview";
import { ReviewerPreview, type DynamicPreviewRecord, type PreviewBoundary } from "@/components/ReviewerPreview";
import type { FieldGroup } from "@/lib/mock-data";

type SavedBoundary = {
  recordNumber?: number;
  topPercent: number;
  heightPercent: number;
  leftPercent: number;
  widthPercent: number;
};

type AssignedRecord = {
  pageLabel?: string;
  sourceFileName?: string;
  sourceImageSrc?: string;
  recordNumber: number;
  headerBoundary?: SavedBoundary;
  recordBoundary?: SavedBoundary;
  fields?: FieldGroup[];
};

function toPreviewBoundary(boundary: SavedBoundary): PreviewBoundary {
  return {
    top: boundary.topPercent,
    height: boundary.heightPercent,
    left: boundary.leftPercent,
    width: boundary.widthPercent
  };
}

export function ReviewerRecordShell({ fallbackGroups, fallbackRecordCount }: {
  fallbackGroups: FieldGroup[];
  fallbackRecordCount: number;
}) {
  const [records, setRecords] = useState<AssignedRecord[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [draft, setDraft] = useState<FieldReviewDraft>({});
  const [status, setStatus] = useState("Loading assigned records...");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function loadAssignment() {
      const response = await fetch("/api/reviewer/assigned-records", {
        headers: { "x-demo-role": "reviewer" }
      });
      const result = await response.json();

      if (!isMounted) return;

      const assignedRecords = (result.records || []) as AssignedRecord[];
      setRecords(assignedRecords);
      setSelectedIndex(0);
      setDraft({});

      if (!assignedRecords.length) {
        setStatus("No records assigned to this reviewer yet.");
      } else {
        setStatus(`Loaded ${assignedRecords.length} assigned record(s) using ${result.persistence} persistence.`);
      }
    }

    loadAssignment().catch(() => {
      if (isMounted) {
        setStatus("Could not load assigned records. Showing sample reviewer data.");
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  const selectedRecord = records[selectedIndex];
  const selectedGroups = selectedRecord?.fields || fallbackGroups;
  const previewRecord = useMemo<DynamicPreviewRecord[] | undefined>(() => {
    if (!selectedRecord?.recordBoundary) return undefined;
    return [{
      ...toPreviewBoundary(selectedRecord.recordBoundary),
      recordNumber: selectedRecord.recordNumber
    }];
  }, [selectedRecord]);
  const headerBoundary = selectedRecord?.headerBoundary ? toPreviewBoundary(selectedRecord.headerBoundary) : undefined;
  const recordCount = records.length || fallbackRecordCount;
  const recordPosition = selectedIndex + 1;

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

  function moveRecord(direction: -1 | 1) {
    setSelectedIndex((current) => {
      const nextIndex = Math.min(Math.max(current + direction, 0), Math.max(records.length - 1, 0));
      if (nextIndex !== current) setDraft({});
      return nextIndex;
    });
  }

  async function saveReview(action: "draft" | "submit") {
    if (!selectedRecord) {
      setStatus("No assigned record is loaded for review.");
      return;
    }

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
          recordNumber: selectedRecord.recordNumber,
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
    <section className="record-workspace record-workspace--stacked reviewer-only">
      <section className="preview-stack">
        <div className="record-header">
          <div>
            <p className="eyebrow">Assigned Source</p>
            <h2>{selectedRecord?.sourceFileName || selectedRecord?.pageLabel || "Header and selected entry stay at the top"}</h2>
          </div>
          <span className="status">Record {recordPosition} of {recordCount}</span>
        </div>
        <ReviewerPreview
          compact
          headerBoundary={headerBoundary}
          records={previewRecord}
          sourceImageSrc={selectedRecord?.sourceImageSrc}
        />
        <p className="saved-state">{status}</p>
        <div className="preview-controls">
          <button disabled={selectedIndex <= 0} type="button" onClick={() => moveRecord(-1)}>Previous</button>
          <button disabled={selectedIndex >= records.length - 1} type="button" onClick={() => moveRecord(1)}>Next</button>
          <button type="button">Contrast</button>
        </div>
      </section>

      <section className="field-editor">
        <div className="record-header">
          <div>
            <p className="eyebrow">Reviewer Workspace</p>
            <h2>Record {selectedRecord?.recordNumber || recordPosition} of {recordCount}</h2>
            <p className="helper">Reviewers correct or suggest values. They cannot choose AI models or approve records.</p>
          </div>
          <span className="status">Assigned</span>
        </div>
        <FieldReview groups={selectedGroups} mode="reviewer" draft={draft} onDraftChange={updateDraft} />
        <div className="actions">
          <button className="secondary" disabled={isSaving || !selectedRecord} type="button" onClick={() => saveReview("draft")}>
            {isSaving ? "Saving..." : "Save Draft"}
          </button>
          <button className="primary" disabled={isSaving || !selectedRecord} type="button" onClick={() => saveReview("submit")}>
            Submit to Admin
          </button>
        </div>
        <p className="saved-state">{status}</p>
      </section>
    </section>
  );
}
