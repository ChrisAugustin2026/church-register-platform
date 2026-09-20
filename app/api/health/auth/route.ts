import { NextResponse } from "next/server";
import { auth, rolesForEmail } from "@/auth";
import { isAuthConfigured } from "@/lib/auth";

export async function GET() {
  const session = await auth();

  return NextResponse.json({
    configured: isAuthConfigured(),
    hasAuthSecret: Boolean(process.env.AUTH_SECRET),
    hasGoogleClientId: Boolean(process.env.GOOGLE_CLIENT_ID),
    hasGoogleClientSecret: Boolean(process.env.GOOGLE_CLIENT_SECRET),
    adminEmailCount: (process.env.ADMIN_EMAILS || "").split(",").filter(Boolean).length,
    reviewerEmailCount: (process.env.REVIEWER_EMAILS || "").split(",").filter(Boolean).length,
    signedInEmail: session?.user?.email || null,
    signedInRoles: session?.user?.email ? rolesForEmail(session.user.email) : []
  });
}
