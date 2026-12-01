import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { OrderDetailEditor } from "@/components/admin/OrderDetailEditor";
import { OrderWhatsAppComposer } from "@/components/admin/OrderWhatsAppComposer";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getStoreSettings } from "@/lib/catalog";
import { formatDate, formatMoney, whatsappLink } from "@/lib/format";
import { getOrderById } from "@/lib/orders";
import { getSiteUrl } from "@/lib/site";
import {
  buildOrderTemplateVars,
  getDefaultAdminWhatsAppPreset,
  isSurpriseGiftOrderItem,
  renderWhatsAppTemplate,
  selectAdminWhatsAppTemplate,
} from "@/lib/whatsapp-templates";

export default async function AdminOrderDetailPage(props: PageProps<"/admin/orders/[id]">) {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const { id } = await props.params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) notFound();

  const [order, settings] = await Promise.all([
    getOrderById(numId),
    getStoreSettings(undefined, { fresh: true }),
  ]);
  if (!order) notFound();

  const customerIntlPhone = `20${order.phone.replace(/^0/, "")}`;
  const orderLocale = order.locale === "ar" ? "ar" : "en";
  const receiptUrl = `${getSiteUrl()}/${orderLocale}/orders/${encodeURIComponent(order.number)}?token=${encodeURIComponent(order.accessToken)}`;

  const defaultTemplate = selectAdminWhatsAppTemplate(
    getDefaultAdminWhatsAppPreset(order),
    settings,
    orderLocale,
  );
  const customerWaMessage = renderWhatsAppTemplate(
    defaultTemplate,
    buildOrderTemplateVars(order, settings, orderLocale, {
      receiptUrl,
      hideSurpriseGameName: true,
    }),
  );
  const customerWaHref = whatsappLink(customerIntlPhone, customerWaMessage);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link href="/admin/orders" className="text-xs font-bold text-ink-muted hover:text-pine-text">
            ← Back to orders
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">{order.number}</h1>
            <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-bold uppercase text-ink-muted">
              {order.source}
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            Placed {formatDate(order.createdAt, "en")} · Locale: {order.locale.toUpperCase()}
            {order.utmSource
              ? ` · UTM: ${order.utmSource}${order.utmMedium ? ` / ${order.utmMedium}` : ""}${order.utmCampaign ? ` / ${order.utmCampaign}` : ""}`
              : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/admin/orders/${order.id}/packing-slip`}
            target="_blank"
            className="rounded-full border border-line bg-surface px-4 py-2.5 text-xs font-bold text-ink hover:border-pine/50 hover:text-pine-text transition-colors"
          >
            Print Packing Slip
          </Link>
          <a
            href={customerWaHref}
            target="_blank"
            rel="noreferrer"
            className="glare-btn rounded-full bg-[#167D42] px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-[#167D42]/25 hover:bg-[#126635]"
          >
            WhatsApp Customer ({orderLocale.toUpperCase()}) ↗
          </a>
        </div>
      </div>

      {order.requiresWhatsappConfirmation && (
        <div className="rounded-2xl border border-ochre/45 bg-ochre/12 px-4 py-3 text-xs font-bold text-ink">
          COD order above threshold (EGP {order.codDirectMaxSnapshot}) — confirm with customer on WhatsApp and decide whether to collect a deposit.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Items */}
          <div className="surface-card rounded-3xl p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-extrabold text-ink">Items</h2>
            <ul className="divide-y divide-line text-sm">
              {order.items.map((item) => {
                const isSurprise = isSurpriseGiftOrderItem(item);
                return (
                  <li key={item.id} className="py-3 first:pt-0 space-y-1">
                    <div className="flex justify-between gap-2">
                      <div>
                        <span className="font-bold text-ink">
                          {item.kind === "gift" ? "[FREE GIFT] " : `${item.quantity}× `}
                          {item.name}
                        </span>
                        {item.variantName && item.kind !== "gift" && (
                          <span className="text-ink-muted"> — {item.variantName}</span>
                        )}
                        {isSurprise && (
                          <span className="ms-2 rounded-full bg-ochre/20 px-2 py-0.5 text-[10px] font-bold text-ochre-dark">
                            Surprise Pick (pack this)
                          </span>
                        )}
                        {item.returnable && (
                          <span className="ms-2 rounded-full bg-pine/15 px-2 py-0.5 text-[10px] font-bold text-pine-text">
                            Returnable
                          </span>
                        )}
                      </div>
                      <span className="font-extrabold text-ink shrink-0">
                        {item.kind === "gift" ? "FREE" : formatMoney(item.lineTotal, "en")}
                      </span>
                    </div>
                    {item.components && item.components.length > 0 && (
                      <ul className="ps-4 text-xs text-ink-muted list-disc">
                        {item.components.map((c, idx) => (
                          <li key={idx}>
                            {c.slotLabel}: {c.productName} ({c.variantName})
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="space-y-1.5 border-t border-line pt-4 text-sm">
              <div className="flex justify-between text-ink-muted">
                <span>Subtotal</span>
                <span>{formatMoney(order.subtotal, "en")}</span>
              </div>
              {order.autoDiscount > 0 && (
                <div className="flex justify-between text-pine-text">
                  <span>
                    Auto Discount ({order.autoDiscountPercentSnapshot}% over EGP {order.autoDiscountThresholdSnapshot})
                  </span>
                  <span>−{formatMoney(order.autoDiscount, "en")}</span>
                </div>
              )}
              {order.promoDiscount > 0 && (
                <div className="flex justify-between text-pine-text">
                  <span>Promo ({order.promoCode})</span>
                  <span>−{formatMoney(order.promoDiscount, "en")}</span>
                </div>
              )}
              <div className="flex justify-between text-ink-muted">
                <span>Shipping ({order.governorateName})</span>
                <span>{formatMoney(order.shippingFee, "en")}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-2.5 text-base font-extrabold text-ink">
                <span>Total</span>
                <span>{formatMoney(order.total, "en")}</span>
              </div>
            </div>
          </div>

          {/* Customer & Shipping */}
          <div className="surface-card rounded-3xl p-5 sm:p-6 space-y-2 text-sm">
            <h2 className="text-base font-extrabold text-ink">Customer & Delivery</h2>
            <p className="font-bold text-ink">{order.customerName}</p>
            <p className="text-ink-muted">
              Phone: <strong className="text-ink">{order.phone}</strong>
              {order.altPhone ? ` · Alt: ${order.altPhone}` : ""}
            </p>
            {order.email && <p className="text-ink-muted">Email: {order.email}</p>}
            <p className="text-ink pt-1">
              {order.address}, {order.city}, {order.governorateName} ({order.governorateCode})
            </p>
            {order.notes && (
              <p className="rounded-xl border border-line bg-canvas p-3 text-xs text-ink-muted">
                <strong className="text-ink">Delivery notes:</strong> {order.notes}
              </p>
            )}
          </div>

          {/* Live WhatsApp Composer powered by Settings Templates */}
          <OrderWhatsAppComposer order={order} settings={settings} receiptUrl={receiptUrl} />
        </div>

        <div className="lg:col-span-5">
          <OrderDetailEditor order={order} />
        </div>
      </div>
    </div>
  );
}
