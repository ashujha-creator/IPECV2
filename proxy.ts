
import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // This is only a navigation check, not authentication.
  // The actual session must always be verified server-side.
  const hasSessionCookie =
    request.cookies.has("better-auth.session_token") ||
    request.cookies.has("__Secure-better-auth.session_token");

  // Redirect visitors without a session cookie away from
  // dashboard pages. A valid session is checked by the server.
  if (pathname.startsWith("/dashboard") && !hasSessionCookie) {
    const signInURL = new URL("/sign-in", request.url);

    // Preserve the requested destination after sign-in.
    signInURL.searchParams.set("callbackURL", pathname);

    return NextResponse.redirect(signInURL);
  }

  // Do not redirect away from sign-in/sign-up just because
  // a cookie exists. It may be expired or invalid.
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
