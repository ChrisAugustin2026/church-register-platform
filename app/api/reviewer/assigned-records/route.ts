import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { loadAssignedRecordsForReviewer } from "@/lib/assignment-store";
import { pageSummary, previewRecords, sampleFields } from "@/lib/mock-data";
import { sampleAssignment } from "@/lib/workflow";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, "reviewer");

  if (!auth.allowed) {
    return NextResponse.json({ message: auth.message }, { status: 403 });
  }

  const assigned = await loadAssignedRecordsForReviewer(auth.user.email);

  if (assigned) {
    return NextResponse.json({
      ...assigned,
      persistence: "database"
    });
  }

  return NextResponse.json({
    reviewer: auth.user.email,
    assignment: sampleAssignment,
    records: previewRecords.map((preview) => ({
      pageLabel: pageSummary.pageLabel,
      recordNumber: preview.recordNumber,
      headerSrc: preview.headerSrc,
      recordSrc: preview.recordSrc,
      fields: sampleFields
    })),
    persistence: "mock"
  });
}
