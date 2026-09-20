import { auth } from "@/auth";
import { isAuthConfigured } from "@/lib/auth";

export async function AuthStatus() {
  if (!isAuthConfigured()) {
    return <span className="auth-status">Demo auth mode</span>;
  }

  const session = await auth();

  if (!session?.user) {
    return (
      <a className="segmented" href="/api/auth/signin-google">
        Sign in
      </a>
    );
  }

  return (
    <div className="auth-status">
      <span>{session.user.email}</span>
      <a href="/api/auth/signout">Sign out</a>
    </div>
  );
}
