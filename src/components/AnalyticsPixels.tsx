"use client";

import { Analytics } from "@vercel/analytics/next";
import { usePathname, useSearchParams } from "next/navigation";
import Script from "next/script";
import { Suspense, useEffect } from "react";
import { captureUtmFromSearch, redactSensitiveUrl, trackAnalyticsEvent } from "@/lib/analytics";

function PixelRouteObserver({ gaId }: { gaId?: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchStr = searchParams.toString();

  useEffect(() => {
    if (searchStr) {
      captureUtmFromSearch(`?${searchStr}`);
    }
    const cleanPath = redactSensitiveUrl(searchStr ? `${pathname}?${searchStr}` : pathname);

    const w = window as Window & {
      gtag?: (...args: unknown[]) => void;
      fbq?: (...args: unknown[]) => void;
      ttq?: { page?: () => void };
    };

    try {
      if (gaId && typeof w.gtag === "function") {
        w.gtag("config", gaId, { page_path: cleanPath, page_location: `${window.location.origin}${cleanPath}` });
      }
      if (typeof w.fbq === "function") {
        w.fbq("track", "PageView");
      }
      if (w.ttq && typeof w.ttq.page === "function") {
        w.ttq.page();
      }
    } catch {
      // ignore analytics errors
    }
  }, [pathname, searchStr, gaId]);

  return null;
}

export function AnalyticsPixels({
  metaPixelId,
  tiktokPixelId,
  gaMeasurementId,
  nonce,
}: {
  metaPixelId?: string;
  tiktokPixelId?: string;
  gaMeasurementId?: string;
  nonce?: string;
}) {
  const cleanMeta = (metaPixelId || process.env.NEXT_PUBLIC_META_PIXEL_ID || "").trim();
  const cleanTiktok = (tiktokPixelId || process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID || "").trim();
  const cleanGa = (gaMeasurementId || process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "").trim();

  return (
    <>
      <Analytics
        beforeSend={(event) => {
          try {
            const parsed = new URL(event.url);
            if (parsed.searchParams.has("token")) {
              parsed.searchParams.delete("token");
              return { ...event, url: parsed.toString() };
            }
          } catch {
            // keep original event url if parsing fails
          }
          return event;
        }}
      />

      <Suspense fallback={null}>
        <PixelRouteObserver gaId={cleanGa || undefined} />
      </Suspense>

      {cleanGa && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cleanGa)}`}
            strategy="afterInteractive"
            nonce={nonce}
          />
          <Script id="spotaya-ga4" strategy="afterInteractive" nonce={nonce}>
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(cleanGa)},{send_page_view:false});`}
          </Script>
        </>
      )}

      {cleanMeta && (
        <Script id="spotaya-meta-pixel" strategy="afterInteractive" nonce={nonce}>
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(cleanMeta)});`}
        </Script>
      )}

      {cleanTiktok && (
        <Script id="spotaya-tiktok-pixel" strategy="afterInteractive" nonce={nonce}>
          {`!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=document.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load(${JSON.stringify(cleanTiktok)});}(window,document,'ttq');`}
        </Script>
      )}
    </>
  );
}

/** Fires a deduplicated Purchase event on the Order Confirmation page. */
export function PurchaseTracker({
  orderNumber,
  total,
  numItems,
}: {
  orderNumber: string;
  total: number;
  numItems: number;
}) {
  useEffect(() => {
    trackAnalyticsEvent("Purchase", {
      orderNumber,
      value: total,
      numItems,
      currency: "EGP",
    });
  }, [orderNumber, total, numItems]);

  return null;
}
