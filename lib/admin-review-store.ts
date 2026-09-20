import { sampleFields } from "@/lib/mock-data";
import { hasDatabaseUrl, query, transaction } from "@/lib/db";
import { fieldKeyForLabel } from "@/lib/field-keys";
import { loadActiveLayoutForSourcePage, loadActiveLayoutFromDatabase } from "@/lib/layout-store";

function parseSourcePage(originalDriveFileId: string | null, pageNumber: string | null) {
  if (!originalDriveFileId?.includes("#page=")) {
    return undefined;
  }

  const [driveFileId, pagePart] = originalDriveFileId.split("#page=");
  return {
    driveFileId,
    pageNumber: Math.max(Number(pagePart || pageNumber || 1), 1)
  };
}

export async function loadSubmittedAdminReview() {
  if (!hasDatabaseUrl()) {
    return null;
  }

  const recordResult = await query<{
    marriage_record_id: string;
    record_number: number;
    assignment_id: string | null;
    reviewer_email: string | null;
    submitted_at: Date | null;
    page_label: string;
    page_number: string | null;
    original_file_name: string;
    original_drive_file_id: string;
  }>(
    `
      select
        marriage_records.id as marriage_record_id,
        marriage_records.record_number,
        reviewer_assignments.id as assignment_id,
        reviewer.email as reviewer_email,
        review_submissions.submitted_at,
        pages.page_label,
        pages.page_number,
        pages.original_file_name,
        pages.original_drive_file_id
      from marriage_records
      join pages on pages.id = marriage_records.page_id
      left join lateral (
        select review_submissions.id, review_submissions.assignment_id, review_submissions.submitted_by, review_submissions.submitted_at
        from review_submissions
        where review_submissions.marriage_record_id = marriage_records.id
        order by review_submissions.submitted_at desc
        limit 1
      ) review_submissions on true
      left join reviewer_assignments on reviewer_assignments.id = review_submissions.assignment_id
      left join app_users reviewer on reviewer.id = review_submissions.submitted_by
      where marriage_records.status = 'submitted_to_admin'
      order by coalesce(review_submissions.submitted_at, marriage_records.updated_at) desc
      limit 1
    `
  );

  if (!recordResult.rowCount) {
    return null;
  }

  const record = recordResult.rows[0];
  const sourcePage = parseSourcePage(record.original_drive_file_id, record.page_number);
  const layout = sourcePage ? await loadActiveLayoutForSourcePage(sourcePage) : await loadActiveLayoutFromDatabase();
  const headerBoundary = layout?.boundaries.find((boundary) => boundary.kind === "header");
  const recordBoundary = layout?.boundaries.find((boundary) => boundary.kind === "record" && boundary.recordNumber === record.record_number);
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
  const fieldResult = await query<{
    label: string;
    ai_reading: string | null;
    ai_uncertainty: string | null;
    reviewer_suggestion: string | null;
    reviewer_notes: string | null;
    submitted_suggestion: string | null;
    submitted_uncertain: boolean | null;
    submitted_notes: string | null;
  }>(
    `
      select
        field_definitions.label,
        record_field_values.ai_reading,
        record_field_values.ai_uncertainty,
        record_field_values.reviewer_suggestion,
        record_field_values.reviewer_notes,
        latest_fields.suggested_value as submitted_suggestion,
        latest_fields.uncertain as submitted_uncertain,
        latest_fields.notes as submitted_notes
      from record_field_values
      join field_definitions on field_definitions.id = record_field_values.field_definition_id
      left join lateral (
        select review_submission_fields.suggested_value, review_submission_fields.uncertain, review_submission_fields.notes
        from review_submission_fields
        join review_submissions on review_submissions.id = review_submission_fields.review_submission_id
        where review_submissions.marriage_record_id = record_field_values.marriage_record_id
          and review_submission_fields.field_definition_id = record_field_values.field_definition_id
        order by review_submissions.submitted_at desc
        limit 1
      ) latest_fields on true
      where record_field_values.marriage_record_id = $1
    `,
    [record.marriage_record_id]
  );

  const fieldMap = new Map(fieldResult.rows.map((field) => [field.label, field]));

  return {
    recordNumber: record.record_number,
    marriageRecordId: record.marriage_record_id,
    assignmentId: record.assignment_id,
    reviewerEmail: record.reviewer_email || "Admin direct approval",
    submittedAt: record.submitted_at,
    pageLabel: record.page_label,
    sourceFileName: record.original_file_name,
    sourceImageSrc,
    headerBoundary,
    recordBoundary,
    groups: sampleFields.map((group) => ({
      ...group,
      fields: group.fields.map((field) => {
        const submitted = fieldMap.get(field.label);

        return {
          ...field,
          aiReading: submitted?.ai_reading || "",
          aiUncertainty: submitted?.ai_uncertainty
            ? submitted.ai_uncertainty.charAt(0).toUpperCase() + submitted.ai_uncertainty.slice(1)
            : "Not provided",
          reviewerSuggestion: submitted?.submitted_suggestion || submitted?.reviewer_suggestion || "",
          reviewerNotes: submitted?.submitted_notes || submitted?.reviewer_notes || "",
          reviewerUncertain: submitted?.submitted_uncertain || false,
          finalApprovedValue: submitted?.submitted_suggestion || submitted?.ai_reading || ""
        };
      })
    }))
  };
}

