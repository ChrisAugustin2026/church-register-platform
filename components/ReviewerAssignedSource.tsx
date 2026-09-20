"use client";

import { useEffect, useMemo, useState } from "react";
import { ReviewerPreview, type DynamicPreviewRecord, type PreviewBoundary } from "@/components/ReviewerPreview";

type SavedBoundary = {
  recordNumber?: number;
  topPercent: number;
  heightPercent: number;
  leftPercent: number;
  widthPercent: number;
};

type AssignedRecord = {
  recordNumber: number;
  headerBoundary?: SavedBoundary;
  recordBoundary?: SavedBoundary;
  sourceImageSrc?: string;
};

function toPreviewBoundary(boundary: SavedBoundary): PreviewBoundary {
  return {
    top: boundary.topPercent,
    height: boundary.heightPercent,
    left: boundary.leftPercent,
    width: boundary.widthPercent
  };
}

export function ReviewerAssignedSource() {
  const [headerBoundary, setHeaderBoundary] = useState<PreviewBoundary | null>(null);
  const [records, setRecords] = useState<DynamicPreviewRecord[]>([]);
  const [sourceImageSrc, setSourceImageSrc] = useState<string | undefined>();
  const [status, setStatus] = useState("Loading assigned records...");

  useEffect(() => {
    let isMounted = true;

    async function loadAssignment() {
      const response = await fetch("/api/reviewer/assigned-records", {
        headers: { "x-demo-role": "reviewer" }
      });
      const result = await response.json();

      if (!isMounted) return;

      const assignedRecords = (result.records || []) as AssignedRecord[];
      const firstRecord = assignedRecords[0];

      if (firstRecord?.headerBoundary && firstRecord.recordBoundary) {
        setHeaderBoundary(toPreviewBoundary(firstRecord.headerBoundary));
        setSourceImageSrc(firstRecord.sourceImageSrc);
        setRecords([
          {
            ...toPreviewBoundary(firstRecord.recordBoundary),
            recordNumber: firstRecord.recordNumber
          }
        ]);
        setStatus(`Loaded ${assignedRecords.length} assigned record(s) using ${result.persistence} persistence.`);
      } else if (assignedRecords.length === 0) {
        setStatus("No records assigned to this reviewer yet.");
      } else {
        setStatus("Assigned records found, but saved crop boundaries are missing.");
      }
    }

    loadAssignment().catch(() => {
      if (isMounted) {
        setStatus("Could not load assigned records. Showing sample reviewer crop.");
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  const selectedRecords = useMemo(() => records.slice(0, 1), [records]);

  return (
    <>
      <ReviewerPreview
        compact
        headerBoundary={headerBoundary || undefined}
        records={selectedRecords.length ? selectedRecords : undefined}
        sourceImageSrc={sourceImageSrc}
      />
      <p className="saved-state">{status}</p>
    </>
  );
}
