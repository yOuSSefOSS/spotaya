import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verifySameOrigin } from "./security";

export const ADMIN_COOKIE = "spotaya_admin";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSecret(): string {
  const configured = process.env.ADMIN_SESSION_SECRET;
  if (configured && configured.length >= 16) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("ADMIN_SESSION_SECRET must be configured in production (at least 16 chars).");
  }
  return "spotaya-local-dev-session-secret-change-in-prod";
}

export function isAdminSessionSecretConfigured(): boolean {
  const configured = process.env.ADMIN_SESSION_SECRET;
  if (configured && configured.length >= 16) return true;
  return process.env.NODE_ENV !== "production";
}

export function getAdminPasswordConfig(): { password: string | null; isDevDefault: boolean } {
  if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length > 0) {
    return { password: process.env.ADMIN_PASSWORD, isDevDefault: false };
  }
  if (process.env.NODE_ENV === "production") {
    return { password: null, isDevDefault: false };
  }
  return { password: "spotaya-admin", isDevDefault: true };
}

export function verifyAdminPassword(candidate: string): boolean {
  const { password } = getAdminPasswordConfig();
  if (!password) return false;
  const a = crypto.createHash("sha256").update(candidate).digest();
  const b = crypto.createHash("sha256").update(password).digest();
  return crypto.timingSafeEqual(a, b);
}

export function signAdminToken(expiresAtMs = Date.now() + SESSION_TTL_SECONDS * 1000): string {
  const payload = `admin.${expiresAtMs}`;
  const sig = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "admin") return false;
  const expiresAtMs = Number(parts[1]);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) return false;

  const payload = `${parts[0]}.${parts[1]}`;
  let expected: string;
  try {
    expected = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
  } catch {
    return false;
  }

  const a = Buffer.from(parts[2]);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const store = await cookies();
  return verifyAdminToken(store.get(ADMIN_COOKIE)?.value);
}

/**
 * Guard for mutating `/api/admin/*` route handlers.
 * Verifies BOTH authenticated session cookie AND same-origin Origin/Referer header.
 */
export async function guardAdminMutation(request: Request): Promise<NextResponse | null> {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request" }, { status: 403 });
  }
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
