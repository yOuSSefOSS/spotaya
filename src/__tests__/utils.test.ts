import { afterEach, describe, expect, it, vi } from "vitest";
import { fmt } from "@/i18n";
import { switchLocalePath } from "@/i18n/config";
import { signAdminToken, verifyAdminPassword, verifyAdminToken } from "@/lib/admin-auth";
import { redactSensitiveUrl } from "@/lib/analytics";
import { escapeCsvCell, toCsv } from "@/lib/csv";
import { sanitizeDbError } from "@/lib/db-errors";
import {
  cairoDateBoundaryToIso,
  formatMoney,
  formatZoneLabel,
  getUploadThumbUrl,
  normalizeEgyptianMobile,
  toCairoDateInput,
} from "@/lib/format";
import { checkRateLimit, resetRateLimitStore } from "@/lib/rate-limit";
import { buildCspHeader, THEME_INIT_SCRIPT_HASH, verifySameOrigin } from "@/lib/security";
import { getSiteUrl } from "@/lib/site";
import {
  buildSupabaseStorageHeaders,
  deleteUploadedImage,
  persistUploadedImages,
} from "@/lib/uploads";

describe("format & phone utilities", () => {
  it("normalizes Egyptian mobile formats including +20, 0020, and Arabic-Indic numerals", () => {
    expect(normalizeEgyptianMobile("01012345678")).toBe("01012345678");
    expect(normalizeEgyptianMobile("+20 111 222 3333")).toBe("01112223333");
    expect(normalizeEgyptianMobile("00201234567890")).toBe("01234567890");
    expect(normalizeEgyptianMobile("1555555555")).toBe("01555555555");
    expect(normalizeEgyptianMobile("٠١٠٩٨٧٦٥٤٣٢")).toBe("01098765432");
    expect(normalizeEgyptianMobile("01312345678")).toBeNull();
    expect(normalizeEgyptianMobile("12345")).toBeNull();
  });

  it("formats EGP money cleanly for EN and AR", () => {
    expect(formatMoney(2150, "en")).toBe("EGP 2,150");
    expect(formatMoney(2150, "ar")).toBe("2,150 ج.م");
  });
});

