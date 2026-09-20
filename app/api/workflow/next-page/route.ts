import { NextResponse } from "next/server";
import { getNextUnprocessedPage } from "@/lib/workflow";

export function GET() {
  const page = getNextUnprocessedPage();

  if (!page) {
    return NextResponse.json(
      { page: null, message: "No unprocessed pages are waiting in the intake folder." },
      { status: 200 }
    );
  }

  return NextResponse.json({
    page,
    message: "Next unprocessed page loaded from the intake queue."
  });
}
