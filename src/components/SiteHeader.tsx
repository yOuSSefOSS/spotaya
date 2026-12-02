"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import type { StoreSettings } from "@/db/schema";
import { switchLocalePath, type Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import type { CatalogMeta } from "@/lib/catalog-relations";
import { useCart } from "./CartProvider";
import { CartIcon } from "./CartIcon";
import { ThemeToggle } from "./ThemeProvider";

function LocaleSwitchLink({
  pathname,
  otherLocale,
  label,
  ariaLabel,
}: {
  pathname: string;
  otherLocale: Locale;
  label: string;
  ariaLabel: string;
}) {
  const searchParams = useSearchParams();
  const qs = searchParams.toString();
  const baseHref = switchLocalePath(pathname, otherLocale);
  const href = qs ? `${baseHref}?${qs}` : baseHref;

  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className="inline-flex h-10 sm:h-9 min-w-[40px] sm:min-w-0 items-center justify-center gap-1 sm:gap-1.5 rounded-full border border-line bg-surface/90 px-2.5 sm:px-3 text-[11.5px] sm:text-xs font-semibold text-ink hover:border-pine/50 hover:text-pine-text transition-all duration-200 hover:-translate-y-0.5 active:scale-95 shadow-xs"
    >
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="hidden sm:block opacity-70"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z" />
      </svg>
      <span>{label}</span>
    </Link>
  );
}

