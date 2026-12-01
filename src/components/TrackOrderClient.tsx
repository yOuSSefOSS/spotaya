"use client";

import { useState } from "react";
import type { OrderItem, OrderStatus, PaymentMethod } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { formatDate, formatMoney, whatsappLink } from "@/lib/format";

type TrackResponse = {
  order: {
    number: string;
    status: OrderStatus;
    paymentMethod: PaymentMethod;
    requiresWhatsappConfirmation: boolean;
    customerName: string;
    governorateName: string;
    city: string;
    address: string;
    subtotal: number;
    autoDiscount: number;
    promoCode: string | null;
    promoDiscount: number;
    shippingFee: number;
    total: number;
    createdAt: string;
    items: OrderItem[];
  };
  settings: {
    whatsappNumber: string;
    instapayHandle: string;
    instapayAccountName: string;
    codDirectMax: number;
  };
};

export function TrackOrderClient({ locale }: { locale: Locale }) {
  const dict = getDictionary(locale);
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TrackResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ number: number.trim(), phone: phone.trim() }),
      });
      if (!res.ok) {
        setError(dict.track.notFound);
        return;
      }
      setResult((await res.json()) as TrackResponse);
    } catch {
      setError(dict.checkout.errors.generic);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSubmit}
        className="surface-card rounded-3xl p-6 sm:p-8 space-y-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="trackNumber" className="block text-xs font-bold text-ink">
              {dict.track.number}
            </label>
            <input
              id="trackNumber"
              type="text"
              dir="ltr"
              placeholder="SPT-2611-1234"
              value={number}
              onChange={(e) => setNumber(e.target.value.toUpperCase())}
              required
              className="w-full rounded-2xl border border-line bg-canvas px-4 py-3 text-sm font-bold uppercase tracking-wider text-ink placeholder:text-ink-muted/60 focus:border-pine focus:bg-surface focus:ring-2 focus:ring-pine/20 focus:outline-none transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="trackPhone" className="block text-xs font-bold text-ink">
              {dict.track.phone}
            </label>
            <input
              id="trackPhone"
              type="tel"
              dir="ltr"
              placeholder={dict.checkout.phoneHint}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              className="w-full rounded-2xl border border-line bg-canvas px-4 py-3 text-sm text-ink placeholder:text-ink-muted/60 focus:border-pine focus:bg-surface focus:ring-2 focus:ring-pine/20 focus:outline-none transition-all"
            />
          </div>
        </div>

        {error && <p className="text-sm font-semibold text-red-500">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="glare-btn rounded-full bg-ochre px-8 py-3 text-sm font-extrabold text-[#0b130f] shadow-lg shadow-ochre/20 hover:bg-ochre-hover disabled:opacity-60"
        >
          {loading ? dict.common.loading : dict.track.submit}
        </button>
      </form>

      {result && (
        <div className="surface-card rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-ink-muted">{dict.order.number}</p>
              <p className="text-xl font-extrabold text-ink" dir="ltr">
                {result.order.number}
              </p>
            </div>
            <span className="rounded-full border border-pine/30 bg-pine/15 px-4 py-1.5 text-xs font-extrabold text-pine-text">
              {dict.order.statuses[result.order.status]}
            </span>
          </div>

          <p className="text-xs text-ink-muted">
            {fmt(dict.track.placedOn, { date: formatDate(result.order.createdAt, locale) })}
          </p>

          {result.order.status === "pending_whatsapp" && (
            <div className="rounded-2xl border border-ochre/45 bg-ochre/12 p-4 space-y-3">
              <p className="text-sm font-extrabold text-ink">{dict.order.whatsappStepTitle}</p>
              <a
                href={whatsappLink(
                  result.settings.whatsappNumber,
                  fmt(dict.order.whatsappMessageConfirm, {
                    number: result.order.number,
                    amount: formatMoney(result.order.total, locale),
                  }),
                )}
                target="_blank"
                rel="noreferrer"
                className="glare-btn inline-flex items-center justify-center gap-1.5 rounded-full bg-[#167D42] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#126635]"
              >
                <span>{dict.order.whatsappCta}</span>
                <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span>
              </a>
            </div>
          )}

          {result.order.status === "awaiting_payment" && (
            <div className="rounded-2xl border border-pine/30 bg-pine/10 p-4 space-y-2.5 text-sm">
              <p className="font-extrabold text-ink">{dict.order.instapayTitle}</p>
              <p className="text-xs text-ink-muted font-medium" dir="ltr">
                {result.settings.instapayHandle} ({result.settings.instapayAccountName})
              </p>
              <a
                href={whatsappLink(
                  result.settings.whatsappNumber,
                  fmt(dict.order.whatsappMessageInstapay, {
                    number: result.order.number,
                    amount: formatMoney(result.order.total, locale),
                  }),
                )}
                target="_blank"
                rel="noreferrer"
                className="glare-btn inline-flex items-center justify-center gap-1.5 rounded-full bg-[#167D42] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#126635]"
              >
                <span>{dict.order.instapayCta}</span>
                <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span>
              </a>
            </div>
          )}

          <ul className="divide-y divide-line text-sm border-t border-line pt-4">
            {result.order.items.map((item) => (
              <li key={item.id} className="py-3 flex items-start justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {item.kind === "gift" && (
                      <span className="rounded-full bg-ochre/20 px-2 py-0.5 text-[10px] font-extrabold text-ochre-dark">
                        {dict.order.gift}
                      </span>
                    )}
                    <span className="font-bold text-ink" dir="ltr">
                      {item.quantity}× {item.name}
                      {item.variantName && item.kind !== "gift" ? ` — ${item.variantName}` : ""}
                    </span>
                  </div>
                  {item.components && item.components.length > 0 && (
                    <p className="text-xs text-ink-muted rtl:text-right" dir="ltr">
                      {item.components.map((c) => `${c.slotLabel}: ${c.variantName}`).join(" · ")}
                    </p>
                  )}
                </div>
                <span className="font-bold text-ink shrink-0">
                  {item.kind === "gift" ? dict.common.free : formatMoney(item.lineTotal, locale)}
                </span>
              </li>
            ))}
          </ul>

          <div className="flex justify-between border-t border-line pt-4 text-base font-extrabold text-ink">
            <span>{dict.cart.total}</span>
            <span>{formatMoney(result.order.total, locale)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
