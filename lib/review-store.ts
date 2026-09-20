import { sampleFields } from "@/lib/mock-data";
import { hasDatabaseUrl, query, transaction } from "@/lib/db";
import { fieldKeyForLabel } from "@/lib/field-keys";
import type { PoolClient } from "pg";

export type ReviewerFieldInput = {
  fieldLabel: string;
  suggestion: string;
  notes: string;
  uncertain: boolean;
};

async function findReviewerAssignment(reviewerEmail: string, recordNumber: number) {
  const result = await query<{
    assignment_id: string;
    marriage_record_id: string;
    reviewer_id: string;
  }>(
    `
      select
        reviewer_assignments.id as assignment_id,
        marriage_records.id as marriage_record_id,
        reviewer_assignments.reviewer_id
      from reviewer_assignments
      join marriage_records on marriage_records.id = reviewer_assignments.marriage_record_id
      join app_users reviewer on reviewer.id = reviewer_assignments.reviewer_id
      where reviewer.email = $1
        and marriage_records.record_number = $2
        and reviewer_assignments.status in ('assigned', 'draft', 'changes_requested')
      order by reviewer_assignments.assigned_at desc
      limit 1
    `,
    [reviewerEmail, recordNumber]
  );

  return result.rows[0] ?? null;
}

export async function saveReviewerDraft({
  reviewerEmail,
  recordNumber,
  fields
}: {
  reviewerEmail: string;
  recordNumber: number;
  fields: ReviewerFieldInput[];
}) {
  if (!hasDatabaseUrl()) {
    return null;
  }

  return transaction(async (client) => {
    const assignment = await findReviewerAssignment(reviewerEmail, recordNumber);

    if (!assignment) {
      throw new Error("No active assignment found for this reviewer record.");
    }

    await writeDraftFields(client, assignment.marriage_record_id, fields);

    await client.query("update reviewer_assignments set status = 'draft' where id = $1", [assignment.assignment_id]);
    await client.query("update marriage_records set status = 'reviewer_draft', updated_at = now() where id = $1", [
      assignment.marriage_record_id
    ]);

    return {
      assignmentId: assignment.assignment_id,
      recordNumber,
      fieldCount: fields.length,
      status: "draft"
    };
  });
}

async function writeDraftFields(client: PoolClient, marriageRecordId: string, fields: ReviewerFieldInput[]) {
  const templateResult = await client.query<{ id: string }>(
    "select id from record_templates where key = 'marriage_register' limit 1"
  );
  const templateId = templateResult.rows[0].id;

  for (const field of fields) {
    const fieldDefinition = await client.query<{ id: string }>(
      "select id from field_definitions where template_id = $1 and key = $2 limit 1",
      [templateId, fieldKeyForLabel(field.fieldLabel)]
    );

    if (!fieldDefinition.rowCount) continue;

    await client.query(
      `
        insert into record_field_values (
          marriage_record_id,
          field_definition_id,
          reviewer_suggestion,
          reviewer_notes,
          updated_at
        )
        values ($1, $2, $3, $4, now())
        on conflict (marriage_record_id, field_definition_id)
        do update set
          reviewer_suggestion = excluded.reviewer_suggestion,
          reviewer_notes = excluded.reviewer_notes,
          updated_at = now()
      `,
      [marriageRecordId, fieldDefinition.rows[0].id, field.suggestion || null, field.notes || null]
    );
  }
}

export async function submitReviewerRecord({
  reviewerEmail,
  recordNumber,
  fields
}: {
  reviewerEmail: string;
  recordNumber: number;
  fields: ReviewerFieldInput[];
}) {
  if (!hasDatabaseUrl()) {
    return null;
  }

  return transaction(async (client) => {
    const assignment = await findReviewerAssignment(reviewerEmail, recordNumber);

    if (!assignment) {
      throw new Error("No active assignment found for this reviewer record.");
    }

    await writeDraftFields(client, assignment.marriage_record_id, fields);

    const revisionResult = await client.query<{ next_revision: number }>(
      "select coalesce(max(revision_number), 0) + 1 as next_revision from review_submissions where assignment_id = $1",
      [assignment.assignment_id]
    );
    const revisionNumber = revisionResult.rows[0].next_revision;
    const submissionResult = await client.query<{ id: string }>(
      `
        insert into review_submissions (
          assignment_id,
          marriage_record_id,
          submitted_by,
          reviewer_summary,
          revision_number
        )
        values ($1, $2, $3, 'Reviewer submitted field corrections and notes.', $4)
        returning id
      `,
      [assignment.assignment_id, assignment.marriage_record_id, assignment.reviewer_id, revisionNumber]
    );
    const submissionId = submissionResult.rows[0].id;
    const templateResult = await client.query<{ id: string }>(
      "select id from record_templates where key = 'marriage_register' limit 1"
    );
    const templateId = templateResult.rows[0].id;

    for (const field of fields) {
      const fieldDefinition = await client.query<{ id: string }>(
        "select id from field_definitions where template_id = $1 and key = $2 limit 1",
        [templateId, fieldKeyForLabel(field.fieldLabel)]
      );

      if (!fieldDefinition.rowCount) continue;

      await client.query(
        `
          insert into review_submission_fields (
            review_submission_id,
            field_definition_id,
            suggested_value,
            uncertain,
            notes
          )
          values ($1, $2, $3, $4, $5)
        `,
        [submissionId, fieldDefinition.rows[0].id, field.suggestion || null, field.uncertain, field.notes || null]
      );
    }

    await client.query("update reviewer_assignments set status = 'submitted' where id = $1", [assignment.assignment_id]);
    await client.query("update marriage_records set status = 'submitted_to_admin', updated_at = now() where id = $1", [
      assignment.marriage_record_id
    ]);

    return {
      submissionId,
      assignmentId: assignment.assignment_id,
      recordNumber,
      revisionNumber,
      fieldCount: fields.length,
      status: "submitted"
    };
  });
}
