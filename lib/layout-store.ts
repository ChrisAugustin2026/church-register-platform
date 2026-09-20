import type { PoolClient } from "pg";
import { hasDatabaseUrl, query, transaction } from "@/lib/db";

export type LayoutBoundaryInput = {
  id: string;
  kind: "header" | "record" | "column";
  recordNumber?: number;
  sourceColumnKey?: string;
  topPercent: number;
  heightPercent: number;
  leftPercent: number;
  widthPercent: number;
};

type DemoPageRefs = {
  adminUserId: string;
  templateId: string;
  pageId: string;
};

type SourcePageInput = {
  driveFileId?: string;
  fileName?: string;
  mimeType?: string;
  pageNumber?: number;
  rotationDegrees?: number;
};

async function valueId(client: PoolClient, sql: string, values: unknown[]) {
  const result = await client.query<{ id: string }>(sql, values);
  return result.rows[0].id;
}

async function ensureDemoPage(client: PoolClient, adminEmail: string): Promise<DemoPageRefs> {
  const adminUserId = await valueId(
    client,
    `
      insert into app_users (email, display_name)
      values ($1, 'Demo Admin')
      on conflict (email) do update set updated_at = now()
      returning id
    `,
    [adminEmail]
  );

  await client.query(
    `
      insert into user_roles (user_id, role)
      values ($1, 'admin')
      on conflict (user_id, role) do nothing
    `,
    [adminUserId]
  );

  const templateId = await valueId(client, "select id from record_templates where key = 'marriage_register'", []);
  const projectId = await valueId(
    client,
    `
      insert into projects (name, description, created_by)
      values ('Zion Church Register Digitisation', 'Demo cloud project for marriage-register digitisation.', $1)
      returning id
    `,
    [adminUserId]
  );
  const collectionId = await valueId(
    client,
    "insert into collections (project_id, name) values ($1, 'Zion Church') returning id",
    [projectId]
  );
  const registerId = await valueId(
    client,
    "insert into registers (collection_id, name, register_type) values ($1, 'Marriage Register', 'marriage') returning id",
    [collectionId]
  );
  const volumeId = await valueId(
    client,
    "insert into volumes (register_id, name, year_start, year_end) values ($1, '1905 Volume', 1905, 1905) returning id",
    [registerId]
  );
  const pageId = await valueId(
    client,
    `
      insert into pages (
        volume_id,
        template_id,
        page_label,
        page_number,
        original_file_name,
        original_drive_file_id,
        original_mime_type,
        original_width,
        original_height,
        uploaded_by,
        status,
        expected_record_count
      )
      values ($1, $2, 'Volume 1905, Page 12', '12', 'IMG20260714182628.jpg', 'demo-drive-file-page-1905-012', 'image/jpeg', 4160, 2336, $3, 'layout_required', 5)
      on conflict (original_drive_file_id) do update set updated_at = now()
      returning id
    `,
    [volumeId, templateId, adminUserId]
  );

  return { adminUserId, templateId, pageId };
}

async function ensureWorkflowPage(
  client: PoolClient,
  adminEmail: string,
  sourcePage?: SourcePageInput
): Promise<DemoPageRefs> {
  if (!sourcePage?.driveFileId) {
    return ensureDemoPage(client, adminEmail);
  }

  const refs = await ensureDemoPage(client, adminEmail);
  const pageNumber = Math.max(Number(sourcePage.pageNumber || 1), 1);
  const pageDriveId = `${sourcePage.driveFileId}#page=${pageNumber}`;
  const pageId = await valueId(
    client,
    `
      insert into pages (
        volume_id,
        template_id,
        page_label,
        page_number,
        original_file_name,
        original_drive_file_id,
        original_mime_type,
        uploaded_by,
        status,
        expected_record_count
      )
      select
        volume_id,
        template_id,
        $1,
        $2,
        $3,
        $4,
        $5,
        $6,
        'layout_required',
        5
      from pages
      where original_drive_file_id = 'demo-drive-file-page-1905-012'
      limit 1
      on conflict (original_drive_file_id) do update set
        original_file_name = excluded.original_file_name,
        original_mime_type = excluded.original_mime_type,
        updated_at = now()
      returning id
    `,
    [
      `${sourcePage.fileName || "Drive source"} - Page ${pageNumber}`,
      String(pageNumber),
      sourcePage.fileName || "Drive source",
      pageDriveId,
      sourcePage.mimeType || "application/pdf",
      refs.adminUserId
    ]
  );

  return { ...refs, pageId };
}

