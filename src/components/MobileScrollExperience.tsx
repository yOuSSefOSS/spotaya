"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { formatMoney } from "@/lib/format";
import { useCart } from "./CartProvider";

/**
 * Native-feeling mobile scrolling UX layer:
 * 1. GPU-accelerated hairline reading/scroll progress bar along the top edge.
 * 2. Smart scroll-direction mobile bottom navigation + live cart dock (hides on fast down-scroll,
 *    reveals on scroll-up / top / bottom, and yields automatically to sticky PDP/Bundle/Checkout bars).
 * 3. Smooth back-to-top floating button once scrolled past 420px.
 */
export function MobileScrollExperience({
  locale,
  mobileBottomDockEnabled = true,
  scrollProgressBarEnabled = true,
  backToTopEnabled = true,
}: {
  locale: Locale;
  mobileBottomDockEnabled?: boolean;
  scrollProgressBarEnabled?: boolean;
  backToTopEnabled?: boolean;
}) {
  const dict = getDictionary(locale);
  const pathname = usePathname() || `/${locale}`;
  const { itemCount, priced, openDrawer, drawerOpen } = useCart();

  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const lastScrollYRef = useRef(0);
  const [dockHiddenByScroll, setDockHiddenByScroll] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  // Yield dock on pages that already have a dedicated sticky bottom CTA bar
  const hasStickyPageCta =
    pathname.includes("/checkout") ||
    /^\/(?:en|ar)\/products\/[^/]+/.test(pathname) ||
    /^\/(?:en|ar)\/bundles\/[^/]+/.test(pathname);

  const shouldRenderDock = mobileBottomDockEnabled && !hasStickyPageCta && !drawerOpen;
  const dockVisible = shouldRenderDock && !dockHiddenByScroll && !inputFocused;

  // Auto-hide mobile bottom dock while typing in an input/textarea/select so virtual keyboards never get crowded
  useEffect(() => {
    const isEditable = (el: EventTarget | null) =>
      el instanceof HTMLElement &&
      (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);

    const onFocusIn = (e: FocusEvent) => {
      if (isEditable(e.target)) setInputFocused(true);
    };
    const onFocusOut = () => {
      window.requestAnimationFrame(() => {
        setInputFocused(isEditable(document.activeElement));
      });
    };

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  // Keep body[data-mobile-dock] in sync so WhatsAppFloat & Back-to-Top lift cleanly above the dock
  useEffect(() => {
    if (dockVisible) {
      document.body.dataset.mobileDock = "true";
    } else {
      delete document.body.dataset.mobileDock;
    }
    return () => {
      delete document.body.dataset.mobileDock;
    };
  }, [dockVisible]);

  // Single passive rAF-throttled scroll listener driving progress bar, smart dock visibility & back-to-top
  useEffect(() => {
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const y = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 20 ? Math.min(1, Math.max(0, y / docHeight)) : 0;

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
        progressBarRef.current.style.opacity = y > 24 ? "1" : "0";
      }

      const prevY = lastScrollYRef.current;
      const delta = y - prevY;
      const nearBottom = docHeight > 0 && docHeight - y < 140;

      if (y < 90 || nearBottom) {
        setDockHiddenByScroll(false);
      } else if (delta > 14 && y > 180) {
        setDockHiddenByScroll(true);
      } else if (delta < -10) {
        setDockHiddenByScroll(false);
      }

      setShowBackToTop(y > 420);
      lastScrollYRef.current = y;
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const isHome = pathname === `/${locale}` || pathname === `/${locale}/`;
  const isShop = pathname.startsWith(`/${locale}/shop`) || pathname.startsWith(`/${locale}/products`);
  const isBundles = pathname.startsWith(`/${locale}/bundles`);
  const isTrack = pathname.startsWith(`/${locale}/track`);

  const liveTotal = priced
    ? Math.max(0, priced.subtotal - priced.autoDiscount - priced.promoDiscount)
    : null;

  return (
    <>
      {/* 1. Hairline GPU Scroll Progress Bar (top edge of viewport) */}
      {scrollProgressBarEnabled && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2.5px] bg-transparent"
        >
          <div
            ref={progressBarRef}
            style={{ transform: "scaleX(0)", opacity: 0 }}
            className="h-full w-full origin-left rtl:origin-right bg-gradient-to-r from-pine-bright via-ochre to-ochre-bright transition-opacity duration-200 will-change-transform"
          />
        </div>
      )}

      {/* 2. Smooth Back-to-Top Floating Button (opposite WhatsAppFloat so zero overlap) */}
      {backToTopEnabled && !drawerOpen && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label={dict.nav.backToTop}
          title={dict.nav.backToTop}
          className={`back-to-top-pos fixed start-4 sm:start-5 z-30 inline-flex h-11 w-11 items-center justify-center rounded-full border border-line-strong/80 glass-panel text-ink shadow-lg hover:border-ochre hover:text-ochre-dark active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre ${
            showBackToTop
              ? "opacity-100 translate-y-0 pointer-events-auto"
              : "opacity-0 translate-y-4 pointer-events-none"
          }`}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m18 15-6-6-6 6" />
          </svg>
        </button>
      )}

      {/* 3. Smart Mobile Floating Bottom Navigation & Cart Dock (< md) */}
      {shouldRenderDock && (
        <nav
          aria-label={dict.nav.menu}
          className={`md:hidden fixed inset-x-3 z-30 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            dockVisible
              ? "translate-y-0 opacity-100"
              : "translate-y-[135%] opacity-0 pointer-events-none"
          }`}
          style={{ bottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto flex max-w-md items-center justify-between gap-1 rounded-[1.5rem] border border-line-strong/80 glass-panel px-2 py-1.5 shadow-[0_14px_38px_-10px_rgba(0,0,0,0.45)]">
            <Link
              href={`/${locale}`}
              className={`flex min-h-[46px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 text-[10.5px] font-bold transition-colors active:scale-95 ${
                isHome ? "bg-pine/15 text-pine-text" : "text-ink-muted hover:text-ink"
              }`}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m3 10 9-7 9 7v11a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1Z" />
              </svg>
              <span className="truncate max-w-full">{dict.nav.home}</span>
            </Link>

            <Link
              href={`/${locale}/shop`}
              className={`flex min-h-[46px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 text-[10.5px] font-bold transition-colors active:scale-95 ${
                isShop ? "bg-pine/15 text-pine-text" : "text-ink-muted hover:text-ink"
              }`}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
              </svg>
              <span className="truncate max-w-full">{dict.nav.shop}</span>
            </Link>

            <Link
              href={`/${locale}/bundles`}
              className={`flex min-h-[46px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 text-[10.5px] font-bold transition-colors active:scale-95 ${
                isBundles ? "bg-pine/15 text-pine-text" : "text-ink-muted hover:text-ink"
              }`}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 12v10H4V12" />
                <path d="M2 7h20v5H2z" />
                <path d="M12 22V7" />
                <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7Z" />
                <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7Z" />
              </svg>
              <span className="truncate max-w-full">{dict.nav.bundles}</span>
            </Link>

            <Link
              href={`/${locale}/track`}
              className={`flex min-h-[46px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 text-[10.5px] font-bold transition-colors active:scale-95 ${
                isTrack ? "bg-pine/15 text-pine-text" : "text-ink-muted hover:text-ink"
              }`}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              <span className="truncate max-w-full">{dict.nav.track}</span>
            </Link>

            <button
              type="button"
              onClick={openDrawer}
              aria-label={dict.nav.cart}
              className={`relative flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-3.5 text-xs font-extrabold transition-all active:scale-95 ${
                itemCount > 0
                  ? "bg-ochre text-[#0b130f] shadow-md shadow-ochre/30"
                  : "bg-pine text-white shadow-sm shadow-pine/25"
              }`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 7h12l-1 13H7L6 7Z" />
                <path d="M9 7a3 3 0 0 1 6 0" />
              </svg>
              {itemCount > 0 ? (
                <span className="flex flex-col items-start leading-none">
                  <span className="text-[11px] font-black">{itemCount}</span>
                  {liveTotal !== null && liveTotal > 0 && (
                    <span className="text-[9.5px] font-bold opacity-85">
                      {formatMoney(liveTotal, locale)}
                    </span>
                  )}
                </span>
              ) : (
                <span>{dict.nav.cart}</span>
              )}
            </button>
          </div>
        </nav>
      )}
    </>
  );
}
