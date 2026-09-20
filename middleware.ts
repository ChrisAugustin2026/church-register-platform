import { NextResponse } from "next/server";
import { auth } from "@/auth";

function signInRedirect(requestUrl: URL) {
  const signInUrl = new URL("/api/auth/signin-google", requestUrl);
  signInUrl.searchParams.set("callbackUrl", `${requestUrl.pathname}${requestUrl.search}`);
  return NextResponse.redirect(signInUrl);
}

export default auth((request) => {
  const { pathname } = request.nextUrl;
  const roles = request.auth?.user?.roles || [];

  if (pathname.startsWith("/admin")) {
    if (!request.auth?.user) {
      return signInRedirect(request.nextUrl);
    }

    if (!roles.includes("admin")) {
      return NextResponse.redirect(new URL("/reviewer", request.nextUrl));
    }
  }

  if (pathname.startsWith("/reviewer")) {
    if (!request.auth?.user) {
      return signInRedirect(request.nextUrl);
    }

    if (!roles.includes("reviewer") && !roles.includes("admin")) {
      return NextResponse.redirect(new URL("/admin", request.nextUrl));
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/admin/:path*", "/reviewer/:path*"]
};
