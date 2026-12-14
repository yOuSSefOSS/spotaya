import type { Locale } from "@/i18n/config";

export const CAIRO_TIMEZONE = "Africa/Cairo";

/** Prices are whole EGP. Western digits are used in both locales for readability. */
export function formatMoney(amount: number, locale: Locale): string {
  const n = Math.round(amount).toLocaleString("en-US");
  return locale === "ar" ? `${n} ج.م` : `EGP ${n}`;
}

/** Normalises an Egyptian mobile number to the local 11-digit format (01XXXXXXXXX), or null if invalid. */
export function normalizeEgyptianMobile(input: string): string | null {
  // Convert Arabic-Indic and Eastern Arabic-Indic digits to ASCII.
  const ascii = input
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  let digits = ascii.replace(/[\s\-().]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("0020")) digits = digits.slice(4);
  else if (digits.startsWith("20") && digits.length === 12) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("1")) digits = `0${digits}`;
  return /^01[0125]\d{8}$/.test(digits) ? digits : null;
}

/** wa.me link. `number` is international format without "+" (e.g. 2010xxxxxxxx). */
export function whatsappLink(number: string, message?: string): string {
  const clean = number.replace(/\D/g, "");
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${clean}${text}`;
}

export function formatDate(input: Date | string, locale: Locale): string {
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: CAIRO_TIMEZONE,
    numberingSystem: "latn",
  }).format(d);
}

/** Formats a Date/ISO timestamp as `YYYY-MM-DD` in `Africa/Cairo` timezone for `<input type="date">`. */
export function toCairoDateInput(input: Date | string | null | undefined): string {
  if (!input) return "";
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: CAIRO_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  return y && m && day ? `${y}-${m}-${day}` : "";
}

function getCairoOffsetMs(instant: Date): number {
  const tzName =
    new Intl.DateTimeFormat("en-US", {
      timeZone: CAIRO_TIMEZONE,
      timeZoneName: "shortOffset",
    })
      .formatToParts(instant)
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT+2";

  const offsetMatch = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(tzName);
  const sign = offsetMatch?.[1] === "-" ? -1 : 1;
  const offHours = offsetMatch ? Number(offsetMatch[2]) : 2;
  const offMins = offsetMatch && offsetMatch[3] ? Number(offsetMatch[3]) : 0;
  return sign * (offHours * 60 + offMins) * 60 * 1000;
}

/**
 * Converts a `YYYY-MM-DD` date string entered by an admin into an ISO UTC timestamp
 * representing 00:00:00.000 (`start`) or 23:59:59.999 (`end`) in `Africa/Cairo`.
 * Uses two-step offset convergence so Egypt DST spring-forward and fall-back dates stay exact.
 */
export function cairoDateBoundaryToIso(dateStr: string, boundary: "start" | "end"): string | null {
  const clean = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hours = boundary === "start" ? 0 : 23;
  const minutes = boundary === "start" ? 0 : 59;
  const seconds = boundary === "start" ? 0 : 59;
  const ms = boundary === "start" ? 0 : 999;

  const utcGuess = new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds, ms));
  const offset1 = getCairoOffsetMs(utcGuess);
  const candidate1 = new Date(utcGuess.getTime() - offset1);
  const offset2 = getCairoOffsetMs(candidate1);
  const finalInstant = offset2 !== offset1 ? new Date(utcGuess.getTime() - offset2) : candidate1;

  return finalInstant.toISOString();
}

const ZONE_AR_MAP: Record<string, string> = {
  "Greater Cairo": "القاهرة الكبرى",
  "Alexandria & Coast": "الإسكندرية والساحل",
  Delta: "الدلتا",
  Canal: "مدن القناة",
  "Sinai & Red Sea": "سيناء والبحر الأحمر",
  "Upper Egypt": "الصعيد",
};

/** Localizes governorate zone names (e.g. `<optgroup>` labels) cleanly into Arabic. */
export function formatZoneLabel(zone: string, locale: Locale): string {
  if (locale === "ar") {
    return ZONE_AR_MAP[zone] ?? zone;
  }
  return zone;
}

const UPLOADED_WEBP_PATTERN = /(\/api\/uploads\/|\/storage\/v1\/object\/public\/[^/]+\/)(\d{13}-[a-f0-9]{12})\.webp$/;
const OFFICIAL_PRODUCT_WEBP_PATTERN = /^\/images\/products\/[a-z0-9-]+(?<!-thumb)\.webp$/;

/**
 * Derives the paired 480px `-thumb.webp` URL for images uploaded via `/api/admin/upload`
 * (both local `.data/uploads` and Supabase Storage) and official studio catalog assets
 * in `/images/products/*.webp`. Returns `null` for external/arbitrary URLs.
 */
export function getUploadThumbUrl(imageUrl: string | null | undefined): string | null {
  if (!imageUrl) return null;
  if (!UPLOADED_WEBP_PATTERN.test(imageUrl) && !OFFICIAL_PRODUCT_WEBP_PATTERN.test(imageUrl)) {
    return null;
  }
  return imageUrl.replace(/\.webp$/, "-thumb.webp");
}
