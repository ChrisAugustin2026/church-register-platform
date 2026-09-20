import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { saveReviewerDraft, submitReviewerRecord, type ReviewerFieldInput } from "@/lib/review-store";

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, "reviewer");

  if (!auth.allowed) {
    return NextResponse.json({ message: auth.message }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const action = body?.action === "submit" ? "submit" : "draft";
  const recordNumber = Number(body?.recordNumber || 1);
  const fields: ReviewerFieldInput[] = Array.isArray(body?.fields) ? body.fields : [];

  const saved = action === "submit"
    ? await submitReviewerRecord({ reviewerEmail: auth.user.email, recordNumber, fields })
    : await saveReviewerDraft({ reviewerEmail: auth.user.email, recordNumber, fields });

  return NextResponse.json({
    result: saved ?? {
      recordNumber,
      fieldCount: fields.length,
      status: action === "submit" ? "submitted" : "draft"
    },
    persistence: saved ? "database" : "mock",
    message: saved
      ? action === "submit"
        ? `Record ${recordNumber} submitted to Admin with ${fields.length} field response(s).`
        : `Draft saved for record ${recordNumber} with ${fields.length} field response(s).`
      : `Review ${action} saved in mock mode.`
  });
}
