import { pageSummary, sampleFields } from "@/lib/mock-data";
import { hasDatabaseUrl, query, transaction } from "@/lib/db";
import { fieldKeyForLabel } from "@/lib/field-keys";
import { loadActiveLayoutForSourcePage, loadActiveLayoutFromDatabase } from "@/lib/layout-store";

type SourcePageInput = {
  driveFileId?: string;
  fileName?: string;
  mimeType?: string;
  pageNumber?: number;
  rotationDegrees?: number;
};

type AiRecordInput = {
  recordNumber?: number;
  record_number?: number;
  fields?: Record<string, {
    value?: string;
    uncertainty?: string;
  }> | Array<{ key?: string; field?: string; name?: string; value?: string; uncertainty?: string }>;
  [key: string]: unknown;
};

type AssignmentInput = {
  adminEmail: string;
  reviewerEmail: string;
  recordNumbers: number[];
  sourcePage?: SourcePageInput;
  aiRecords?: AiRecordInput[];
  target?: "reviewer" | "admin_review";
};

function normalizeUncertainty(value?: string) {
  const normalized = String(value || "").toLowerCase();
  if (normalized === "low" || normalized === "medium" || normalized === "high") {
    return normalized;
  }
  return "not_provided";
}

function displayUncertainty(value?: string) {
  const normalized = normalizeUncertainty(value);
  if (normalized === "not_provided") return "Not provided";
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function sourcePageDriveId(sourcePage: SourcePageInput) {
  return `${sourcePage.driveFileId}#page=${Math.max(Number(sourcePage.pageNumber || 1), 1)}`;
}

function parseSourcePage(originalDriveFileId: string | null, pageNumber: string | null): SourcePageInput | undefined {
  if (!originalDriveFileId?.includes("#page=")) {
    return undefined;
  }

  const [driveFileId, pagePart] = originalDriveFileId.split("#page=");
  return {
    driveFileId,
    pageNumber: Math.max(Number(pagePart || pageNumber || 1), 1)
  };
}

function aiRecordNumber(record: AiRecordInput) {
  return Number(record.recordNumber ?? record.record_number ?? 0);
}

function normalizedAiFields(record?: AiRecordInput) {
  const fields = record?.fields;
  const normalized = new Map<string, { value: string; uncertainty?: string }>();

  if (Array.isArray(fields)) {
    for (const field of fields) {
      const key = field.key || field.field || field.name;
      if (!key) continue;
      normalized.set(key, {
        value: field.value || "",
        uncertainty: field.uncertainty
      });
    }
    return normalized;
  }

  if (fields && typeof fields === "object") {
    for (const [key, value] of Object.entries(fields)) {
      if (value && typeof value === "object" && "value" in value) {
        normalized.set(key, {
          value: String((value as { value?: unknown }).value || ""),
          uncertainty: String((value as { uncertainty?: unknown }).uncertainty || "")
        });
      } else {
        normalized.set(key, {
          value: String(value || ""),
          uncertainty: "high"
        });
      }
    }
  }

  return normalized;
}

async function ensureUser(email: string, displayName: string, role: "admin" | "reviewer") {
  const result = await query<{ id: string }>(
    `
      insert into app_users (email, display_name)
      values ($1, $2)
      on conflict (email) do update set updated_at = now()
      returning id
    `,
    [email, displayName]
  );

  await query(
    `
      insert into user_roles (user_id, role)
      values ($1, $2)
      on conflict (user_id, role) do nothing
    `,
    [result.rows[0].id, role]
  );

  return result.rows[0].id;
}

export async function assignRecordsToReviewer({ adminEmail, reviewerEmail, recordNumbers, sourcePage, aiRecords = [], target = "reviewer" }: AssignmentInput) {
  if (!hasDatabaseUrl()) {
    return null;
  }

  return transaction(async (client) => {
    const adminResult = await client.query<{ id: string }>(
      `
        insert into app_users (email, display_name)
        values ($1, 'Demo Admin')
        on conflict (email) do update set updated_at = now()
        returning id
      `,
      [adminEmail]
    );
    const adminId = adminResult.rows[0].id;

    const reviewerResult = await client.query<{ id: string }>(
      `
        insert into app_users (email, display_name)
        values ($1, 'Mary Reviewer')
        on conflict (email) do update set updated_at = now()
        returning id
      `,
      [reviewerEmail]
    );
    const reviewerId = reviewerResult.rows[0].id;

    await client.query(
      `
        insert into user_roles (user_id, role)
        values ($1, 'admin'), ($2, 'reviewer')
        on conflict (user_id, role) do nothing
      `,
      [adminId, reviewerId]
    );

    const pageLookupId = sourcePage?.driveFileId ? sourcePageDriveId(sourcePage) : "demo-drive-file-page-1905-012";
    const pageResult = await client.query<{ id: string; template_id: string }>(
      "select id, template_id from pages where original_drive_file_id = $1 limit 1",
      [pageLookupId]
    );

    if (!pageResult.rowCount) {
      throw new Error("Save the selected page layout before assigning reviewer records.");
    }

    const pageId = pageResult.rows[0].id;
    const templateId = pageResult.rows[0].template_id;
    const fieldResult = await client.query<{ id: string; key: string }>(
      "select id, key from field_definitions where template_id = $1",
      [templateId]
    );
    const fieldIdByKey = new Map(fieldResult.rows.map((field) => [field.key, field.id]));
    const assignedRecords: number[] = [];

    for (const recordNumber of recordNumbers) {
      const recordResult = await client.query<{ id: string }>(
        `
          insert into marriage_records (page_id, record_number, status)
          values ($1, $2, 'ready_for_assignment')
          on conflict (page_id, record_number) do update set updated_at = now()
          returning id
        `,
        [pageId, recordNumber]
      );
      const marriageRecordId = recordResult.rows[0].id;
      const aiRecord = aiRecords.find((record) => aiRecordNumber(record) === Number(recordNumber));
      const fields = normalizedAiFields(aiRecord);

      for (const [fieldKey, fieldValue] of fields.entries()) {
        const fieldDefinitionId = fieldIdByKey.get(fieldKey);
        if (!fieldDefinitionId) continue;

        await client.query(
          `
            insert into record_field_values (
              marriage_record_id,
              field_definition_id,
              ai_reading,
              ai_uncertainty,
              admin_working_value
            )
            values ($1, $2, $3, $4, $3)
            on conflict (marriage_record_id, field_definition_id) do update set
              ai_reading = excluded.ai_reading,
              ai_uncertainty = excluded.ai_uncertainty,
              admin_working_value = coalesce(record_field_values.admin_working_value, excluded.ai_reading),
              updated_at = now()
          `,
          [
            marriageRecordId,
            fieldDefinitionId,
            fieldValue?.value || "",
            normalizeUncertainty(fieldValue?.uncertainty)
          ]
        );
      }

      if (target === "admin_review") {
        await client.query("update marriage_records set status = 'submitted_to_admin', updated_at = now() where id = $1", [marriageRecordId]);
      } else {
        await client.query(
          `
            insert into reviewer_assignments (page_id, marriage_record_id, reviewer_id, assigned_by, status)
            values ($1, $2, $3, $4, 'assigned')
          `,
          [pageId, marriageRecordId, reviewerId, adminId]
        );
        await client.query("update marriage_records set status = 'assigned', updated_at = now() where id = $1", [marriageRecordId]);
      }
      assignedRecords.push(recordNumber);
    }

    await client.query("update pages set status = $1, updated_at = now() where id = $2", [
      target === "admin_review" ? "submitted" : "assigned",
      pageId
    ]);

    if (sourcePage?.driveFileId) {
      await client.query(
        `
          update source_page_jobs
          set status = $3, rotation_degrees = $4, updated_at = now()
          where drive_file_id = $1 and page_number = $2 and status <> 'approved'
        `,
        [
          sourcePage.driveFileId,
          Math.max(Number(sourcePage.pageNumber || 1), 1),
          target === "admin_review" ? "ai_processed" : "assigned",
          sourcePage.rotationDegrees || 0
        ]
      );
    }

    return {
      pageId,
      reviewerEmail,
      recordNumbers: assignedRecords,
      status: target === "admin_review" ? "submitted_to_admin" : "assigned"
    };
  });
}

export async function loadAssignedRecordsForReviewer(reviewerEmail: string) {
  if (!hasDatabaseUrl()) {
    return null;
  }

  await ensureUser(reviewerEmail, "Mary Reviewer", "reviewer");

  const assignmentResult = await query<{
    assignment_id: string;
    page_id: string;
    marriage_record_id: string;
    record_number: number;
    status: string;
    page_label: string;
    page_number: string | null;
    original_file_name: string;
    original_drive_file_id: string;
    original_mime_type: string;
    assigned_at: string;
  }>(
    `
      select
        reviewer_assignments.id as assignment_id,
        reviewer_assignments.page_id,
        marriage_records.id as marriage_record_id,
        marriage_records.record_number,
        reviewer_assignments.status,
        pages.page_label,
        pages.page_number,
        pages.original_file_name,
        pages.original_drive_file_id,
        pages.original_mime_type,
        reviewer_assignments.assigned_at
      from reviewer_assignments
      join marriage_records on marriage_records.id = reviewer_assignments.marriage_record_id
      join pages on pages.id = reviewer_assignments.page_id
      join app_users reviewer on reviewer.id = reviewer_assignments.reviewer_id
      where reviewer.email = $1
        and reviewer_assignments.status in ('assigned', 'draft', 'changes_requested')
      order by reviewer_assignments.assigned_at desc, marriage_records.record_number
    `,
    [reviewerEmail]
  );

  if (!assignmentResult.rowCount) {
    return {
      reviewer: reviewerEmail,
      assignment: null,
      records: [],
      fields: sampleFields
    };
  }

  const latestPageId = assignmentResult.rows[0].page_id;
  const latestRows = assignmentResult.rows
    .filter((row) => row.page_id === latestPageId)
    .sort((a, b) => a.record_number - b.record_number);
  const first = latestRows[0];
  const sourcePage = parseSourcePage(first.original_drive_file_id, first.page_number);
  const layout = sourcePage ? await loadActiveLayoutForSourcePage(sourcePage) : await loadActiveLayoutFromDatabase();
  const headerBoundary = layout?.boundaries.find((boundary) => boundary.kind === "header");
  const recordBoundaries = layout?.boundaries.filter((boundary) => boundary.kind === "record") || [];
  const sourceRotation = sourcePage?.driveFileId
    ? await query<{ rotation_degrees: number | null }>(
      "select rotation_degrees from source_page_jobs where drive_file_id = $1 and page_number = $2 limit 1",
      [sourcePage.driveFileId, sourcePage.pageNumber || 1]
    )
    : null;
  const rotation = Number(sourceRotation?.rows[0]?.rotation_degrees || 0);
  const sourceImageSrc = sourcePage?.driveFileId
    ? `/api/workflow/drive-file-preview/${sourcePage.driveFileId}?page=${sourcePage.pageNumber || 1}&rotate=${rotation}`
    : undefined;
  const fieldValueResult = await query<{
    marriage_record_id: string;
    key: string;
    ai_reading: string | null;
    ai_uncertainty: string | null;
  }>(
    `
      select
        record_field_values.marriage_record_id,
        field_definitions.key,
        record_field_values.ai_reading,
        record_field_values.ai_uncertainty
      from record_field_values
      join field_definitions on field_definitions.id = record_field_values.field_definition_id
      where record_field_values.marriage_record_id = any($1::uuid[])
    `,
    [latestRows.map((row) => row.marriage_record_id)]
  );
  const valuesByRecord = new Map<string, Map<string, { aiReading: string; aiUncertainty: string }>>();

  for (const row of fieldValueResult.rows) {
    const values = valuesByRecord.get(row.marriage_record_id) || new Map<string, { aiReading: string; aiUncertainty: string }>();
    values.set(row.key, {
      aiReading: row.ai_reading || "",
      aiUncertainty: displayUncertainty(row.ai_uncertainty || undefined)
    });
    valuesByRecord.set(row.marriage_record_id, values);
  }

  function fieldsForRecord(marriageRecordId: string) {
    const values = valuesByRecord.get(marriageRecordId) || new Map<string, { aiReading: string; aiUncertainty: string }>();
    return sampleFields.map((group) => ({
      group: group.group,
      fields: group.fields.map((field) => {
        const value = values.get(fieldKeyForLabel(field.label));
        return {
          ...field,
          aiReading: value?.aiReading ?? "",
          aiUncertainty: (value?.aiUncertainty ?? "Not provided") as typeof field.aiUncertainty
        };
      })
    }));
  }

  return {
    reviewer: reviewerEmail,
    assignment: {
      id: first.assignment_id,
      pageId: first.page_id,
      reviewerEmail,
      recordNumbers: latestRows.map((row) => row.record_number),
      status: "assigned"
    },
    records: latestRows.map((row) => ({
      pageLabel: row.page_label || pageSummary.pageLabel,
      sourceFileName: row.original_file_name,
      sourceImageSrc,
      recordNumber: row.record_number,
      headerBoundary,
      recordBoundary: recordBoundaries.find((boundary) => boundary.recordNumber === row.record_number),
      fields: fieldsForRecord(row.marriage_record_id)
    }))
  };
}
