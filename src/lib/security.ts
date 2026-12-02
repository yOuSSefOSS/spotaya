import crypto from "node:crypto";
import { THEME_INIT_SCRIPT_CODE, THEME_STORAGE_KEY } from "./theme-script";

export { THEME_INIT_SCRIPT_CODE, THEME_STORAGE_KEY };

/** SHA-256 CSP source hash for `THEME_INIT_SCRIPT_CODE`. */
export const THEME_INIT_SCRIPT_HASH = `sha256-${crypto
  .createHash("sha256")
  .update(THEME_INIT_SCRIPT_CODE)
  .digest("base64")}`;

export function buildCspHeader(
  nonce: string,
  isDev = process.env.NODE_ENV === "development",
  isHttps = !isDev,
): string {
  const supabaseOrigin = (() => {
    const raw = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    if (!raw) return "";
    try {
      return new URL(raw).origin;
    } catch {
      return "";
    }
  })();

  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    `'${THEME_INIT_SCRIPT_HASH}'`,
    // Allow Vercel Analytics & optional configured marketing pixels (Meta, TikTok, GA4)
    "https://va.vercel-scripts.com",
    "https://connect.facebook.net",
    "https://analytics.tiktok.com",
    "https://www.googletagmanager.com",
    ...(isDev ? ["'unsafe-eval'", "'unsafe-inline'"] : []),
  ].join(" ");

  const imgSrc = [
    "'self'",
    "blob:",
    "data:",
    "https:",
    ...(supabaseOrigin ? [supabaseOrigin] : []),
  ].join(" ");

  const connectSrc = [
    "'self'",
    "https://va.vercel-scripts.com",
    "https://vitals.vercel-insights.com",
    "https://www.google-analytics.com",
    "https://region1.google-analytics.com",
    "https://www.facebook.com",
    "https://connect.facebook.net",
    "https://analytics.tiktok.com",
    ...(supabaseOrigin ? [supabaseOrigin] : []),
    ...(isDev ? ["ws:", "wss:"] : []),
  ].join(" ");

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imgSrc}`,
    "font-src 'self' data:",
    `connect-src ${connectSrc}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(!isDev && isHttps ? ["upgrade-insecure-requests"] : []),
  ];

  return directives.join("; ");
}

/**
 * Verifies same-origin for mutating admin requests (CSRF defense-in-depth alongside SameSite=Strict).
 * Rejects requests whose Origin (or Referer when Origin is absent) points to a different host.
 */
export function verifySameOrigin(request: Request): boolean {
  const expectedHost = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim()
    .toLowerCase();

  if (!expectedHost) {
    return process.env.NODE_ENV !== "production";
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }

  // Reject cross-site fetch metadata explicitly if present
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }

  // Non-browser API clients (e.g. curl/tests) with no Origin/Referer and no cross-site fetch header
  return true;
}
