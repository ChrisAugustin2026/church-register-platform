import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { buildApprovedRecordsCsv } from "@/lib/export-store";

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, "admin");

  if (!auth.allowed) {
    return NextResponse.json({ message: auth.message }, { status: 403 });
  }

  const exportResult = await buildApprovedRecordsCsv();

  return new NextResponse(exportResult.csv, {
    headers: {
      "Content-Disposition": `attachment; filename="${exportResult.fileName}"`,
      "Content-Type": "text/csv; charset=utf-8",
      "X-Approved-Record-Count": String(exportResult.recordCount)
    }
  });
}
