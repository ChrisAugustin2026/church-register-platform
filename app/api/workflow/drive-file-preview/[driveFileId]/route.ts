import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { NextRequest, NextResponse } from "next/server";
import { downloadDriveFile } from "@/lib/drive-client";
import { listDriveIntakeQueue } from "@/lib/drive-intake-store";
import { requireRole } from "@/lib/auth";
import { getPreviewBucketName, readObject, writeObject } from "@/lib/storage-client";

export const dynamic = "force-dynamic";

function normalizeRotation(value: string | null) {
  const rotation = Number(value || "0");
  return [0, 90, 180, 270].includes(rotation) ? rotation : 0;
}

function runCommand(command: string, args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args);
    let stderr = "";

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(stderr || `${command} failed with exit code ${code}`));
      }
    });
  });
}

function previewObjectName(driveFileId: string, page: number, rotate: number) {
  return `page-previews/${driveFileId}/page-${String(page).padStart(4, "0")}-rotate-${rotate}.png`;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ driveFileId: string }> }
) {
  const adminAuth = await requireRole(request, "admin");
  const auth = adminAuth.allowed ? adminAuth : await requireRole(request, "reviewer");
  if (!auth.allowed) {
    return NextResponse.json({ message: auth.message }, { status: 403 });
  }

  const { driveFileId } = await params;
  const page = Math.max(Number(request.nextUrl.searchParams.get("page") || "1"), 1);
  const rotate = normalizeRotation(request.nextUrl.searchParams.get("rotate"));
  const queue = await listDriveIntakeQueue();
  const file = queue.find((item) => item.driveFileId === driveFileId);

  if (!file) {
    return NextResponse.json({ message: "Drive file is not in the intake queue. Scan the folder first." }, { status: 404 });
  }

  const content = await downloadDriveFile(driveFileId);

  if (file.fileKind === "image" && rotate === 0) {
    return new NextResponse(content, {
      headers: {
        "Content-Type": file.mimeType,
        "Cache-Control": "private, max-age=300"
      }
    });
  }

  if (file.fileKind !== "pdf" && file.fileKind !== "image") {
    return NextResponse.json({ message: "This Drive file type cannot be previewed." }, { status: 400 });
  }

  const bucket = getPreviewBucketName();
  const objectName = previewObjectName(driveFileId, page, rotate);
  const cachedImage = await readObject(bucket, objectName);

  if (cachedImage) {
    return new NextResponse(cachedImage, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=1800",
        "X-Preview-Source": "cloud-storage"
      }
    });
  }

  const workingDir = path.join(os.tmpdir(), `church-register-source-${randomUUID()}`);
  const sourcePath = path.join(workingDir, file.fileKind === "pdf" ? "source.pdf" : "source");
  const outputPrefix = path.join(workingDir, "page");
  const outputPath = `${outputPrefix}.png`;
  const rotatedPath = path.join(workingDir, "rotated.png");

  try {
    await mkdir(workingDir, { recursive: true });
    await writeFile(sourcePath, content);

    if (file.fileKind === "pdf") {
      await runCommand("pdftoppm", ["-f", String(page), "-l", String(page), "-singlefile", "-png", "-r", "180", sourcePath, outputPrefix]);
    } else {
      await runCommand("convert", [sourcePath, outputPath]);
    }

    const finalPath = rotate === 0 ? outputPath : rotatedPath;

    if (rotate !== 0) {
      await runCommand("convert", [outputPath, "-rotate", String(rotate), rotatedPath]);
    }

    const image = await readFile(finalPath);
    await writeObject(bucket, objectName, "image/png", image);

    return new NextResponse(image, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=1800",
        "X-Preview-Source": "rendered-and-stored"
      }
    });
  } finally {
    await rm(workingDir, { recursive: true, force: true });
  }
}
