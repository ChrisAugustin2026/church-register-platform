import { sampleFields } from "@/lib/mock-data";
import { hasDatabaseUrl, query } from "@/lib/db";

const exportColumns = sampleFields.flatMap((group) => group.fields.map((field) => field.label));

function escapeCsv(value: unknown) {
  const text = String(value ?? "");
  const safeText = /^[=+\-@]/.test(text) ? `'${text}` : text;

  return `"${safeText.replace(/"/g, '""')}"`;
}

export async function buildApprovedRecordsCsv() {
  if (!hasDatabaseUrl()) {
    const headers = ["Source File", "PDF Page", "Record Number", ...exportColumns];
    return {
      fileName: "approved-marriage-records.csv",
      recordCount: 0,
      csv: `${headers.map(escapeCsv).join(",")}\n`
    };
  }

  const result = await query<{
    marriage_record_id: string;
    source_file: string;
    pdf_page: string | null;
    record_number: number;
    field_label: string;
    final_approved_value: string | null;
  }>(
    `
      select
        marriage_records.id as marriage_record_id,
        pages.original_file_name as source_file,
        pages.page_number as pdf_page,
        marriage_records.record_number,
        field_definitions.label as field_label,
        record_field_values.final_approved_value
      from marriage_records
      join pages on pages.id = marriage_records.page_id
      join record_field_values on record_field_values.marriage_record_id = marriage_records.id
      join field_definitions on field_definitions.id = record_field_values.field_definition_id
      where marriage_records.status = 'approved'
        and record_field_values.final_approved_value is not null
      order by pages.original_file_name, pages.page_number, marriage_records.record_number, field_definitions.display_order
    `
  );

  const records = new Map<string, {
    sourceFile: string;
    pdfPage: string;
    recordNumber: number;
    fields: Record<string, string>;
  }>();

  for (const row of result.rows) {
    const record = records.get(row.marriage_record_id) || {
      sourceFile: row.source_file,
      pdfPage: row.pdf_page || "",
      recordNumber: row.record_number,
      fields: {}
    };
    record.fields[row.field_label] = row.final_approved_value || "";
    records.set(row.marriage_record_id, record);
  }

  const headers = ["Source File", "PDF Page", "Record Number", ...exportColumns];
  const rows = Array.from(records.values()).map((record) =>
    [
      record.sourceFile,
      record.pdfPage,
      record.recordNumber,
      ...exportColumns.map((column) => record.fields[column] || "")
    ].map(escapeCsv).join(",")
  );

  return {
    fileName: "approved-marriage-records.csv",
    recordCount: records.size,
    csv: `${headers.map(escapeCsv).join(",")}\n${rows.join("\n")}${rows.length ? "\n" : ""}`
  };
}
