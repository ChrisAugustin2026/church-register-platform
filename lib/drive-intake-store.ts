import type { PoolClient } from "pg";
import { hasDatabaseUrl, query, transaction } from "@/lib/db";
import { classifyDriveFile, driveFileUsabilityMessage, type DriveFile } from "@/lib/drive-client";

export type IntakeFile = {
  id: string;
  driveFileId: string;
  fileName: string;
  mimeType: string;
  fileKind: "image" | "pdf" | "unsupported";
  pageCount: number | null;
  importStatus: "discovered" | "imported" | "duplicate" | "skipped" | "failed";
  contentHash: string | null;
  duplicateOfDriveFileId: string | null;
  duplicateOverride: boolean;
  webViewLink: string | null;
  driveModifiedTime: string | null;
  importedAt: string | null;
  errorMessage: string | null;
};

export type SourcePageJob = {
  id: string;
  driveFileId: string;
  fileName: string;
  fileKind: "image" | "pdf" | "unsupported";
  pageNumber: number;
  status: "layout_required" | "layout_ready" | "ai_processed" | "assigned" | "approved";
  rotationDegrees: number;
};

async function ensureDriveIntakeSchema(client: PoolClient) {
  await client.query(`
    create table if not exists drive_intake_files (
      id uuid primary key default gen_random_uuid(),
      drive_folder_id text not null,
      drive_file_id text not null unique,
      file_name text not null,
      mime_type text not null,
      file_kind text not null check (file_kind in ('image', 'pdf', 'unsupported')),
      web_view_link text,
      file_size_bytes bigint,
      drive_modified_time timestamptz,
      page_count integer,
      import_status text not null default 'discovered' check (import_status in ('discovered', 'imported', 'duplicate', 'skipped', 'failed')),
      content_hash text,
      duplicate_of_drive_file_id text,
      duplicate_override boolean not null default false,
      imported_at timestamptz,
      error_message text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )
  `);

  await client.query("alter table drive_intake_files add column if not exists content_hash text");
  await client.query("alter table drive_intake_files add column if not exists duplicate_of_drive_file_id text");
  await client.query("alter table drive_intake_files add column if not exists duplicate_override boolean not null default false");
  await client.query("alter table drive_intake_files drop constraint if exists drive_intake_files_import_status_check");
  await client.query(`
    alter table drive_intake_files
    add constraint drive_intake_files_import_status_check
    check (import_status in ('discovered', 'imported', 'duplicate', 'skipped', 'failed'))
  `);
  await client.query("create index if not exists drive_intake_files_status_idx on drive_intake_files (import_status, file_kind, file_name)");
  await client.query("create index if not exists drive_intake_files_hash_idx on drive_intake_files (content_hash)");

  await client.query(`
    create table if not exists source_page_jobs (
      id uuid primary key default gen_random_uuid(),
      drive_file_id text not null references drive_intake_files(drive_file_id),
      page_number integer not null default 1,
      status text not null default 'layout_required' check (status in ('layout_required', 'layout_ready', 'ai_processed', 'assigned', 'approved')),
      rotation_degrees integer not null default 0,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (drive_file_id, page_number)
    )
  `);

  await client.query("create index if not exists source_page_jobs_status_idx on source_page_jobs (status, drive_file_id, page_number)");
}

function mapRow(row: {
  id: string;
  drive_file_id: string;
  file_name: string;
  mime_type: string;
  file_kind: "image" | "pdf" | "unsupported";
  page_count: number | null;
  import_status: "discovered" | "imported" | "duplicate" | "skipped" | "failed";
  content_hash: string | null;
  duplicate_of_drive_file_id: string | null;
  duplicate_override: boolean;
  web_view_link: string | null;
  drive_modified_time: string | null;
  imported_at: string | null;
  error_message: string | null;
}): IntakeFile {
  return {
    id: row.id,
    driveFileId: row.drive_file_id,
    fileName: row.file_name,
    mimeType: row.mime_type,
    fileKind: row.file_kind,
    pageCount: row.page_count,
    importStatus: row.import_status,
    contentHash: row.content_hash,
    duplicateOfDriveFileId: row.duplicate_of_drive_file_id,
    duplicateOverride: row.duplicate_override,
    webViewLink: row.web_view_link,
    driveModifiedTime: row.drive_modified_time,
    importedAt: row.imported_at,
    errorMessage: row.error_message
  };
}

