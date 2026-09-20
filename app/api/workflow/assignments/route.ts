import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { assignRecordsToReviewer } from "@/lib/assignment-store";

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, "admin");

  if (!auth.allowed) {
    return NextResponse.json({ message: auth.message }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const recordNumbers = Array.isArray(body?.recordNumbers) ? body.recordNumbers : [1, 2, 3, 4, 5];
  const reviewerEmail = body?.reviewerEmail ?? "mary.reviewer@example.com";
  const saved = await assignRecordsToReviewer({
    adminEmail: auth.user.email,
    reviewerEmail,
    recordNumbers,
    sourcePage: body?.sourcePage,
    aiRecords: Array.isArray(body?.aiRecords) ? body.aiRecords : [],
    target: body?.target === "admin_review" ? "admin_review" : "reviewer"
  });

  return NextResponse.json({
    assignment: saved ?? {
      id: `assignment-${Date.now()}`,
      pageId: body?.pageId ?? "page-1905-012",
      reviewerEmail,
      assignedBy: auth.user.email,
      recordNumbers,
      status: "assigned"
    },
    persistence: saved ? "database" : "mock",
    message: saved
      ? saved.status === "submitted_to_admin"
        ? `${saved.recordNumbers.length} record(s) sent directly to Admin Review in Cloud SQL.`
        : `${reviewerEmail} assigned ${saved.recordNumbers.length} record(s) in Cloud SQL.`
      : "Reviewer assignment created in mock mode."
  });
}
