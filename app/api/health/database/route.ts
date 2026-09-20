import { NextResponse } from "next/server";
import { hasDatabaseUrl, query } from "@/lib/db";

export async function GET() {
  if (!hasDatabaseUrl()) {
    return NextResponse.json({
      status: "mock",
      message: "DATABASE_URL is not configured for a real database. Workflow APIs are using mock data."
    });
  }

  try {
    const result = await query<{ now: Date }>("select now() as now");

    return NextResponse.json({
      status: "ok",
      checkedAt: result.rows[0].now
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        message: error instanceof Error ? error.message : "Database check failed."
      },
      { status: 500 }
    );
  }
}