export function SiteHeader({
  locale,
  settings,
  catalogMeta,
}: {
  locale: Locale;
  settings: StoreSettings;
  catalogMeta: CatalogMeta;
}) {
  const dict = getDictionary(locale);
  const pathname = usePathname() || `/${locale}`;
  const { itemCount, openDrawer } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [compactAnnouncement, setCompactAnnouncement] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const [navPill, setNavPill] = useState<{ left: number; width: number; opacity: number }>({
    left: 0,
    width: 0,
    opacity: 0,
  });

  const otherLocale: Locale = locale === "en" ? "ar" : "en";
  const switchedHref = switchLocalePath(pathname, otherLocale);
  const announcement =
    settings.showAnnouncementBar !== false
      ? (locale === "ar" ? settings.announcementAr : settings.announcementEn).trim()
      : "";
  const storeNotice = settings.storeNoticeEnabled
    ? (locale === "ar" ? settings.storeNoticeAr : settings.storeNoticeEn).trim()
    : "";

  const compareLabelRaw = fmt(dict.nav.compare, {
    everyday: catalogMeta.everydayChairShortName,
    pro: catalogMeta.proChairShortName,
  });
  const compareLabel = compareLabelRaw.length > 26 ? dict.nav.compareShort : compareLabelRaw;

  const navLinks = [
    { href: `/${locale}/shop`, label: dict.nav.shop },
    ...(settings.showChairComparison !== false
      ? [{ href: `/${locale}/compare`, label: compareLabel }]
      : []),
    { href: `/${locale}/bundles`, label: dict.nav.bundles },
    { href: `/${locale}/track`, label: dict.nav.track },
  ];

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const activeHref = navLinks.find((l) => isActive(l.href))?.href ?? null;
  const pillTarget = hoveredHref ?? activeHref;

  // Close mobile menu automatically on route change
  const prevPathnameRef = useRef(pathname);
  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      const raf = window.requestAnimationFrame(() => setMobileOpen(false));
      return () => window.cancelAnimationFrame(raf);
    }
  }, [pathname]);

  // Close mobile menu on Escape or outside click
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (headerRef.current && target && !headerRef.current.contains(target)) {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [mobileOpen]);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 12);
      setCompactAnnouncement((prev) => (y > 84 ? true : y < 24 ? false : prev));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Expose live header height as a CSS custom property so sticky mobile sub-bars never overlap the header
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const syncHeight = () => {
      document.documentElement.style.setProperty(
        "--site-header-height",
        `${Math.round(el.getBoundingClientRect().height)}px`,
      );
    };
    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const updatePill = () => {
      const nav = navRef.current;
      if (!pillTarget || !nav) {
        setNavPill((prev) => ({ ...prev, opacity: 0 }));
        return;
      }
      const el = linkRefs.current[pillTarget];
      if (!el) {
        setNavPill((prev) => ({ ...prev, opacity: 0 }));
        return;
      }
      const navRect = nav.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      setNavPill({
        left: elRect.left - navRect.left - nav.clientLeft,
        width: elRect.width,
        opacity: 1,
      });
    };
    updatePill();

    const ro = new ResizeObserver(updatePill);
    if (navRef.current) ro.observe(navRef.current);
    window.addEventListener("resize", updatePill, { passive: true });
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) updatePill();
    });

    return () => {
      cancelled = true;
      ro.disconnect();
      window.removeEventListener("resize", updatePill);
    };
  }, [pillTarget, locale]);

  const resolvedAnnouncementHref = (() => {
    const raw = settings.announcementLink?.trim();
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    if (raw.startsWith(`/${locale}`)) return raw;
    return `/${locale}${raw.startsWith("/") ? raw : `/${raw}`}`;
  })();

  const paymentLabel =
    settings.codEnabled && settings.instapayEnabled
      ? dict.footer.payments
      : settings.instapayEnabled
        ? dict.checkout.instapay
        : dict.checkout.cod;

  return (
    <header ref={headerRef} className="sticky top-0 z-40">
      {announcement && (
        <div
          className={`relative overflow-hidden bg-[#062415] dark:bg-[#05140d] border-b border-white/10 text-white text-center text-[11.5px] sm:text-xs font-semibold tracking-wide transition-all duration-300 ${
            compactAnnouncement
              ? "max-h-0 py-0 opacity-0 border-b-0 md:max-h-12 md:py-2 md:px-4 md:opacity-100 md:border-b"
              : "max-h-14 px-3 sm:px-4 py-2 opacity-100"
          }`}
        >
          {resolvedAnnouncementHref ? (
            resolvedAnnouncementHref.startsWith("http") ? (
              <a
                href={resolvedAnnouncementHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 max-w-full hover:underline"
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-ochre-bright opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-ochre-bright" />
                </span>
                <span className="text-white/95 truncate">{announcement}</span>
              </a>
            ) : (
              <Link
                href={resolvedAnnouncementHref}
                className="inline-flex items-center justify-center gap-2 max-w-full hover:underline"
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-ochre-bright opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-ochre-bright" />
                </span>
                <span className="text-white/95 truncate">{announcement}</span>
              </Link>
            )
          ) : (
            <span className="inline-flex items-center justify-center gap-2 max-w-full">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-ochre-bright opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-ochre-bright" />
              </span>
              <span className="text-white/95 truncate">{announcement}</span>
            </span>
          )}
        </div>
      )}

      {storeNotice && (
        <div className="bg-ochre px-3 py-1.5 text-center text-[11.5px] sm:text-xs font-extrabold text-[#0b130f]">
          {storeNotice}
        </div>
      )}

      <div
        className={`glass-panel border-b transition-all duration-300 ${
          scrolled
            ? "border-line-strong/80 shadow-lg shadow-black/[0.04] dark:shadow-black/40"
            : "border-line/70"
        }`}
      >
        <div className="mx-auto flex h-[62px] sm:h-[68px] max-w-6xl items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6">
          {/* Brand Logo — untouched client asset */}
          <Link
            href={`/${locale}`}
            className="group relative flex items-center shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine rounded-xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.03] active:scale-[0.98]"
            aria-label="spotaya"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-1.5 rounded-2xl bg-pine/0 group-hover:bg-pine/15 dark:group-hover:bg-pine-bright/15 blur-md transition-colors duration-300"
            />
            <Image
              src="/images/spotaya-logo-sm.png"
              alt="spotaya"
              width={420}
              height={120}
              loading="eager"
              className="relative h-7 sm:h-10 w-auto block drop-shadow-xs"
            />
          </Link>

          {/* Desktop Sliding-Pill Nav */}
          <nav
            ref={navRef}
            onMouseLeave={() => setHoveredHref(null)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setHoveredHref(null);
              }
            }}
            className="relative hidden md:flex items-center gap-0.5 rounded-full border border-line bg-surface/80 p-1 shadow-xs"
            aria-label="Primary"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-1 bottom-1 rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                hoveredHref && hoveredHref !== activeHref
                  ? "bg-canvas-deep dark:bg-surface-elevated"
                  : "bg-pine shadow-md shadow-pine/30"
              }`}
              style={{
                left: `${navPill.left}px`,
                width: `${navPill.width}px`,
                opacity: navPill.opacity,
              }}
            />
            {navLinks.map((link) => {
              const active = isActive(link.href);
              const isHighlighted = pillTarget === link.href;
              return (
                <Link
                  key={link.href}
                  ref={(node) => {
                    linkRefs.current[link.href] = node;
                  }}
                  href={link.href}
                  onMouseEnter={() => setHoveredHref(link.href)}
                  onFocus={() => setHoveredHref(link.href)}
                  className={`relative z-10 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre ${
                    active && (!hoveredHref || hoveredHref === link.href)
                      ? "text-white"
                      : isHighlighted
                        ? "text-ink"
                        : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Controls (clean mobile spacing, zero crowding on 360px) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeToggle
              lightLabel={dict.nav.lightMode}
              darkLabel={dict.nav.darkMode}
              compact
              className="h-10 w-10 sm:h-9 sm:w-9"
            />

            <Suspense
              fallback={
                <Link
                  href={switchedHref}
                  aria-label={dict.nav.languageLabel}
                  className="inline-flex h-10 sm:h-9 min-w-[40px] sm:min-w-0 items-center justify-center rounded-full border border-line bg-surface/90 px-2.5 sm:px-3 text-[11.5px] sm:text-xs font-semibold text-ink hover:border-pine/50 transition-colors"
                >
                  {dict.nav.language}
                </Link>
              }
            >
              <LocaleSwitchLink
                pathname={pathname}
                otherLocale={otherLocale}
                label={dict.nav.language}
                ariaLabel={dict.nav.languageLabel}
              />
            </Suspense>

            <button
              type="button"
              onClick={openDrawer}
              aria-label={itemCount > 0 ? `${dict.nav.cart} (${itemCount})` : dict.nav.cart}
              className={`relative inline-flex h-10 w-10 sm:h-9 sm:w-auto items-center justify-center sm:gap-2 rounded-full border sm:px-3.5 text-xs font-bold transition-all duration-200 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre ${
                itemCount > 0
                  ? "border-pine bg-pine text-white shadow-sm shadow-pine/25 hover:bg-pine-dark"
                  : "border-line bg-surface/90 text-ink hover:border-pine/50 hover:text-pine-text shadow-xs"
              }`}
            >
              <CartIcon size={17} strokeWidth={2.05} />
              <span className="hidden sm:inline">{dict.nav.cart}</span>
              {itemCount > 0 && (
                <>
                  <span
                    key={`m-${itemCount}`}
                    className="sm:hidden animate-pop absolute -top-1 -end-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ochre-bright px-1 text-[10px] font-black leading-none text-[#0b130f] ring-2 ring-surface shadow-xs"
                  >
                    {itemCount}
                  </span>
                  <span
                    key={`d-${itemCount}`}
                    className="hidden sm:inline-flex animate-pop h-5 min-w-5 items-center justify-center rounded-full bg-ochre-bright px-1.5 text-[11px] font-extrabold leading-none text-[#0b130f] shadow-xs"
                  >
                    {itemCount}
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? dict.nav.close : dict.nav.menu}
              aria-expanded={mobileOpen}
              className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface/90 text-ink hover:border-pine/50 transition-all active:scale-95"
            >
              {mobileOpen ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer — absolutely positioned below bar so opening it never inflates --site-header-height */}
        {mobileOpen && (
          <nav
            aria-label={dict.nav.menu}
            className="md:hidden absolute inset-x-0 top-full z-50 border-t border-b border-line bg-surface/98 backdrop-blur-xl px-4 py-4 space-y-2 shadow-2xl"
          >
            {navLinks.map((link) => {
              const active = isActive(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-[48px] items-center justify-between rounded-2xl px-4 py-3 text-base font-bold transition-all active:scale-[0.99] ${
                    active
                      ? "bg-pine text-white shadow-md shadow-pine/20"
                      : "text-ink hover:bg-canvas-deep"
                  }`}
                >
                  <span>{link.label}</span>
                  <span aria-hidden="true" className="opacity-65">
                    {locale === "ar" ? "←" : "→"}
                  </span>
                </Link>
              );
            })}
            <div className="pt-2 border-t border-line flex items-center justify-between gap-2 text-xs text-ink-muted px-1">
              <Link
                href={`/${locale}/returns`}
                onClick={() => setMobileOpen(false)}
                className="py-2 font-semibold hover:text-pine-text"
              >
                {dict.footer.returns}
              </Link>
              <span className="font-semibold text-ochre-dark">{paymentLabel}</span>
            </div>
          </nav>
        )}
      </div>
    </header>
  );
}
