import { NextRequest, NextResponse } from "next/server";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { getCurrentUser, requireRole } from "@/lib/auth";
import { downloadDriveFile, getDriveFolderId, listDriveIntakeFiles } from "@/lib/drive-client";
import {
  createSourcePageJobsForFile,
  listDriveIntakeQueue,
  listSourcePageJobs,
  markNextDriveFileImported,
  syncDriveFilesToDatabase,
  updateDriveFileHashAndDuplicateStatus,
  approveDuplicateOverride
} from "@/lib/drive-intake-store";

function runCommand(command: string, args: string[]) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(command, args);
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(stderr || `${command} failed with exit code ${code}`));
      }
    });
  });
}

async function countPdfPages(driveFileId: string) {
  const workingDir = path.join(os.tmpdir(), `church-register-pdfinfo-${randomUUID()}`);
  const pdfPath = path.join(workingDir, "source.pdf");

  try {
    await mkdir(workingDir, { recursive: true });
    await writeFile(pdfPath, await downloadDriveFile(driveFileId));
    const output = await runCommand("pdfinfo", [pdfPath]);
    const match = output.match(/^Pages:\s+(\d+)/m);
    return match ? Number(match[1]) : 1;
  } finally {
    await rm(workingDir, { recursive: true, force: true });
  }
}

async function hashDriveFile(driveFileId: string) {
  const content = await downloadDriveFile(driveFileId);
  return createHash("sha256").update(content).digest("hex");
}

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, "admin");
  if (!auth.allowed) {
    return NextResponse.json({ message: auth.message }, { status: 403 });
  }

  const folderId = getDriveFolderId();
  const queue = await listDriveIntakeQueue();

  return NextResponse.json({
    folderId,
    queue,
    sourcePages: await listSourcePageJobs(),
    serviceAccountHint: process.env.CLOUD_RUN_SERVICE_ACCOUNT || "220122764758-compute@developer.gserviceaccount.com"
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, "admin");
  if (!auth.allowed) {
    return NextResponse.json({ message: auth.message }, { status: 403 });
  }

  const body = await request.json().catch(() => ({})) as { action?: "scan" | "import-next" | "create-page-jobs" | "process-duplicate"; driveFileId?: string; fileKind?: "image" | "pdf" | "unsupported" };
  const action = body.action || "scan";
  const folderId = getDriveFolderId();

  if (action === "create-page-jobs") {
    if (!body.driveFileId) {
      return NextResponse.json({ message: "driveFileId is required to create page jobs." }, { status: 400 });
    }

    const checkedFile = await updateDriveFileHashAndDuplicateStatus(body.driveFileId, await hashDriveFile(body.driveFileId));

    if (checkedFile?.importStatus === "duplicate") {
      return NextResponse.json({
        folderId,
        duplicateFile: checkedFile,
        sourcePages: await listSourcePageJobs(),
        message: `${checkedFile.fileName} is an exact duplicate. No page jobs were created. Use Process Anyway only if required.`
      });
    }

    const pageCount = body.fileKind === "pdf" ? await countPdfPages(body.driveFileId) : 1;
    const sourcePages = await createSourcePageJobsForFile(body.driveFileId, pageCount);

    return NextResponse.json({
      folderId,
      sourcePages,
      message: `Page jobs are ready for ${pageCount} page(s).`
    });
  }

  if (action === "process-duplicate") {
    if (!body.driveFileId) {
      return NextResponse.json({ message: "driveFileId is required to override a duplicate." }, { status: 400 });
    }

    const approvedFile = await approveDuplicateOverride(body.driveFileId);
    const pageCount = approvedFile?.fileKind === "pdf" ? await countPdfPages(body.driveFileId) : 1;
    const sourcePages = await createSourcePageJobsForFile(body.driveFileId, pageCount);

    return NextResponse.json({
      folderId,
      importedFile: approvedFile,
      sourcePages,
      message: `Duplicate override approved. Page jobs are ready for ${pageCount} page(s).`
    });
  }

  if (action === "import-next") {
    const importedFile = await markNextDriveFileImported();
    const checkedFile = importedFile
      ? await updateDriveFileHashAndDuplicateStatus(importedFile.driveFileId, await hashDriveFile(importedFile.driveFileId))
      : null;
    const sourcePages = checkedFile && checkedFile.importStatus !== "duplicate"
      ? await createSourcePageJobsForFile(
        checkedFile.driveFileId,
        checkedFile.fileKind === "pdf" ? await countPdfPages(checkedFile.driveFileId) : 1
      )
      : await listSourcePageJobs();

    return NextResponse.json({
      folderId,
      importedFile: checkedFile || importedFile,
      sourcePages,
      message: checkedFile?.importStatus === "duplicate"
        ? `${checkedFile.fileName} is an exact duplicate. No page jobs were created.`
        : checkedFile
          ? `${checkedFile.fileName} imported and page jobs are ready.`
        : "No discovered image or PDF is waiting. Scan the Drive folder first."
    });
  }

  try {
    const driveFiles = await listDriveIntakeFiles(folderId);
    const result = await syncDriveFilesToDatabase(folderId, driveFiles);

    return NextResponse.json({
      folderId,
      actor: getCurrentUser(request).email,
      sourcePages: await listSourcePageJobs(),
      ...result
    });
  } catch (error) {
    return NextResponse.json(
      {
        folderId,
        message: error instanceof Error ? error.message : "Drive intake scan failed.",
        serviceAccountHint: process.env.CLOUD_RUN_SERVICE_ACCOUNT || "220122764758-compute@developer.gserviceaccount.com"
      },
      { status: 500 }
    );
  }
}
