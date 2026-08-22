import { NextRequest, NextResponse } from "next/server";

// Gates the entire app behind HTTP Basic Auth. Free alternative to Vercel's native
// Password Protection (a Pro-plan feature) — works on any plan since it's just app code.
// Credentials come from env vars so the password isn't hardcoded in source.
const REALM = "ai-trading";

function isAuthorized(request: NextRequest): boolean {
  const expectedUser = process.env.SITE_USERNAME || "admin";
  const expectedPass = process.env.SITE_PASSWORD;
  if (!expectedPass) return true; // no password configured — don't lock everyone out

  const header = request.headers.get("authorization");
  if (!header?.startsWith("Basic ")) return false;

  const decoded = atob(header.slice("Basic ".length));
  const separatorIndex = decoded.indexOf(":");
  if (separatorIndex === -1) return false;

  const user = decoded.slice(0, separatorIndex);
  const pass = decoded.slice(separatorIndex + 1);
  return user === expectedUser && pass === expectedPass;
}

export function proxy(request: NextRequest) {
  if (isAuthorized(request)) return NextResponse.next();

  return new NextResponse("Authentication required.", {
    status: 401,
    headers: { "WWW-Authenticate": `Basic realm="${REALM}"` },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
