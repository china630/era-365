import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { eraPathnameRequestHeaders } from "@era/satellite-kit/auth/middleware-edge";

/** PWA assets. A redirect here is a script-behind-redirect console error. */
function isPublicAsset(pathname: string): boolean {
  return (
    pathname === "/sw.js" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/icons" ||
    pathname.startsWith("/icons/")
  );
}

export function middleware(request: NextRequest) {
  if (isPublicAsset(request.nextUrl.pathname)) {
    return NextResponse.next();
  }
  const reqHeaders = eraPathnameRequestHeaders(
    request.headers,
    request.nextUrl.pathname,
  );
  return NextResponse.next({ request: { headers: reqHeaders } });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icons/).*)",
  ],
};
