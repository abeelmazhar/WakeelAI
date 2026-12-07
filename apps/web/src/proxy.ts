/**
 * Next.js "proxy" (called middleware before Next 16): runs BEFORE a page loads.
 *
 * An OPTIMISTIC check only: "is there a session cookie at all?". If not, send
 * the visitor to /login straight away instead of flashing the dashboard.
 * It can't tell whether the cookie is still VALID (that needs the database),
 * so the real check is still the API's requireAuth on every request.
 */
import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "wakeel_sid";

export function proxy(request: NextRequest) {
  if (!request.cookies.has(SESSION_COOKIE)) {
    const url = new URL("/login", request.url);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
