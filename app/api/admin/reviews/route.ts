import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { applyAdminReviewAction, loadSubmittedAdminReview } from "@/lib/admin-review-store";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, "admin");

  if (!auth.allowed) {
    return NextResponse.json({ message: auth.message }, { status: 403 });
  }

  const review = await loadSubmittedAdminReview();

  return NextResponse.json({
    review,
    persistence: "database",
    message: review
      ? `Loaded record ${review.recordNumber} for Admin approval.`
      : "No pending records. Approved records are ready for export."
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, "admin");

  if (!auth.allowed) {
    return NextResponse.json({ message: auth.message }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const action = body?.action === "rejected" ? "rejected" : "approved";
  const marriageRecordId = String(body?.marriageRecordId || "");

  if (!marriageRecordId) {
    return NextResponse.json({ message: "marriageRecordId is required." }, { status: 400 });
  }

  const result = await applyAdminReviewAction({
    adminEmail: auth.user.email,
    marriageRecordId,
    action,
    finalValues: body?.finalValues || {}
  });

  return NextResponse.json({
    result,
    persistence: result ? "database" : "mock",
    message: result
      ? action === "approved"
        ? `Record approved with ${result.finalValueCount} final value(s).`
        : "Record returned for changes."
      : "Admin review action saved in mock mode."
  });
}
