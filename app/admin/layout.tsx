import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isAuthConfigured } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (isAuthConfigured()) {
    const session = await auth();

    if (!session?.user) {
      redirect("/api/auth/signin-google?callbackUrl=/admin");
    }

    if (!session.user.roles.includes("admin")) {
      redirect("/reviewer");
    }
  }

  return children;
}
