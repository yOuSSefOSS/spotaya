import type { Locale } from "@/i18n/config";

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
    numberingSystem: "latn",
  }).format(d);
}
