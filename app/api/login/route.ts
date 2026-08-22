import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { AUTH_COOKIE_NAME, computeAuthToken } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  const expectedPass = process.env.SITE_PASSWORD;

  if (!expectedPass || !password) {
    return NextResponse.json({ error: "Incorrect password" }, { status: 401 });
  }

  // Constant-time comparison so response timing can't be used to guess the password
  // character by character.
  const a = Buffer.from(password);
  const b = Buffer.from(expectedPass);
  const matches = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!matches) {
    return NextResponse.json({ error: "Incorrect password" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE_NAME, computeAuthToken(expectedPass), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
