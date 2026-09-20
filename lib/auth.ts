import { NextRequest } from "next/server";
import { auth } from "@/auth";

export type AppRole = "admin" | "reviewer";

export type CurrentUser = {
  id: string;
  email: string;
  displayName: string;
  roles: AppRole[];
};

const demoUsers: Record<AppRole, CurrentUser> = {
  admin: {
    id: "demo-admin",
    email: "admin@example.com",
    displayName: "Demo Admin",
    roles: ["admin"]
  },
  reviewer: {
    id: "demo-reviewer",
    email: "mary.reviewer@example.com",
    displayName: "Mary Reviewer",
    roles: ["reviewer"]
  }
};

export function getCurrentUser(request: NextRequest): CurrentUser {
  const requestedRole = request.headers.get("x-demo-role") === "reviewer" ? "reviewer" : "admin";
  return demoUsers[requestedRole];
}

export function isAuthConfigured() {
  return Boolean(process.env.AUTH_SECRET && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export async function requireRole(request: NextRequest, requiredRole: AppRole) {
  let user = getCurrentUser(request);

  if (isAuthConfigured()) {
    const session = await auth();
    const roles = session?.user?.roles || [];

    user = {
      id: session?.user?.email || "signed-in-user",
      email: session?.user?.email || "",
      displayName: session?.user?.name || session?.user?.email || "",
      roles
    };
  }

  if (!user.roles.includes(requiredRole)) {
    return {
      user,
      allowed: false,
      message: isAuthConfigured() && !user.email
        ? "Sign in with Google to continue."
        : `${requiredRole} permission is required for this action.`
    };
  }

  return {
    user,
    allowed: true,
    message: "Allowed"
  };
}
