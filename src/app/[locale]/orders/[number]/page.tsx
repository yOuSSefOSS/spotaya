import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PurchaseTracker } from "@/components/AnalyticsPixels";
import { CopyButton, CopyReceiptLinkButton } from "@/components/CopyButton";
import { OrderStatusStepper } from "@/components/OrderStatusStepper";
import { isLocale, type Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { getStoreSettings } from "@/lib/catalog";
import { formatDate, formatMoney, whatsappLink } from "@/lib/format";
import { getOrderByNumberAndToken } from "@/lib/orders";
import { getSiteUrl } from "@/lib/site";
import {
  buildOrderTemplateVars,
  isSurpriseGiftOrderItem,
  renderWhatsAppTemplate,
} from "@/lib/whatsapp-templates";

export async function generateMetadata(props: {
  params: Promise<{ locale: string; number: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const resolved: Locale = isLocale(locale) ? locale : "en";
  const dict = getDictionary(resolved);
  return {
    title: dict.order.thanks,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default async function OrderConfirmationPage(
  props: PageProps<"/[locale]/orders/[number]">,
) {
  const { locale, number } = await props.params;
  if (!isLocale(locale)) notFound();

  const sp = await props.searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const dict = getDictionary(locale);

  let decodedNumber = "";
  try {
    decodedNumber = decodeURIComponent(number);
  } catch {
    decodedNumber = "";
  }

  const [order, settings] = await Promise.all([
    decodedNumber ? getOrderByNumberAndToken(decodedNumber, token) : Promise.resolve(null),
    getStoreSettings(),
  ]);

  if (!order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-extrabold text-ink">{dict.order.notFound}</h1>
        <Link
          href={`/${locale}/track`}
          className="glare-btn inline-flex min-h-[46px] items-center rounded-full bg-pine px-7 py-3 text-sm font-bold text-white"
        >
          {dict.nav.track}
        </Link>
      </div>
    );
  }

  const totalFormatted = formatMoney(order.total, locale);
  const codMaxFormatted = formatMoney(order.codDirectMaxSnapshot, locale);
  const receiptUrl = `${getSiteUrl()}/${locale}/orders/${encodeURIComponent(order.number)}?token=${encodeURIComponent(order.accessToken)}`;
  const templateVars = buildOrderTemplateVars(order, settings, locale, {
    receiptUrl,
    hideSurpriseGameName: true,
  });

  const confirmTemplate =
    (locale === "ar"
      ? settings.whatsappCustomerCodConfirmAr
      : settings.whatsappCustomerCodConfirmEn)?.trim() ||
    fmt(dict.order.whatsappMessageConfirm, {
      number: order.number,
      amount: totalFormatted,
    });
  const instapayTemplate =
    (locale === "ar"
      ? settings.whatsappCustomerInstapayAr
      : settings.whatsappCustomerInstapayEn)?.trim() ||
    fmt(dict.order.whatsappMessageInstapay, {
      number: order.number,
      amount: totalFormatted,
    });

  const whatsappConfirmMsg = renderWhatsAppTemplate(confirmTemplate, templateVars);
  const whatsappInstapayMsg = renderWhatsAppTemplate(instapayTemplate, templateVars);

  const statusTone =
    order.status === "pending_whatsapp" || order.status === "awaiting_payment"
      ? "border border-ochre/35 bg-ochre/15 text-ochre-dark"
      : order.status === "cancelled" || order.status === "returned"
        ? "border border-red-500/35 bg-red-500/15 text-red-600 dark:text-red-300"
        : "border border-pine/30 bg-pine/15 text-pine-text";

  const remainingCod =
    order.paymentMethod === "cod" && order.paymentStatus === "deposit_paid" && order.depositAmount
      ? Math.max(0, order.total - order.depositAmount)
      : null;

  const numItems = order.items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-8 sm:py-14 space-y-6">
      <PurchaseTracker orderNumber={order.number} total={order.total} numItems={numItems} />

      {/* Header */}
      <div className="surface-card rounded-3xl p-5 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-3.5 py-1 text-xs font-extrabold ${statusTone}`}>
              {dict.order.statuses[order.status]}
            </span>
            <span className="rounded-full border border-line bg-canvas px-3 py-1 text-xs font-bold text-ink-muted">
              {dict.order.paymentStatuses[order.paymentStatus]}
            </span>
          </div>
          <span className="text-xs text-ink-muted">
            {fmt(dict.track.placedOn, { date: formatDate(order.createdAt, locale) })}
          </span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
          {dict.order.thanks}
        </h1>

        <div className="flex flex-wrap items-center gap-2.5 text-sm text-ink-muted">
          <span>{dict.order.number}:</span>
          <code className="rounded-xl border border-line bg-canvas px-3 py-1 font-extrabold text-ink" dir="ltr">
            {order.number}
          </code>
          <CopyButton
            text={order.number}
            label={dict.common.copy}
            copiedLabel={dict.common.copied}
          />
          <CopyReceiptLinkButton
            label={dict.common.copyLink}
            copiedLabel={dict.common.copiedLink}
          />
        </div>
        <p className="text-xs text-ink-muted">{dict.order.keepLink}</p>

        <OrderStatusStepper status={order.status} locale={locale} />
      </div>

      {/* Courier Tracking Card when available */}
      {(order.trackingNumber || order.courierName) && (
        <div className="rounded-3xl border border-pine/30 bg-pine/10 p-5 flex flex-wrap items-center justify-between gap-3 text-sm">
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

      {/* Contextual Action Card: COD > codDirectMax WhatsApp Confirmation */}
      {order.status === "pending_whatsapp" && (
        <div className="rounded-3xl border-2 border-ochre bg-ochre/12 p-5 sm:p-8 space-y-4 shadow-lg shadow-ochre/10">
          <h2 className="text-xl font-extrabold text-ink">{dict.order.whatsappStepTitle}</h2>
          <p className="text-sm sm:text-base text-ink/90 leading-relaxed">
            {fmt(dict.order.whatsappStepBody, { amount: codMaxFormatted })}
          </p>
          <a
            href={whatsappLink(settings.whatsappNumber, whatsappConfirmMsg)}
            target="_blank"
            rel="noreferrer"
            className="glare-btn inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#167D42] px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#167D42]/30 hover:bg-[#126635]"
          >
            <span>{dict.order.whatsappCta}</span>
            <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span>
          </a>
        </div>
      )}

      {/* Contextual Action Card: InstaPay Transfer Instructions */}
      {order.status === "awaiting_payment" && (
        <div className="rounded-3xl border-2 border-pine bg-pine/10 p-5 sm:p-8 space-y-4">
          <h2 className="text-xl font-extrabold text-ink">{dict.order.instapayTitle}</h2>
          <p className="text-sm sm:text-base text-ink/90 leading-relaxed">
            {fmt(dict.order.instapayBody, { amount: totalFormatted })}
          </p>

          <div className="rounded-2xl border border-line bg-surface p-4 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-ink-muted">{dict.order.instapayAddress}</p>
                <p className="font-extrabold text-ink" dir="ltr">
                  {settings.instapayHandle}
                </p>
              </div>
              <CopyButton
                text={settings.instapayHandle}
                label={dict.common.copy}
                copiedLabel={dict.common.copied}
              />
            </div>
            <div className="border-t border-line pt-2.5">
              <p className="text-xs text-ink-muted">{dict.order.instapayName}</p>
              <p className="font-bold text-ink">{settings.instapayAccountName}</p>
            </div>
            <p className="border-t border-line pt-2.5 text-xs font-bold text-pine-text">
              {fmt(dict.order.instapayRef, { number: order.number })}
            </p>
          </div>

          <a
            href={whatsappLink(settings.whatsappNumber, whatsappInstapayMsg)}
            target="_blank"
            rel="noreferrer"
            className="glare-btn inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#167D42] px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#167D42]/30 hover:bg-[#126635]"
          >
            <span>{dict.order.instapayCta}</span>
            <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span>
          </a>
        </div>
      )}

      {/* Direct COD <= codDirectMax Confirmation Card */}
      {order.status === "new" && (
        <div className="rounded-3xl border border-pine/30 bg-pine/10 p-5 sm:p-6 space-y-2">
          <h2 className="text-lg font-extrabold text-pine-text">{dict.order.codTitle}</h2>
          <p className="text-sm text-ink/90">
            {fmt(dict.order.codBody, { amount: totalFormatted })}
          </p>
        </div>
      )}

      {/* Order Details */}
      <div className="surface-card rounded-3xl p-5 sm:p-8 space-y-6">
        <div className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">
            {dict.order.items}
          </h2>
          <ul className="divide-y divide-line text-sm">
            {order.items.map((item) => {
              const isSurprise = isSurpriseGiftOrderItem(item);
              const displayName = isSurprise ? dict.gifts.surpriseGiftLabel : item.name;
              return (
                <li key={item.id} className="py-3 first:pt-0 space-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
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
                    <span className="font-extrabold text-ink shrink-0">
                      {item.kind === "gift" ? dict.common.free : formatMoney(item.lineTotal, locale)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Totals using historical snapshot thresholds/percentages */}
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
            <span>{totalFormatted}</span>
          </div>
          {order.depositAmount !== null && order.depositAmount > 0 && (
            <div className="flex justify-between text-xs font-bold text-pine-text pt-1">
              <span>
                {order.paymentStatus === "deposit_paid"
                  ? dict.order.depositPaid
                  : dict.order.depositRequested}
              </span>
              <span>{formatMoney(order.depositAmount, locale)}</span>
            </div>
          )}
          {remainingCod !== null && (
            <div className="flex justify-between text-xs font-extrabold text-ink">
              <span>{dict.order.remainingCod}</span>
              <span>{formatMoney(remainingCod, locale)}</span>
            </div>
          )}
        </div>

        {/* Delivery & Payment info */}
        <div className="grid gap-4 sm:grid-cols-2 border-t border-line pt-5 text-sm">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink-muted">
              {dict.order.deliverTo}
            </p>
            <p className="font-bold text-ink">{order.customerName}</p>
            <p className="text-ink-muted" dir="ltr">
              {order.phone}
            </p>
            <p className="text-ink-muted">
              {order.address}, {order.city}, {order.governorateName}
            </p>
            {order.notes && <p className="text-xs text-ink-muted italic">{order.notes}</p>}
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

      <div className="text-center">
        <Link
          href={`/${locale}/shop`}
          className="inline-flex min-h-[46px] items-center rounded-full border border-line bg-surface px-7 py-3 text-sm font-bold text-ink hover:border-pine/50 hover:text-pine-text transition-colors"
        >
          {dict.cart.continue}
        </Link>
      </div>
    </div>
  );
}