export async function syncDriveFilesToDatabase(folderId: string, driveFiles: DriveFile[]) {
  if (!hasDatabaseUrl()) {
    return {
      persistence: "mock",
      imported: [],
      message: "Database is not configured, so Drive files were scanned but not saved."
    };
  }

  return transaction(async (client) => {
    await ensureDriveIntakeSchema(client);

    const imported: IntakeFile[] = [];

    for (const file of driveFiles) {
      const fileKind = classifyDriveFile(file.mimeType);
      const usabilityMessage = driveFileUsabilityMessage(file);
      const result = await client.query(
        `
          insert into drive_intake_files (
            drive_folder_id,
            drive_file_id,
            file_name,
            mime_type,
            file_kind,
            web_view_link,
            file_size_bytes,
            drive_modified_time,
            import_status,
            error_message
          )
          values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          on conflict (drive_file_id) do update set
            file_name = excluded.file_name,
            mime_type = excluded.mime_type,
            file_kind = excluded.file_kind,
            web_view_link = excluded.web_view_link,
            file_size_bytes = excluded.file_size_bytes,
            drive_modified_time = excluded.drive_modified_time,
            import_status = case
              when excluded.file_kind = 'unsupported' and drive_intake_files.import_status <> 'imported' then 'skipped'
              when excluded.file_kind <> 'unsupported' and drive_intake_files.import_status = 'skipped' then 'discovered'
              else drive_intake_files.import_status
            end,
            error_message = case
              when excluded.file_kind = 'unsupported' then excluded.error_message
              when excluded.file_kind <> 'unsupported' and drive_intake_files.import_status = 'skipped' then null
              else drive_intake_files.error_message
            end,
            updated_at = now()
          returning
            id,
            drive_file_id,
            file_name,
            mime_type,
            file_kind,
            page_count,
            import_status,
            content_hash,
            duplicate_of_drive_file_id,
            duplicate_override,
            web_view_link,
            drive_modified_time::text,
            imported_at::text,
            error_message
        `,
        [
          folderId,
          file.id,
          file.name,
          file.mimeType,
          fileKind,
          file.webViewLink || null,
          file.size ? Number(file.size) : null,
          file.modifiedTime || null,
          fileKind === "unsupported" ? "skipped" : "discovered",
          usabilityMessage
        ]
      );

      imported.push(mapRow(result.rows[0]));
    }

    return {
      persistence: "database",
      imported,
      message: `Scanned ${driveFiles.length} Drive item(s). ${imported.filter((file) => file.fileKind === "pdf" || file.fileKind === "image").length} usable PDF/image item(s).`
    };
  });
}

export async function listDriveIntakeQueue() {
  if (!hasDatabaseUrl()) {
    return [];
  }

  const result = await query<{
    id: string;
    drive_file_id: string;
    file_name: string;
    mime_type: string;
    file_kind: "image" | "pdf" | "unsupported";
    page_count: number | null;
    import_status: "discovered" | "imported" | "duplicate" | "skipped" | "failed";
    content_hash: string | null;
    duplicate_of_drive_file_id: string | null;
    duplicate_override: boolean;
    web_view_link: string | null;
    drive_modified_time: string | null;
    imported_at: string | null;
    error_message: string | null;
  }>(`
    select
      id,
      drive_file_id,
      file_name,
      mime_type,
      file_kind,
      page_count,
      import_status,
      content_hash,
      duplicate_of_drive_file_id,
      duplicate_override,
      web_view_link,
      drive_modified_time::text,
      imported_at::text,
      error_message
    from drive_intake_files
    order by
      case import_status when 'discovered' then 0 when 'duplicate' then 1 when 'failed' then 2 when 'imported' then 3 else 4 end,
      file_name
  `);

  return result.rows.map(mapRow);
}

