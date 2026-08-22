import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, computeAuthToken } from "@/lib/auth";

// Gates the entire app behind a password, checked via a login page (app/login) rather
// than the browser's native Basic Auth prompt. Free alternative to Vercel's native
// Password Protection (a Pro-plan feature) — works on any plan since it's just app code.
function isAuthorized(request: NextRequest): boolean {
  const expectedPass = process.env.SITE_PASSWORD;
  if (!expectedPass) return true; // no password configured — don't lock everyone out

  const cookie = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  return cookie === computeAuthToken(expectedPass);
}

export function proxy(request: NextRequest) {
  if (isAuthorized(request)) return NextResponse.next();

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|login|api/login).*)"],
};
