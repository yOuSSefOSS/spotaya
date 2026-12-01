"use client";

export type UtmParams = {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
};

const UTM_STORAGE_KEY = "spotaya_utm_v1";

/** Strips secret `?token=...` query parameter from order receipt URLs before sending to third-party analytics. */
export function redactSensitiveUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl, typeof window !== "undefined" ? window.location.origin : "https://spotaya.eg");
    if (parsed.searchParams.has("token")) {
      parsed.searchParams.delete("token");
    }
    return parsed.pathname + (parsed.search ? parsed.search : "");
  } catch {
    return rawUrl.replace(/([?&])token=[^&]*/gi, "$1").replace(/[?&]$/, "");
  }
}

export function captureUtmFromSearch(search: string): UtmParams | null {
  if (typeof window === "undefined") return null;
  const sp = new URLSearchParams(search);
  const src = sp.get("utm_source")?.trim().slice(0, 120) || null;
  const med = sp.get("utm_medium")?.trim().slice(0, 120) || null;
  const cmp = sp.get("utm_campaign")?.trim().slice(0, 120) || null;

  if (!src && !med && !cmp) return null;
  const next: UtmParams = { utmSource: src, utmMedium: med, utmCampaign: cmp };
  try {
    window.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage issues
  }
  return next;
}

export function readStoredUtm(): UtmParams {
  if (typeof window === "undefined") {
    return { utmSource: null, utmMedium: null, utmCampaign: null };
  }
  try {
    const raw = window.sessionStorage.getItem(UTM_STORAGE_KEY);
    if (!raw) return { utmSource: null, utmMedium: null, utmCampaign: null };
    const parsed = JSON.parse(raw) as Partial<UtmParams>;
    return {
      utmSource: typeof parsed.utmSource === "string" ? parsed.utmSource : null,
      utmMedium: typeof parsed.utmMedium === "string" ? parsed.utmMedium : null,
      utmCampaign: typeof parsed.utmCampaign === "string" ? parsed.utmCampaign : null,
    };
  } catch {
    return { utmSource: null, utmMedium: null, utmCampaign: null };
  }
}

type PixelWindow = Window & {
  fbq?: (...args: unknown[]) => void;
  ttq?: {
    track?: (event: string, data?: Record<string, unknown>) => void;
    page?: () => void;
  };
  gtag?: (...args: unknown[]) => void;
};

export type AnalyticsEventName = "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase";

export function trackAnalyticsEvent(
  event: AnalyticsEventName,
  payload: {
    contentName?: string;
    contentId?: string;
    value?: number;
    currency?: string;
    orderNumber?: string;
    numItems?: number;
  },
) {
  if (typeof window === "undefined") return;
  const w = window as PixelWindow;
  const currency = payload.currency ?? "EGP";

  // Deduplicate Purchase events per order number in sessionStorage
  if (event === "Purchase" && payload.orderNumber) {
    const key = `spotaya_purchase_tracked_${payload.orderNumber}`;
    try {
      if (window.sessionStorage.getItem(key) === "1") return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // ignore storage issues
    }
  }

  try {
    if (typeof w.fbq === "function") {
      w.fbq("track", event, {
        content_name: payload.contentName,
        content_ids: payload.contentId ? [payload.contentId] : undefined,
        content_type: "product",
        value: payload.value,
        currency,
        num_items: payload.numItems,
      });
    }
  } catch {
    // ignore pixel errors
  }

  try {
    if (w.ttq && typeof w.ttq.track === "function") {
      const ttEvent = event === "Purchase" ? "CompletePayment" : event;
      w.ttq.track(ttEvent, {
        content_name: payload.contentName,
        content_id: payload.contentId,
        value: payload.value,
        currency,
        quantity: payload.numItems,
      });
    }
  } catch {
    // ignore pixel errors
  }

  try {
    if (typeof w.gtag === "function") {
      const gaEventMap: Record<AnalyticsEventName, string> = {
        ViewContent: "view_item",
        AddToCart: "add_to_cart",
        InitiateCheckout: "begin_checkout",
        Purchase: "purchase",
      };
      w.gtag("event", gaEventMap[event], {
        currency,
        value: payload.value,
        transaction_id: payload.orderNumber,
        items: payload.contentName
          ? [{ item_id: payload.contentId, item_name: payload.contentName, price: payload.value }]
          : undefined,
      });
    }
  } catch {
    // ignore gtag errors
  }
}
