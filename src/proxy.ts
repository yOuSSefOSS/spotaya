import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale, LOCALE_COOKIE } from "@/i18n/config";
import { buildCspHeader } from "@/lib/security";

const PUBLIC_FILE = /\.(?:png|jpg|jpeg|webp|gif|svg|ico|css|js|map|txt|xml|json|woff2?)$/i;
const ORDER_RECEIPT_PATH = /^\/(?:en|ar)\/orders\/.+/;

function withCspNext(request: NextRequest, localeCookie?: string) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isHttps =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
  const csp = buildCspHeader(nonce, process.env.NODE_ENV === "development", isHttps);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const res = NextResponse.next({
    request: { headers: requestHeaders },
  });
  res.headers.set("Content-Security-Policy", csp);

  if (ORDER_RECEIPT_PATH.test(request.nextUrl.pathname)) {
    res.headers.set("Referrer-Policy", "no-referrer");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  if (localeCookie && request.cookies.get(LOCALE_COOKIE)?.value !== localeCookie) {
    res.cookies.set(LOCALE_COOKIE, localeCookie, {
      path: "/",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  return res;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip static assets and API routes completely
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/_vercel") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/images/") ||
    pathname.startsWith("/uploads/") ||
    pathname === "/sitemap.xml" ||
    pathname === "/robots.txt" ||
    PUBLIC_FILE.test(pathname)
  ) {
    return NextResponse.next();
  }

  // Admin routes get CSP nonces without locale prefix redirects
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return withCspNext(request);
  }

  const firstSegment = pathname.split("/")[1];
  if (isLocale(firstSegment)) {
    return withCspNext(request, firstSegment);
  }

  const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;
  const targetLocale = isLocale(cookieLocale) ? cookieLocale : defaultLocale;
  const targetUrl = request.nextUrl.clone();
  targetUrl.pathname = pathname === "/" ? `/${targetLocale}` : `/${targetLocale}${pathname}`;

  return NextResponse.redirect(targetUrl);
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|_vercel|favicon.ico|icon.png|apple-icon.png).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