export async function saveLayoutToDatabase({
  adminEmail,
  boundaries,
  sourcePage
}: {
  adminEmail: string;
  boundaries: LayoutBoundaryInput[];
  sourcePage?: SourcePageInput;
}) {
  if (!hasDatabaseUrl()) {
    return null;
  }

  return transaction(async (client) => {
    const refs = await ensureWorkflowPage(client, adminEmail, sourcePage);
    const versionResult = await client.query<{ next_version: number }>(
      "select coalesce(max(version), 0) + 1 as next_version from page_layouts where page_id = $1",
      [refs.pageId]
    );
    const version = versionResult.rows[0].next_version;

    await client.query("update page_layouts set is_active = false where page_id = $1", [refs.pageId]);

    const layoutId = await valueId(
      client,
      `
        insert into page_layouts (page_id, version, created_by, is_active, notes)
        values ($1, $2, $3, true, 'Saved from Admin layout screen')
        returning id
      `,
      [refs.pageId, version, refs.adminUserId]
    );

    for (const boundary of boundaries) {
      await client.query(
        `
          insert into layout_boundaries (
            layout_id,
            boundary_kind,
            record_number,
            source_column_key,
            top_percent,
            height_percent,
            left_percent,
            width_percent
          )
          values ($1, $2, $3, $4, $5, $6, $7, $8)
        `,
        [
          layoutId,
          boundary.kind,
          boundary.recordNumber ?? null,
          boundary.sourceColumnKey ?? null,
          boundary.topPercent,
          boundary.heightPercent,
          boundary.leftPercent,
          boundary.widthPercent
        ]
      );
    }

    await client.query(
      "update pages set status = 'layout_ready', expected_record_count = $1, updated_at = now() where id = $2",
      [boundaries.filter((boundary) => boundary.kind === "record").length, refs.pageId]
    );

    if (sourcePage?.driveFileId) {
      await client.query(
        `
          update source_page_jobs
          set status = 'layout_ready', rotation_degrees = $3, updated_at = now()
          where drive_file_id = $1 and page_number = $2
        `,
        [sourcePage.driveFileId, Math.max(Number(sourcePage.pageNumber || 1), 1), sourcePage.rotationDegrees || 0]
      );
    }

    await client.query(
      `
        insert into application_audit_events (actor_id, actor_type, event_type, entity_type, entity_id, metadata)
        values ($1, 'user', 'layout_saved', 'page_layout', $2, $3::jsonb)
      `,
      [
        refs.adminUserId,
        layoutId,
        JSON.stringify({
          pageId: refs.pageId,
          version,
          boundaryCount: boundaries.length
        })
      ]
    );

    return {
      layoutId,
      pageId: refs.pageId,
      version,
      boundaryCount: boundaries.length
    };
  });
}

export async function loadActiveLayoutFromDatabase() {
  if (!hasDatabaseUrl()) {
    return null;
  }

  const result = await query<{
    layout_id: string;
    page_id: string;
    version: number;
    boundary_id: string;
    boundary_kind: "header" | "record" | "column";
    record_number: number | null;
    source_column_key: string | null;
    top_percent: string;
    height_percent: string;
    left_percent: string;
    width_percent: string;
  }>(
    `
      select
        page_layouts.id as layout_id,
        page_layouts.page_id,
        page_layouts.version,
        layout_boundaries.id as boundary_id,
        layout_boundaries.boundary_kind,
        layout_boundaries.record_number,
        layout_boundaries.source_column_key,
        layout_boundaries.top_percent,
        layout_boundaries.height_percent,
        layout_boundaries.left_percent,
        layout_boundaries.width_percent
      from page_layouts
      join layout_boundaries on layout_boundaries.layout_id = page_layouts.id
      join pages on pages.id = page_layouts.page_id
      where page_layouts.is_active = true
        and pages.original_drive_file_id = 'demo-drive-file-page-1905-012'
      order by
        case layout_boundaries.boundary_kind when 'header' then 0 when 'record' then 1 else 2 end,
        layout_boundaries.record_number nulls first,
        layout_boundaries.created_at
    `
  );

  if (!result.rowCount) {
    return null;
  }

  const first = result.rows[0];

  return {
    layoutId: first.layout_id,
    pageId: first.page_id,
    version: first.version,
    boundaries: result.rows.map((row) => ({
      id: row.boundary_id,
      kind: row.boundary_kind,
      recordNumber: row.record_number ?? undefined,
      sourceColumnKey: row.source_column_key ?? undefined,
      topPercent: Number(row.top_percent),
      heightPercent: Number(row.height_percent),
      leftPercent: Number(row.left_percent),
      widthPercent: Number(row.width_percent)
    }))
  };
}

export async function loadActiveLayoutForSourcePage(sourcePage?: SourcePageInput) {
  if (!sourcePage?.driveFileId) {
    return loadActiveLayoutFromDatabase();
  }

  if (!hasDatabaseUrl()) {
    return null;
  }

  const pageDriveId = `${sourcePage.driveFileId}#page=${Math.max(Number(sourcePage.pageNumber || 1), 1)}`;
  const result = await query<{
    layout_id: string;
    page_id: string;
    version: number;
    boundary_id: string;
    boundary_kind: "header" | "record" | "column";
    record_number: number | null;
    source_column_key: string | null;
    top_percent: string;
    height_percent: string;
    left_percent: string;
    width_percent: string;
  }>(
    `
      select
        page_layouts.id as layout_id,
        page_layouts.page_id,
        page_layouts.version,
        layout_boundaries.id as boundary_id,
        layout_boundaries.boundary_kind,
        layout_boundaries.record_number,
        layout_boundaries.source_column_key,
        layout_boundaries.top_percent,
        layout_boundaries.height_percent,
        layout_boundaries.left_percent,
        layout_boundaries.width_percent
      from page_layouts
      join layout_boundaries on layout_boundaries.layout_id = page_layouts.id
      join pages on pages.id = page_layouts.page_id
      where page_layouts.is_active = true
        and pages.original_drive_file_id = $1
      order by
        case layout_boundaries.boundary_kind when 'header' then 0 when 'record' then 1 else 2 end,
        layout_boundaries.record_number nulls first,
        layout_boundaries.created_at
    `,
    [pageDriveId]
  );

  if (!result.rowCount) {
    return null;
  }

  const first = result.rows[0];

  return {
    layoutId: first.layout_id,
    pageId: first.page_id,
    version: first.version,
    boundaries: result.rows.map((row) => ({
      id: row.boundary_id,
      kind: row.boundary_kind,
      recordNumber: row.record_number ?? undefined,
      sourceColumnKey: row.source_column_key ?? undefined,
      topPercent: Number(row.top_percent),
      heightPercent: Number(row.height_percent),
      leftPercent: Number(row.left_percent),
      widthPercent: Number(row.width_percent)
    }))
  };
}