export async function markNextDriveFileImported() {
  if (!hasDatabaseUrl()) {
    return null;
  }

  return transaction(async (client) => {
    await ensureDriveIntakeSchema(client);

    const result = await client.query<{
      id: string;
      drive_file_id: string;
      file_name: string;
      mime_type: string;
      file_kind: "image" | "pdf" | "unsupported";
      page_count: number | null;
      import_status: "discovered" | "imported" | "duplicate" | "skipped" | "failed";
      content_hash: string | null;
      duplicate_of_drive_file_id: string | null;
      duplicate_override: boolean;
      web_view_link: string | null;
      drive_modified_time: string | null;
      imported_at: string | null;
      error_message: string | null;
    }>(`
      update drive_intake_files
      set
        import_status = 'imported',
        imported_at = now(),
        updated_at = now(),
        error_message = case
          when file_kind = 'pdf' then 'PDF detected. Page jobs will be created for each page.'
          else null
        end
      where id = (
        select id
        from drive_intake_files
        where import_status = 'discovered'
          and file_kind in ('image', 'pdf')
        order by file_name
        limit 1
      )
      returning
        id,
        drive_file_id,
        file_name,
        mime_type,
        file_kind,
        page_count,
        import_status,
        content_hash,
        duplicate_of_drive_file_id,
        duplicate_override,
        web_view_link,
        drive_modified_time::text,
        imported_at::text,
        error_message
    `);

    return result.rowCount ? mapRow(result.rows[0]) : null;
  });
}

export async function updateDriveFileHashAndDuplicateStatus(driveFileId: string, contentHash: string) {
  if (!hasDatabaseUrl()) {
    return null;
  }

  return transaction(async (client) => {
    await ensureDriveIntakeSchema(client);

    const duplicateResult = await client.query<{ drive_file_id: string; file_name: string }>(
      `
        select drive_file_id, file_name
        from drive_intake_files
        where content_hash = $1
          and drive_file_id <> $2
          and import_status <> 'duplicate'
        order by imported_at nulls last, created_at
        limit 1
      `,
      [contentHash, driveFileId]
    );
    const duplicate = duplicateResult.rows[0];
    const result = await client.query<{
      id: string;
      drive_file_id: string;
      file_name: string;
      mime_type: string;
      file_kind: "image" | "pdf" | "unsupported";
      page_count: number | null;
      import_status: "discovered" | "imported" | "duplicate" | "skipped" | "failed";
      content_hash: string | null;
      duplicate_of_drive_file_id: string | null;
      duplicate_override: boolean;
      web_view_link: string | null;
      drive_modified_time: string | null;
      imported_at: string | null;
      error_message: string | null;
    }>(
      `
        update drive_intake_files
        set
          content_hash = $1,
          import_status = case when $3::text is null or duplicate_override then 'imported' else 'duplicate' end,
          duplicate_of_drive_file_id = $3,
          imported_at = case when $3::text is null or duplicate_override then now() else imported_at end,
          error_message = case
            when $3::text is null then null
            when duplicate_override then 'Duplicate override approved by Admin.'
            else $4
          end,
          updated_at = now()
        where drive_file_id = $2
        returning
          id,
          drive_file_id,
          file_name,
          mime_type,
          file_kind,
          page_count,
          import_status,
          content_hash,
          duplicate_of_drive_file_id,
          duplicate_override,
          web_view_link,
          drive_modified_time::text,
          imported_at::text,
          error_message
      `,
      [
        contentHash,
        driveFileId,
        duplicate?.drive_file_id || null,
        duplicate ? `Duplicate of ${duplicate.file_name}. Use Process Anyway only if this is intentional.` : null
      ]
    );

    return result.rowCount ? mapRow(result.rows[0]) : null;
  });
}