describe("CSV formula-injection & RFC4180 escaping", () => {
  it("prefixes spreadsheet formula triggers and quotes commas/newlines", () => {
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+201012345678")).toBe("'+201012345678");
    expect(escapeCsvCell('Maadi, "Cairo"')).toBe('"Maadi, ""Cairo"""');
    const csv = toCsv(["Order", "Note"], [["SPT-1", "=HYPERLINK()"]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("'=HYPERLINK()");
  });
});

describe("admin auth signing & i18n helpers", () => {
  it("signs, verifies, and rejects tampered or expired admin tokens", () => {
    const valid = signAdminToken(Date.now() + 60_000);
    expect(verifyAdminToken(valid)).toBe(true);
    expect(verifyAdminToken(`${valid}x`)).toBe(false);

    const expired = signAdminToken(Date.now() - 1_000);
    expect(verifyAdminToken(expired)).toBe(false);

    expect(verifyAdminPassword("spotaya-admin")).toBe(true);
    expect(verifyAdminPassword("wrong-pass")).toBe(false);
  });

  it("switches locale path cleanly and interpolates template strings", () => {
    expect(switchLocalePath("/en/shop", "ar")).toBe("/ar/shop");
    expect(switchLocalePath("/ar/bundles/squad-trunk-kit", "en")).toBe("/en/bundles/squad-trunk-kit");
    expect(switchLocalePath("/", "ar")).toBe("/ar");
    expect(fmt("Spend over {threshold}, get {percent}%", { threshold: "EGP 700", percent: 10 })).toBe(
      "Spend over EGP 700, get 10%",
    );
  });
});

describe("Cairo timezone, zone localization, privacy, security & rate limiting", () => {
  it("localizes governorate zone headers cleanly into Arabic and English", () => {
    expect(formatZoneLabel("Greater Cairo", "ar")).toBe("القاهرة الكبرى");
    expect(formatZoneLabel("Alexandria & Coast", "ar")).toBe("الإسكندرية والساحل");
    expect(formatZoneLabel("Delta", "ar")).toBe("الدلتا");
    expect(formatZoneLabel("Greater Cairo", "en")).toBe("Greater Cairo");
  });

  it("converts Cairo date boundaries accurately in winter (UTC+2) and summer DST (UTC+3)", () => {
    const winterStart = cairoDateBoundaryToIso("2026-12-01", "start");
    const winterEnd = cairoDateBoundaryToIso("2026-12-01", "end");
    expect(winterStart).toBe("2026-11-30T22:00:00.000Z");
    expect(winterEnd).toBe("2026-12-01T21:59:59.999Z");
    expect(toCairoDateInput(winterStart)).toBe("2026-12-01");
    expect(toCairoDateInput(winterEnd)).toBe("2026-12-01");

    // July is in Egypt summer time (UTC+3)
    const summerStart = cairoDateBoundaryToIso("2026-07-15", "start");
    expect(summerStart).toBe("2026-07-14T21:00:00.000Z");
    expect(toCairoDateInput(summerStart)).toBe("2026-07-15");

    // Egypt DST spring-forward boundary (last Friday of April: 2026-04-24)
    const beforeDstEnd = cairoDateBoundaryToIso("2026-04-23", "end");
    const dstStartDay = cairoDateBoundaryToIso("2026-04-24", "start");
    expect(beforeDstEnd).toBe("2026-04-23T21:59:59.999Z");
    expect(dstStartDay).toBe("2026-04-23T22:00:00.000Z");
    expect(toCairoDateInput(beforeDstEnd)).toBe("2026-04-23");
    expect(toCairoDateInput(dstStartDay)).toBe("2026-04-24");

    // Egypt DST fall-back boundary (last Thursday of October: 2026-10-29)
    const fallBackEnd = cairoDateBoundaryToIso("2026-10-29", "end");
    const afterFallBackStart = cairoDateBoundaryToIso("2026-10-30", "start");
    expect(fallBackEnd).toBe("2026-10-29T21:59:59.999Z");
    expect(afterFallBackStart).toBe("2026-10-29T22:00:00.000Z");
    expect(toCairoDateInput(fallBackEnd)).toBe("2026-10-29");
    expect(toCairoDateInput(afterFallBackStart)).toBe("2026-10-30");
  });

  it("redacts ?token= from receipt URLs while preserving other query parameters", () => {
    expect(redactSensitiveUrl("/en/orders/SPT-2612-ABCDEF?token=secret123")).toBe(
      "/en/orders/SPT-2612-ABCDEF",
    );
    expect(redactSensitiveUrl("/en/orders/SPT-2612-ABCDEF?token=secret123&utm_source=ig")).toBe(
      "/en/orders/SPT-2612-ABCDEF?utm_source=ig",
    );
  });

  it("enforces in-memory rate limits cleanly", async () => {
    resetRateLimitStore();
    const r1 = await checkRateLimit({ key: "test:rl:1", limit: 2, windowSeconds: 60 });
    const r2 = await checkRateLimit({ key: "test:rl:1", limit: 2, windowSeconds: 60 });
    const r3 = await checkRateLimit({ key: "test:rl:1", limit: 2, windowSeconds: 60 });
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r3.ok).toBe(false);
    expect(r3.remaining).toBe(0);
  });

  it("verifies same-origin requests and blocks cross-origin mutations", () => {
    const okReq = new Request("https://spotaya.eg/api/admin/products", {
      method: "POST",
      headers: { host: "spotaya.eg", origin: "https://spotaya.eg" },
    });
    expect(verifySameOrigin(okReq)).toBe(true);

    const evilOrigin = new Request("https://spotaya.eg/api/admin/products", {
      method: "POST",
      headers: { host: "spotaya.eg", origin: "https://evil.example" },
    });
    expect(verifySameOrigin(evilOrigin)).toBe(false);

    const crossSiteFetch = new Request("https://spotaya.eg/api/admin/products", {
      method: "POST",
      headers: { host: "spotaya.eg", "sec-fetch-site": "cross-site" },
    });
    expect(verifySameOrigin(crossSiteFetch)).toBe(false);
  });

  it("sanitizes Postgres error codes without leaking SQL details", () => {
    expect(sanitizeDbError({ code: "23505" }, { uniqueMessage: "Duplicate slug" })).toEqual({
      status: 409,
      message: "Duplicate slug",
    });
    expect(sanitizeDbError({ cause: { code: "23514" } }).status).toBe(400);
    const unknown = sanitizeDbError(new Error("relation \"orders\" does not exist"));
    expect(unknown.status).toBe(500);
    expect(unknown.message).not.toContain("relation");
  });

  it("derives paired -thumb.webp URLs strictly for uploaded images and respects HTTPS in CSP", () => {
    expect(getUploadThumbUrl("/api/uploads/1795998761490-ff89278a7b04.webp")).toBe(
      "/api/uploads/1795998761490-ff89278a7b04-thumb.webp",
    );
    expect(
      getUploadThumbUrl(
        "https://abc.supabase.co/storage/v1/object/public/spotaya-uploads/1795998761490-ff89278a7b04.webp",
      ),
    ).toBe(
      "https://abc.supabase.co/storage/v1/object/public/spotaya-uploads/1795998761490-ff89278a7b04-thumb.webp",
    );
    expect(getUploadThumbUrl("https://cdn.example.com/photo.jpg")).toBeNull();
    expect(getUploadThumbUrl("/images/spotaya-logo-sm.png")).toBeNull();

    const httpsCsp = buildCspHeader("nonce123", false, true);
    expect(httpsCsp).toContain(`'nonce-nonce123'`);
    expect(httpsCsp).toContain(`'${THEME_INIT_SCRIPT_HASH}'`);
    expect(httpsCsp).toContain("upgrade-insecure-requests");

    const httpLocalCsp = buildCspHeader("nonce123", false, false);
    expect(httpLocalCsp).toContain(`'nonce-nonce123'`);
    expect(httpLocalCsp).not.toContain("upgrade-insecure-requests");
  });
});

describe("Supabase Storage adapter & site URL normalization", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it("sends apikey-only for modern sb_secret_* keys and apikey + Bearer for legacy JWT keys", () => {
    const modern = buildSupabaseStorageHeaders("sb_secret_test_key_123", { "Content-Type": "image/webp" });
    expect(modern.apikey).toBe("sb_secret_test_key_123");
    expect(modern.Authorization).toBeUndefined();
    expect(modern["Content-Type"]).toBe("image/webp");

    const legacyJwt = buildSupabaseStorageHeaders("eyJhbGciOiJIUzI1NiJ9.payload.sig");
    expect(legacyJwt.apikey).toBe("eyJhbGciOiJIUzI1NiJ9.payload.sig");
    expect(legacyJwt.Authorization).toBe("Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig");
  });

  it("auto-creates missing Supabase Storage bucket once without racing and cleans up main + thumb", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://proj.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "sb_secret_mock_key";
    process.env.SUPABASE_STORAGE_BUCKET = "spotaya-uploads";

    const calls: Array<{ url: string; method: string; headers: Record<string, string> }> = [];
    let bucketExists = false;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({ url, method, headers });

      if (url.endsWith("/storage/v1/bucket") && method === "POST") {
        bucketExists = true;
        return new Response(JSON.stringify({ name: "spotaya-uploads" }), { status: 201 });
      }
      if (url.includes("/storage/v1/object/spotaya-uploads/") && method === "POST") {
        if (!bucketExists) {
          return new Response(JSON.stringify({ message: "Bucket not found" }), { status: 404 });
        }
        return new Response(JSON.stringify({ Key: "ok" }), { status: 200 });
      }
      if (url.endsWith("/storage/v1/object/spotaya-uploads") && method === "DELETE") {
        return new Response("[]", { status: 200 });
      }
      return new Response("Not found", { status: 404 });
    });

    const result = await persistUploadedImages({
      fileName: "1795998761490-ff89278a7b04.webp",
      thumbFileName: "1795998761490-ff89278a7b04-thumb.webp",
      mainBuffer: Buffer.from("main"),
      thumbBuffer: Buffer.from("thumb"),
    });

    expect(result.storage).toBe("supabase");
    expect(result.url).toBe(
      "https://proj.supabase.co/storage/v1/object/public/spotaya-uploads/1795998761490-ff89278a7b04.webp",
    );
    expect(result.thumbUrl).toBe(
      "https://proj.supabase.co/storage/v1/object/public/spotaya-uploads/1795998761490-ff89278a7b04-thumb.webp",
    );

    // Bucket creation happened exactly once and ZERO calls sent Authorization header with sb_secret_*
    const bucketCreates = calls.filter((c) => c.url.endsWith("/storage/v1/bucket"));
    expect(bucketCreates).toHaveLength(1);
    for (const c of calls) {
      expect(c.headers.apikey).toBe("sb_secret_mock_key");
      expect(c.headers.Authorization).toBeUndefined();
    }

    await deleteUploadedImage(result.url);
    const deletes = calls.filter((c) => c.method === "DELETE");
    expect(deletes).toHaveLength(1);
  });

  it("normalizes NEXT_PUBLIC_SITE_URL even when https:// scheme is omitted", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "spotaya.eg/";
    expect(getSiteUrl()).toBe("https://spotaya.eg");

    process.env.NEXT_PUBLIC_SITE_URL = "https://shop.spotaya.eg/";
    expect(getSiteUrl()).toBe("https://shop.spotaya.eg");
  });
});
