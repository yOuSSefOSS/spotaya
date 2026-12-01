import Image from "next/image";
import Link from "next/link";
import type { StoreSettings } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { whatsappLink } from "@/lib/format";
import { Magnetic } from "./motion/Magnetic";

export function SiteFooter({
  locale,
  settings,
}: {
  locale: Locale;
  settings: StoreSettings;
}) {
  const dict = getDictionary(locale);
  const year = new Date().getFullYear();

  return (
    <footer className="relative mt-24 overflow-hidden border-t border-line bg-surface dark:bg-[#050a07] text-ink">
      {/* Top luminous gradient hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-pine-bright/60 to-transparent"
      />
      {/* Subtle ambient corner glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 start-1/4 h-56 w-80 rounded-full bg-pine/10 dark:bg-pine-bright/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 end-1/4 h-56 w-80 rounded-full bg-ochre/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 py-16">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-5 space-y-5">
            <Link
              href={`/${locale}`}
              className="inline-block transition-transform duration-300 hover:scale-[1.03]"
              aria-label="spotaya"
            >
              <Image
                src="/images/spotaya-logo-sm.png"
                alt="spotaya"
                width={420}
                height={120}
                className="h-10 w-auto block"
              />
            </Link>
            <p className="max-w-sm text-sm text-ink-muted leading-relaxed">
              {dict.footer.tagline}
            </p>
            <div className="inline-flex items-center gap-2.5 rounded-full border border-line bg-canvas px-4 py-2 text-xs font-semibold text-ink shadow-xs">
              <span className="h-2 w-2 rounded-full bg-ochre-bright shadow-[0_0_8px_#fcac09]" />
              <span>{dict.footer.payments}</span>
            </div>
          </div>

          <div className="md:col-span-3 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">
              {dict.footer.shop}
            </h3>
            <ul className="space-y-2.5 text-sm">
              {[
                { href: `/${locale}/shop`, label: dict.nav.shop },
                { href: `/${locale}/shop?category=chairs`, label: dict.nav.chairs },
                { href: `/${locale}/compare`, label: dict.nav.compare },
                { href: `/${locale}/bundles`, label: dict.nav.bundles },
              ].map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="group inline-flex items-center gap-1.5 text-ink/85 hover:text-pine-text transition-all duration-200 hover:translate-x-1 rtl:hover:-translate-x-1"
                  >
                    <span className="h-1 w-1 rounded-full bg-ochre opacity-0 group-hover:opacity-100 transition-opacity" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-4 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">
              {dict.footer.help}
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href={`/${locale}/track`}
                  className="group inline-flex items-center gap-1.5 text-ink/85 hover:text-pine-text transition-all duration-200 hover:translate-x-1 rtl:hover:-translate-x-1"
                >
                  <span className="h-1 w-1 rounded-full bg-ochre opacity-0 group-hover:opacity-100 transition-opacity" />
                  <span>{dict.footer.track}</span>
                </Link>
              </li>
              <li>
                <Link
                  href={`/${locale}/returns`}
                  className="group inline-flex items-center gap-1.5 text-ink/85 hover:text-pine-text transition-all duration-200 hover:translate-x-1 rtl:hover:-translate-x-1"
                >
                  <span className="h-1 w-1 rounded-full bg-ochre opacity-0 group-hover:opacity-100 transition-opacity" />
                  <span>{dict.footer.returns}</span>
                </Link>
              </li>
              <li>
                <a
                  href={whatsappLink(settings.whatsappNumber, dict.whatsapp.hello)}
                  target="_blank"
                  rel="noreferrer"
                  className="group inline-flex items-center gap-1.5 text-ink/85 hover:text-pine-text transition-all duration-200 hover:translate-x-1 rtl:hover:-translate-x-1"
                >
                  <span className="h-1 w-1 rounded-full bg-ochre opacity-0 group-hover:opacity-100 transition-opacity" />
                  <span>{dict.footer.contact}</span>
                </a>
              </li>
            </ul>

            <div className="pt-3 flex items-center gap-3">
              {settings.instagramUrl && (
                <Magnetic strength={0.3}>
                  <a
                    href={settings.instagramUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Instagram"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-canvas text-ink hover:border-ochre hover:bg-ochre hover:text-[#0b130f] hover:shadow-lg hover:shadow-ochre/25 transition-all duration-300"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
                      <circle cx="12" cy="12" r="4.5" />
                      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                    </svg>
                  </a>
                </Magnetic>
              )}
              {settings.tiktokUrl && (
                <Magnetic strength={0.3}>
                  <a
                    href={settings.tiktokUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="TikTok"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-canvas text-ink hover:border-ochre hover:bg-ochre hover:text-[#0b130f] hover:shadow-lg hover:shadow-ochre/25 transition-all duration-300"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
                    </svg>
                  </a>
                </Magnetic>
              )}
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-line pt-6 text-xs text-ink-muted">
          <p>{fmt(dict.footer.rights, { year })}</p>
          <Link
            href="/admin"
            className="rounded-full border border-line bg-canvas px-3.5 py-1.5 text-[11px] font-semibold text-ink-muted hover:border-pine/50 hover:text-pine-text transition-colors"
          >
            {locale === "ar" ? "لوحة الإدارة" : "Admin Portal"}
          </Link>
        </div>
      </div>
    </footer>
  );
}
