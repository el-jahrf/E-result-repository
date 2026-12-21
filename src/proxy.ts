import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  const browserSession = request.cookies.get(
    "rfa_browser_session",
  )?.value;

  // A new browser session must authenticate again.
  if (browserSession !== "active") {
    const loginUrl = new URL("/login", request.url);

    // Preserve the requested page and its query parameters.
    const destination =
      request.nextUrl.pathname + request.nextUrl.search;

    loginUrl.searchParams.set("redirectTo", destination);

    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/teacher/:path*",
    "/principal/:path*",
    "/student/:path*",
  ],
};