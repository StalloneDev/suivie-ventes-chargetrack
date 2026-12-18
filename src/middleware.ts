import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "chargetrack_session";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/supply",
  "/delivery",
  "/bl-jet-a1",
  "/transporter",
];

function base64UrlToUint8Array(base64url: string): Uint8Array {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(
    base64.length + ((4 - (base64.length % 4)) % 4),
    "=",
  );
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function hasValidSessionCookie(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return false;

  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;

  try {
    const secret =
      process.env.SESSION_SECRET ||
      "dev-only-fallback-session-secret-change-in-prod";
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );

    const sigBytes = base64UrlToUint8Array(sig);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes.buffer as ArrayBuffer,
      encoder.encode(encoded),
    );
    if (!valid) return false;

    const jsonStr = new TextDecoder().decode(base64UrlToUint8Array(encoded));
    const payload = JSON.parse(jsonStr) as { userId?: string; exp?: number };
    return Boolean(payload.userId && payload.exp && payload.exp > Date.now());
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (isProtected) {
    const valid = await hasValidSessionCookie(request);
    if (!valid) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
  }

  if (pathname === "/login") {
    const valid = await hasValidSessionCookie(request);
    if (valid) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/login",
    "/dashboard/:path*",
    "/supply/:path*",
    "/delivery/:path*",
    "/bl-jet-a1/:path*",
    "/transporter/:path*",
  ],
};
