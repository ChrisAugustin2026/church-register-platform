import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import type { AppRole } from "@/lib/auth";

function parseEmails(value?: string) {
  return new Set((value || "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
}

export function rolesForEmail(email?: string | null): AppRole[] {
  const normalizedEmail = email?.toLowerCase();

  if (!normalizedEmail) return [];

  const adminEmails = parseEmails(process.env.ADMIN_EMAILS);
  const reviewerEmails = parseEmails(process.env.REVIEWER_EMAILS);
  const roles: AppRole[] = [];

  if (adminEmails.has(normalizedEmail)) roles.push("admin");
  if (reviewerEmails.has(normalizedEmail)) roles.push("reviewer");

  return roles;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET
    })
  ],
  callbacks: {
    async jwt({ token }) {
      token.roles = rolesForEmail(token.email);
      return token;
    },
    async session({ session, token }) {
      session.user.roles = Array.isArray(token.roles) ? token.roles as AppRole[] : [];
      return session;
    }
  }
});
