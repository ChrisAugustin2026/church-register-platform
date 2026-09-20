"use client";

import { useEffect, useState } from "react";
import { FieldReview, type AdminFinalValues } from "@/components/FieldReview";
import { ReviewerPreview } from "@/components/ReviewerPreview";
import type { FieldGroup } from "@/lib/mock-data";

type SavedBoundary = {
  recordNumber?: number;
  topPercent: number;
  heightPercent: number;
  leftPercent: number;
  widthPercent: number;
};

type AdminReview = {
  recordNumber: number;
  marriageRecordId: string;
  reviewerEmail: string;
  pageLabel?: string;
  sourceFileName?: string;
  sourceImageSrc?: string;
  headerBoundary?: SavedBoundary;
  recordBoundary?: SavedBoundary;
  groups: FieldGroup[];
};

type AdminReviewWorkspaceProps = {
  recordCount: number;
  onApprovalQueueChanged?: () => void;
};

export function AdminReviewWorkspace({ recordCount, onApprovalQueueChanged }: AdminReviewWorkspaceProps) {
  const [review, setReview] = useState<AdminReview | null>(null);
  const [finalValues, setFinalValues] = useState<AdminFinalValues>({});
  const [status, setStatus] = useState("Loading records waiting for Admin approval...");
  const [isSaving, setIsSaving] = useState(false);

  const groups = review?.groups || [];

  async function loadReview() {
    const response = await fetch("/api/admin/reviews");
    const result = await response.json();

    if (result.review) {
      setReview(result.review);
      const nextValues: AdminFinalValues = {};

      for (const group of result.review.groups as FieldGroup[]) {
        for (const field of group.fields) {
          nextValues[field.label] = (field as { finalApprovedValue?: string }).finalApprovedValue || field.aiReading || "";
        }
      }

      setFinalValues(nextValues);
      setStatus(`${result.message} Persistence: ${result.persistence}.`);
    } else {
      setReview(null);
      setFinalValues({});
      setStatus(result.message);
    }
  }

  useEffect(() => {
    let isMounted = true;

    async function loadInitialReview() {
      const response = await fetch("/api/admin/reviews");
      const result = await response.json();

      if (!isMounted) return;

      if (result.review) {
        setReview(result.review);
        const nextValues: AdminFinalValues = {};

        for (const group of result.review.groups as FieldGroup[]) {
          for (const field of group.fields) {
            nextValues[field.label] = (field as { finalApprovedValue?: string }).finalApprovedValue || field.aiReading || "";
          }
        }

        setFinalValues(nextValues);
        setStatus(`${result.message} Persistence: ${result.persistence}.`);
      } else {
        setStatus(result.message);
      }
    }

    loadInitialReview().catch(() => {
      if (isMounted) {
        setStatus("Could not load records waiting for Admin approval.");
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  function updateFinalValue(fieldLabel: string, value: string) {
    setFinalValues((current) => ({ ...current, [fieldLabel]: value }));
  }

  async function applyAction(action: "approved" | "rejected") {
    if (!review) {
      setStatus("No pending record is loaded for Admin action.");
      return;
    }

    setIsSaving(true);

    try {
      const response = await fetch("/api/admin/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          marriageRecordId: review.marriageRecordId,
          finalValues
        })
      });
      const result = await response.json();
      setStatus(`${result.message} Persistence: ${result.persistence}.`);
      if (action === "approved") {
        await loadReview();
        onApprovalQueueChanged?.();
      }
    } catch {
      setStatus("Could not save Admin review action.");
    } finally {
      setIsSaving(false);
    }
  }

  const actionButtons = (
    <div className="actions">
      <button className="primary" disabled={isSaving || !review} type="button" onClick={() => applyAction("approved")}>
        {isSaving ? "Approving..." : "Approve Record"}
      </button>
    </div>
  );

  return (
    <section className="admin-approval-flow">
      {!review && (
        <section className="quiet-section">
          <div className="record-header">
            <div>
              <p className="eyebrow">Admin Approval</p>
              <h2>No pending records</h2>
              <p className="helper">All records sent to Admin Approval have been completed. Approved records are ready for export.</p>
            </div>
            <span className="status">Complete</span>
          </div>
          <div className="actions">
            <a className="primary link-button" href="/api/admin/exports/approved-records">
              Download CSV
            </a>
          </div>
          <p className="saved-state">{status}</p>
        </section>
      )}
      {review && (
      <>
      <section className="preview-stack">
        <div className="record-header">
          <div>
            <p className="eyebrow">Source Evidence</p>
            <h2>{review?.sourceFileName || review?.pageLabel || "Current record evidence"}</h2>
            <p className="helper">Full page reference and the current record crop update as each record is approved.</p>
          </div>
          <span className="status">Record {review?.recordNumber || 1}</span>
        </div>
        {review?.sourceImageSrc && (
          <div className="ai-full-page-reference">
            <img src={review.sourceImageSrc} alt={review.sourceFileName || "Source page"} />
          </div>
        )}
        <ReviewerPreview
          compact
          headerBoundary={review?.headerBoundary ? {
            top: review.headerBoundary.topPercent,
            height: review.headerBoundary.heightPercent,
            left: review.headerBoundary.leftPercent,
            width: review.headerBoundary.widthPercent
          } : undefined}
          records={review?.recordBoundary ? [{
            recordNumber: review.recordNumber,
            top: review.recordBoundary.topPercent,
            height: review.recordBoundary.heightPercent,
            left: review.recordBoundary.leftPercent,
            width: review.recordBoundary.widthPercent
          }] : undefined}
          sourceImageSrc={review?.sourceImageSrc}
        />
      </section>

      <section className="field-editor">
      <div className="record-header">
        <div>
          <p className="eyebrow">Admin Workspace</p>
          <h2>Record {review?.recordNumber || 1} of {recordCount}</h2>
          <p className="helper">
            {review
              ? "Edit Approved Export Values before approval. These are the values used in CSV export."
              : "Admin reviews AI readings and edits Approved Export Values before approval."}
          </p>
        </div>
        <span className="status">{review ? "Submitted" : "Admin Review"}</span>
      </div>
      {actionButtons}
      <FieldReview groups={groups} mode="admin" finalValues={finalValues} onFinalValueChange={updateFinalValue} />
      {actionButtons}
      <p className="saved-state">{status}</p>
      </section>
      </>
      )}
    </section>
  );
}
