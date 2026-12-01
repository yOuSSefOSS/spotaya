import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  adminCookieOptions,
  getAdminPasswordConfig,
  isAdminSessionSecretConfigured,
  signAdminToken,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from "@/lib/rate-limit";
import { verifySameOrigin } from "@/lib/security";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request" }, { status: 403 });
  }

  const ip = getClientIp(request);
  const rl = await checkRateLimit({
    key: `admin:login:${ip}`,
    limit: 8,
    windowSeconds: 900,
  });
  if (!rl.ok) {
    return rateLimitExceededResponse(rl.resetAfterSeconds);
  }

  const { password } = getAdminPasswordConfig();
  if (!password || !isAdminSessionSecretConfigured()) {
    return NextResponse.json(
      { error: "ADMIN_PASSWORD and ADMIN_SESSION_SECRET (16+ chars) must be configured on the server." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const candidate =
    typeof body === "object" && body !== null && "password" in body && typeof body.password === "string"
      ? body.password
      : "";

  if (!verifyAdminPassword(candidate)) {
    return NextResponse.json({ error: "Invalid password" }, { status: 401 });
  }

  const token = signAdminToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, token, adminCookieOptions());
  return res;
}
