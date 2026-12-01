export const locales = ["en", "ar"] as const;
export type Locale = (typeof locales)[number];

/** Client decision: first-time visitors land on English. */
export const defaultLocale: Locale = "en";
export const LOCALE_COOKIE = "spotaya_locale";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

export function dirFor(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

/** Swap the leading locale segment of a pathname. */
export function switchLocalePath(pathname: string, target: Locale): string {
  const parts = pathname.split("/");
  if (isLocale(parts[1])) {
    parts[1] = target;
    return parts.join("/") || `/${target}`;
  }
  return `/${target}${pathname === "/" ? "" : pathname}`;
}
