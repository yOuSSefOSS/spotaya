"use client";

import { useState } from "react";
import type { OrderItem, OrderStatus, PaymentMethod, PaymentStatus } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { formatDate, formatMoney, whatsappLink } from "@/lib/format";
import {
  buildOrderTemplateVars,
  isSurpriseGiftOrderItem,
  renderWhatsAppTemplate,
} from "@/lib/whatsapp-templates";
import { CopyButton } from "./CopyButton";
import { OrderStatusStepper } from "./OrderStatusStepper";

type TrackResponse = {
  order: {
    number: string;
    status: OrderStatus;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    requiresWhatsappConfirmation: boolean;
    customerName: string;
    phone?: string;
    governorateName: string;
    city: string;
    address: string;
    notes?: string | null;
    subtotal: number;
    autoDiscount: number;
    autoDiscountPercentSnapshot: number;
    autoDiscountThresholdSnapshot: number;
    codDirectMaxSnapshot: number;
    promoCode: string | null;
    promoDiscount: number;
    shippingFee: number;
    total: number;
    depositAmount: number | null;
    courierName: string | null;
    trackingNumber: string | null;
    createdAt: string;
    items: OrderItem[];
  };
  settings: {
    storeName?: string;
    whatsappNumber: string;
    instapayHandle: string;
    instapayAccountName: string;
    codDirectMax: number;
    whatsappCustomerCodConfirmAr?: string;
    whatsappCustomerCodConfirmEn?: string;
    whatsappCustomerInstapayAr?: string;
    whatsappCustomerInstapayEn?: string;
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
        if (res.status === 429) {
          setError(dict.checkout.errors.generic);
        } else {
          setError(dict.track.notFound);
        }
        return;
      }
      setResult((await res.json()) as TrackResponse);
    } catch {
      setError(dict.checkout.errors.generic);
    } finally {
      setLoading(false);
    }
  };

  const order = result?.order;
  const remainingCod =
    order && order.paymentMethod === "cod" && order.paymentStatus === "deposit_paid" && order.depositAmount
      ? Math.max(0, order.total - order.depositAmount)
      : null;

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit} className="surface-card rounded-3xl p-5 sm:p-8 space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="trackNumber" className="block text-xs font-bold text-ink">
              {dict.track.number}
            </label>
            <input
              id="trackNumber"
              type="text"
              dir="ltr"
              placeholder="SPT-2612-K7M4P9"
              value={number}
              onChange={(e) => setNumber(e.target.value.toUpperCase())}
              required
              className="w-full min-h-[46px] rounded-2xl border border-line bg-canvas px-4 py-3 text-base sm:text-sm font-bold uppercase tracking-wider text-ink placeholder:text-ink-muted/60 focus:border-pine focus:bg-surface focus:ring-2 focus:ring-pine/20 focus:outline-none transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="trackPhone" className="block text-xs font-bold text-ink">
              {dict.track.phone}
            </label>
            <input
              id="trackPhone"
              type="tel"
              inputMode="tel"
              dir="ltr"
              placeholder={dict.checkout.phoneHint}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              className="w-full min-h-[46px] rounded-2xl border border-line bg-canvas px-4 py-3 text-base sm:text-sm text-ink placeholder:text-ink-muted/60 focus:border-pine focus:bg-surface focus:ring-2 focus:ring-pine/20 focus:outline-none transition-all"
            />
          </div>
        </div>

        {error && <p className="text-sm font-semibold text-red-500">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="glare-btn w-full sm:w-auto min-h-[48px] rounded-full bg-ochre px-8 py-3 text-sm font-extrabold text-[#0b130f] shadow-lg shadow-ochre/20 hover:bg-ochre-hover disabled:opacity-60"
        >
          {loading ? dict.common.loading : dict.track.submit}
        </button>
      </form>

      {result && order && (
        <div className="surface-card rounded-3xl p-5 sm:p-8 space-y-6">
          {/* Header & Status Pills */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-ink-muted">{dict.order.number}</p>
              <p className="text-xl font-extrabold text-ink">
                <span dir="ltr">{order.number}</span>
              </p>
              <p className="text-xs text-ink-muted mt-0.5">
                {fmt(dict.track.placedOn, { date: formatDate(order.createdAt, locale) })}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-pine/30 bg-pine/15 px-3.5 py-1.5 text-xs font-extrabold text-pine-text">
                {dict.order.statuses[order.status]}
              </span>
              <span className="rounded-full border border-ochre/35 bg-ochre/15 px-3.5 py-1.5 text-xs font-extrabold text-ochre-dark">
                {dict.order.paymentStatuses[order.paymentStatus]}
              </span>
            </div>
          </div>

          {/* Visual Order Progress Stepper */}
          <OrderStatusStepper status={order.status} locale={locale} />

          {/* Courier & Tracking Info */}
          {(order.trackingNumber || order.courierName) && (
            <div className="rounded-2xl border border-pine/30 bg-pine/10 p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
              <div className="space-y-0.5">
                {order.courierName && (
                  <p className="text-xs font-bold text-pine-text">
                    {dict.order.courier}: <span className="text-ink">{order.courierName}</span>
                  </p>
                )}
                {order.trackingNumber && (
                  <p className="text-xs text-ink-muted">
                    {dict.order.tracking}:{" "}
                    <code className="font-extrabold text-ink" dir="ltr">
                      {order.trackingNumber}
                    </code>
                  </p>
                )}
              </div>
              {order.trackingNumber && (
                <CopyButton
                  text={order.trackingNumber}
                  label={dict.common.copy}
                  copiedLabel={dict.common.copied}
                />
              )}
            </div>
          )}

          {/* Deposit info when requested or paid */}
          {order.depositAmount !== null && order.depositAmount > 0 && (
            <div className="rounded-2xl border border-line bg-canvas p-4 space-y-1 text-xs sm:text-sm">
              <div className="flex justify-between">
                <span className="text-ink-muted font-semibold">
                  {order.paymentStatus === "deposit_paid"
                    ? dict.order.depositPaid
                    : dict.order.depositRequested}
                </span>
                <span className="font-extrabold text-pine-text">
                  {formatMoney(order.depositAmount, locale)}
                </span>
              </div>
              {remainingCod !== null && (
                <div className="flex justify-between">
                  <span className="text-ink-muted font-semibold">{dict.order.remainingCod}</span>
                  <span className="font-extrabold text-ink">{formatMoney(remainingCod, locale)}</span>
                </div>
              )}
            </div>
          )}

          {/* Actionable WhatsApp / InstaPay Cards */}
          {order.status === "pending_whatsapp" && (() => {
            const template =
              (locale === "ar"
                ? result.settings.whatsappCustomerCodConfirmAr
                : result.settings.whatsappCustomerCodConfirmEn)?.trim() ||
              fmt(dict.order.whatsappMessageConfirm, {
                number: order.number,
                amount: formatMoney(order.total, locale),
              });
            const msg = renderWhatsAppTemplate(
              template,
              buildOrderTemplateVars(
                order,
                {
                  storeName: result.settings.storeName || "spotaya",
                  instapayHandle: result.settings.instapayHandle,
                  instapayAccountName: result.settings.instapayAccountName,
                },
                locale,
                { hideSurpriseGameName: true },
              ),
            );
            return (
              <div className="rounded-2xl border border-ochre/45 bg-ochre/12 p-4 space-y-3">
                <p className="text-sm font-extrabold text-ink">{dict.order.whatsappStepTitle}</p>
                <a
                  href={whatsappLink(result.settings.whatsappNumber, msg)}
                  target="_blank"
                  rel="noreferrer"
                  className="glare-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#167D42] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#126635]"
                >
                  <span>{dict.order.whatsappCta}</span>
                  <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span>
                </a>
              </div>
            );
          })()}

          {order.status === "awaiting_payment" && (() => {
            const template =
              (locale === "ar"
                ? result.settings.whatsappCustomerInstapayAr
                : result.settings.whatsappCustomerInstapayEn)?.trim() ||
              fmt(dict.order.whatsappMessageInstapay, {
                number: order.number,
                amount: formatMoney(order.total, locale),
              });
            const msg = renderWhatsAppTemplate(
              template,
              buildOrderTemplateVars(
                order,
                {
                  storeName: result.settings.storeName || "spotaya",
                  instapayHandle: result.settings.instapayHandle,
                  instapayAccountName: result.settings.instapayAccountName,
                },
                locale,
                { hideSurpriseGameName: true },
              ),
            );
            return (
              <div className="rounded-2xl border border-pine/30 bg-pine/10 p-4 space-y-2.5 text-sm">
                <p className="font-extrabold text-ink">{dict.order.instapayTitle}</p>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-ink-muted font-medium">
                    <span dir="ltr">
                      {result.settings.instapayHandle} ({result.settings.instapayAccountName})
                    </span>
                  </p>
                  <CopyButton
                    text={result.settings.instapayHandle}
                    label={dict.common.copy}
                    copiedLabel={dict.common.copied}
                  />
                </div>
                <a
                  href={whatsappLink(result.settings.whatsappNumber, msg)}
                  target="_blank"
                  rel="noreferrer"
                  className="glare-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#167D42] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#126635]"
                >
                  <span>{dict.order.instapayCta}</span>
                  <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span>
                </a>
              </div>
            );
          })()}

          {/* Items */}
          <ul className="divide-y divide-line text-sm border-t border-line pt-4">
            {order.items.map((item) => {
              const isSurprise = isSurpriseGiftOrderItem(item);
              const displayName = isSurprise ? dict.gifts.surpriseGiftLabel : item.name;
              return (
                <li key={item.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {item.kind === "gift" && (
                        <span className="rounded-full bg-ochre/20 px-2 py-0.5 text-[10px] font-extrabold text-ochre-dark">
                          {dict.order.gift}
                        </span>
                      )}
                      <span className="font-bold text-ink" dir={isSurprise ? undefined : "ltr"}>
                        {item.kind === "gift" ? displayName : `${item.quantity}× ${displayName}`}
                        {item.variantName && item.kind !== "gift" ? ` — ${item.variantName}` : ""}
                      </span>
                    </div>
                    {item.components && item.components.length > 0 && (
                      <p className="text-xs text-ink-muted">
                        {item.components
                          .map(
                            (c) =>
                              `${locale === "ar" && c.slotLabelAr ? c.slotLabelAr : c.slotLabel}: ${c.productName} (${c.variantName})`,
                          )
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                  <span className="font-bold text-ink shrink-0">
                    {item.kind === "gift" ? dict.common.free : formatMoney(item.lineTotal, locale)}
                  </span>
                </li>
              );
            })}
          </ul>

          {/* Full Breakdown */}
          <div className="space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex justify-between text-ink-muted">
              <span>{dict.cart.subtotal}</span>
              <span className="font-bold text-ink">{formatMoney(order.subtotal, locale)}</span>
            </div>
            {order.autoDiscount > 0 && (
              <div className="flex justify-between text-pine-text">
                <span>
                  {fmt(dict.cart.autoDiscount, {
                    percent: order.autoDiscountPercentSnapshot,
                    threshold: formatMoney(order.autoDiscountThresholdSnapshot, locale),
                  })}
                </span>
                <span className="font-bold">−{formatMoney(order.autoDiscount, locale)}</span>
              </div>
            )}
            {order.promoDiscount > 0 && order.promoCode && (
              <div className="flex justify-between text-pine-text">
                <span>{fmt(dict.cart.promoDiscount, { code: order.promoCode })}</span>
                <span className="font-bold">−{formatMoney(order.promoDiscount, locale)}</span>
              </div>
            )}
            <div className="flex justify-between text-ink-muted">
              <span>{dict.cart.shipping}</span>
              <span className={`font-bold ${order.shippingFee === 0 ? "text-pine-text" : "text-ink"}`}>
                {order.shippingFee === 0 ? dict.common.free : formatMoney(order.shippingFee, locale)}
              </span>
            </div>
            <div className="flex justify-between border-t border-line pt-3 text-base font-extrabold text-ink">
              <span>{dict.cart.total}</span>
              <span>{formatMoney(order.total, locale)}</span>
            </div>
          </div>

          {/* Delivery & Payment Block */}
          <div className="grid gap-4 sm:grid-cols-2 border-t border-line pt-4 text-sm">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink-muted">
                {dict.order.deliverTo}
              </p>
              <p className="font-bold text-ink">{order.customerName}</p>
              <p className="text-ink-muted">
                {order.address}, {order.city}, {order.governorateName}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink-muted">
                {dict.order.paymentMethod}
              </p>
              <p className="font-bold text-ink">
                {order.paymentMethod === "instapay" ? dict.checkout.instapay : dict.checkout.cod}
              </p>
              <p className="text-xs text-ink-muted">{dict.order.paymentStatuses[order.paymentStatus]}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
