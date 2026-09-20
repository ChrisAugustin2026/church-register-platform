import { NextResponse } from "next/server";
import { hasDatabaseUrl, query } from "@/lib/db";

export async function GET() {
  if (!hasDatabaseUrl()) {
    return NextResponse.json({
      persistence: "mock",
      stats: null,
      message: "Database is not configured."
    });
  }

  const [fileResult, pageResult, recordResult, pendingResult, exportResult] = await Promise.all([
    query<{ count: string }>("select count(*) as count from drive_intake_files where import_status = 'imported'"),
    query<{ status: string; count: string }>("select status, count(*) as count from source_page_jobs group by status"),
    query<{ count: string }>("select count(*) as count from marriage_records where status = 'approved'"),
    query<{ count: string }>("select count(*) as count from marriage_records where status = 'submitted_to_admin'"),
    query<{ count: string }>(
      `
        select count(distinct marriage_records.id) as count
        from marriage_records
        join record_field_values on record_field_values.marriage_record_id = marriage_records.id
        where marriage_records.status = 'approved'
          and record_field_values.final_approved_value is not null
      `
    )
  ]);
  const pageCounts = Object.fromEntries(pageResult.rows.map((row) => [row.status, Number(row.count)]));

  return NextResponse.json({
    persistence: "database",
    stats: {
      importedFiles: Number(fileResult.rows[0]?.count || 0),
      pagesTotal: Object.values(pageCounts).reduce((sum, count) => sum + count, 0),
      layoutRequiredPages: pageCounts.layout_required || 0,
      layoutReadyPages: pageCounts.layout_ready || 0,
      aiProcessedPages: pageCounts.ai_processed || 0,
      approvedPages: pageCounts.approved || 0,
      pendingAdminRecords: Number(pendingResult.rows[0]?.count || 0),
      approvedRecords: Number(recordResult.rows[0]?.count || 0),
      exportReadyRecords: Number(exportResult.rows[0]?.count || 0)
    },
    message: "Live workflow stats loaded."
  });
}