export async function applyAdminReviewAction({
  adminEmail,
  marriageRecordId,
  action,
  finalValues
}: {
  adminEmail: string;
  marriageRecordId: string;
  action: "approved" | "rejected";
  finalValues: Record<string, string>;
}) {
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

    const templateResult = await client.query<{ id: string }>(
      "select id from record_templates where key = 'marriage_register' limit 1"
    );
    const templateId = templateResult.rows[0].id;

    if (action === "approved") {
      for (const [fieldLabel, finalValue] of Object.entries(finalValues)) {
        const fieldResult = await client.query<{ id: string }>(
          "select id from field_definitions where template_id = $1 and key = $2 limit 1",
          [templateId, fieldKeyForLabel(fieldLabel)]
        );

        if (!fieldResult.rowCount) continue;

        await client.query(
          `
            insert into record_field_values (
              marriage_record_id,
              field_definition_id,
              final_approved_value,
              final_approved_by,
              final_approved_at,
              updated_at
            )
            values ($1, $2, $3, $4, now(), now())
            on conflict (marriage_record_id, field_definition_id)
            do update set
              final_approved_value = excluded.final_approved_value,
              final_approved_by = excluded.final_approved_by,
              final_approved_at = now(),
              updated_at = now()
          `,
          [marriageRecordId, fieldResult.rows[0].id, finalValue || null, adminId]
        );
      }
    }

    await client.query(
      "update marriage_records set status = $1, updated_at = now() where id = $2",
      [action === "approved" ? "approved" : "changes_requested", marriageRecordId]
    );
    await client.query(
      "update reviewer_assignments set status = $1 where marriage_record_id = $2",
      [action === "approved" ? "submitted" : "changes_requested", marriageRecordId]
    );
    await client.query(
      "insert into approval_actions (marriage_record_id, action, acted_by, reason) values ($1, $2, $3, $4)",
      [marriageRecordId, action, adminId, action === "approved" ? "Admin approved final values." : "Admin requested reviewer changes."]
    );

    if (action === "approved") {
      const pageResult = await client.query<{
        page_id: string;
        original_drive_file_id: string;
        page_number: string | null;
        remaining_count: string;
      }>(
        `
          select
            pages.id as page_id,
            pages.original_drive_file_id,
            pages.page_number,
            count(*) filter (where marriage_records.status <> 'approved') as remaining_count
          from pages
          join marriage_records on marriage_records.page_id = pages.id
          where pages.id = (
            select page_id from marriage_records where id = $1
          )
          group by pages.id, pages.original_drive_file_id, pages.page_number
        `,
        [marriageRecordId]
      );
      const page = pageResult.rows[0];

      if (page && Number(page.remaining_count) === 0) {
        await client.query("update pages set status = 'approved', updated_at = now() where id = $1", [page.page_id]);

        if (page.original_drive_file_id.includes("#page=")) {
          const [driveFileId, pagePart] = page.original_drive_file_id.split("#page=");
          await client.query(
            `
              update source_page_jobs
              set status = 'approved', updated_at = now()
              where drive_file_id = $1 and page_number = $2
            `,
            [driveFileId, Math.max(Number(pagePart || page.page_number || 1), 1)]
          );
        }
      }
    }

    return {
      marriageRecordId,
      action,
      finalValueCount: Object.keys(finalValues).length
    };
  });
}
