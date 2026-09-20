import type { Metadata } from "next";
import Link from "next/link";
import { AuthStatus } from "@/components/AuthStatus";
import "./globals.css";

export const metadata: Metadata = {
  title: "Marriage Register Review",
  description: "Historical church register digitisation and human review platform"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <div>
            <p className="eyebrow">Historical Church Register Digitisation</p>
            <h1>Marriage Register Review</h1>
          </div>
          <nav className="role-switch" aria-label="Role entry">
            <Link className="segmented" href="/admin">
              Admin
            </Link>
            <AuthStatus />
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
