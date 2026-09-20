import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { loadActiveLayoutForSourcePage, saveLayoutToDatabase, type LayoutBoundaryInput } from "@/lib/layout-store";
import { savedLayout } from "@/lib/workflow";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const sourcePage = {
    driveFileId: searchParams.get("driveFileId") || undefined,
    pageNumber: searchParams.get("page") ? Number(searchParams.get("page")) : undefined
  };
  const layout = await loadActiveLayoutForSourcePage(sourcePage);

  return NextResponse.json({
    layout,
    persistence: layout ? "database" : "mock",
    message: layout
      ? `Loaded layout version ${layout.version} from Cloud SQL.`
      : "No saved database layout found. Using default mock layout."
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, "admin");

  if (!auth.allowed) {
    return NextResponse.json({ message: auth.message }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const boundaries: LayoutBoundaryInput[] = Array.isArray(body?.boundaries) ? body.boundaries : savedLayout.map((boundary) => ({
    id: boundary.id,
    kind: boundary.kind,
    recordNumber: boundary.recordNumber,
    topPercent: boundary.topPercent,
    heightPercent: boundary.heightPercent,
    leftPercent: boundary.leftPercent,
    widthPercent: boundary.widthPercent
  }));
  const saved = await saveLayoutToDatabase({
    adminEmail: auth.user.email,
    boundaries,
    sourcePage: {
      driveFileId: body?.sourcePage?.driveFileId,
      fileName: body?.sourcePage?.fileName,
      mimeType: body?.sourcePage?.mimeType,
      pageNumber: body?.sourcePage?.pageNumber,
      rotationDegrees: body?.sourcePage?.rotationDegrees
    }
  });

  return NextResponse.json({
    layoutId: saved?.layoutId ?? "layout-page-1905-012-mock",
    status: "saved",
    pageId: saved?.pageId ?? body?.pageId ?? "page-1905-012",
    version: saved?.version ?? 1,
    boundaryCount: saved?.boundaryCount ?? boundaries.length,
    persistence: saved ? "database" : "mock",
    message: saved
      ? `Layout version ${saved.version} saved to Cloud SQL with ${saved.boundaryCount} boundaries.`
      : "Layout saved in mock mode. DATABASE_URL is not configured.",
    savedBy: auth.user.email
  });
}
