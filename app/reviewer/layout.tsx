import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isAuthConfigured } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ReviewerLayout({ children }: { children: React.ReactNode }) {
  if (isAuthConfigured()) {
    const session = await auth();

    if (!session?.user) {
      redirect("/api/auth/signin-google?callbackUrl=/reviewer");
    }

    if (!session.user.roles.includes("reviewer") && !session.user.roles.includes("admin")) {
      redirect("/admin");
    }
  }

  return children;
}
