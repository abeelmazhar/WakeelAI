/**
 * Next.js "proxy" (called middleware before Next 16): runs BEFORE every page.
 * It does two quick jobs, in this order:
 *
 * 1. LANGUAGE. Every page URL starts with /en or /ar.
 *      /dashboard  →  307 redirect to /ar/dashboard
 *    The language is picked from the wakeel_lang cookie (last choice), then
 *    the browser's Accept-Language, then English (see pickLocale).
 *    When you open /ar/..., we save "ar" in the cookie for next time.
 *
 * 2. PROTECTED ROUTES. /{lang}/dashboard needs a session cookie.
 *    An OPTIMISTIC check only: "is there a session cookie at all?". If not,
 *    go to /{lang}/login straight away instead of flashing the dashboard.
 *    It can't tell whether the cookie is still VALID (that needs the database),
 *    so the real check is still the API's requireAuth on every request.
 */
import { NextResponse, type NextRequest } from "next/server";
import { isLocale, localePath, LOCALE_COOKIE, pickLocale } from "@/i18n/config";

const SESSION_COOKIE = "wakeel_sid";
const ONE_YEAR = 60 * 60 * 24 * 365;

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const [, first = "", ...rest] = pathname.split("/");

  // 1. No language in the URL → add one.
  if (!isLocale(first)) {
    const lang = pickLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get("accept-language"));
    return NextResponse.redirect(new URL(localePath(lang, pathname) + search, request.url));
  }

  const lang = first;
  const page = `/${rest.join("/")}`;

  // 2. Dashboard without a session cookie → login page (same language).
  if ((page === "/dashboard" || page.startsWith("/dashboard/")) && !request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL(localePath(lang, "/login"), request.url));
  }

  const response = NextResponse.next();
  if (request.cookies.get(LOCALE_COOKIE)?.value !== lang) {
    // Not httpOnly on purpose: it's a harmless preference, not a secret.
    response.cookies.set(LOCALE_COOKIE, lang, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
  }
  return response;
}

export const config = {
  // Every page, but NOT the API (/api/*), Next's own files (/_next/*) or
  // files with an extension (favicon.ico, images…).
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