export async function approveDuplicateOverride(driveFileId: string) {
  if (!hasDatabaseUrl()) {
    return null;
  }

  return transaction(async (client) => {
    await ensureDriveIntakeSchema(client);

    const result = await client.query<{
      id: string;
      drive_file_id: string;
      file_name: string;
      mime_type: string;
      file_kind: "image" | "pdf" | "unsupported";
      page_count: number | null;
      import_status: "discovered" | "imported" | "duplicate" | "skipped" | "failed";
      content_hash: string | null;
      duplicate_of_drive_file_id: string | null;
      duplicate_override: boolean;
      web_view_link: string | null;
      drive_modified_time: string | null;
      imported_at: string | null;
      error_message: string | null;
    }>(
      `
        update drive_intake_files
        set
          duplicate_override = true,
          import_status = 'imported',
          imported_at = coalesce(imported_at, now()),
          error_message = 'Duplicate override approved by Admin.',
          updated_at = now()
        where drive_file_id = $1
        returning
          id,
          drive_file_id,
          file_name,
          mime_type,
          file_kind,
          page_count,
          import_status,
          content_hash,
          duplicate_of_drive_file_id,
          duplicate_override,
          web_view_link,
          drive_modified_time::text,
          imported_at::text,
          error_message
      `,
      [driveFileId]
    );

    return result.rowCount ? mapRow(result.rows[0]) : null;
  });
}

function mapSourcePage(row: {
  id: string;
  drive_file_id: string;
  file_name: string;
  file_kind: "image" | "pdf" | "unsupported";
  page_number: number;
  status: "layout_required" | "layout_ready" | "ai_processed" | "assigned" | "approved";
  rotation_degrees: number;
}): SourcePageJob {
  return {
    id: row.id,
    driveFileId: row.drive_file_id,
    fileName: row.file_name,
    fileKind: row.file_kind,
    pageNumber: row.page_number,
    status: row.status,
    rotationDegrees: row.rotation_degrees
  };
}

export async function createSourcePageJobsForFile(driveFileId: string, pageCount: number) {
  if (!hasDatabaseUrl()) {
    return [];
  }

  return transaction(async (client) => {
    await ensureDriveIntakeSchema(client);

    const fileResult = await client.query<{ file_kind: "image" | "pdf" | "unsupported" }>(
      "select file_kind from drive_intake_files where drive_file_id = $1",
      [driveFileId]
    );
    const pageTotal = fileResult.rows[0]?.file_kind === "pdf" ? Math.max(pageCount, 1) : 1;

    for (let pageNumber = 1; pageNumber <= pageTotal; pageNumber += 1) {
      await client.query(
        `
          insert into source_page_jobs (drive_file_id, page_number)
          values ($1, $2)
          on conflict (drive_file_id, page_number) do update set updated_at = now()
        `,
        [driveFileId, pageNumber]
      );
    }

    await client.query("update drive_intake_files set page_count = $1, updated_at = now() where drive_file_id = $2", [
      pageTotal,
      driveFileId
    ]);

    return listSourcePageJobsForClient(client);
  });
}

export async function listSourcePageJobs() {
  if (!hasDatabaseUrl()) {
    return [];
  }

  return transaction(async (poolClient) => {
    await ensureDriveIntakeSchema(poolClient);
    return listSourcePageJobsForClient(poolClient);
  });
}

async function listSourcePageJobsForClient(client: PoolClient) {
  const result = await client.query<{
    id: string;
    drive_file_id: string;
    file_name: string;
    file_kind: "image" | "pdf" | "unsupported";
    page_number: number;
    status: "layout_required" | "layout_ready" | "ai_processed" | "assigned" | "approved";
    rotation_degrees: number;
  }>(`
    select
      source_page_jobs.id,
      source_page_jobs.drive_file_id,
      drive_intake_files.file_name,
      drive_intake_files.file_kind,
      source_page_jobs.page_number,
      source_page_jobs.status,
      source_page_jobs.rotation_degrees
    from source_page_jobs
    join drive_intake_files on drive_intake_files.drive_file_id = source_page_jobs.drive_file_id
    order by drive_intake_files.file_name, source_page_jobs.page_number
  `);

  return result.rows.map(mapSourcePage);
}
