import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PrintSlipButton } from "@/components/admin/PrintSlipButton";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getStoreSettings } from "@/lib/catalog";
import { formatDate, formatMoney } from "@/lib/format";
import { getOrderById } from "@/lib/orders";
import { isSurpriseGiftOrderItem } from "@/lib/whatsapp-templates";

export default async function AdminOrderPackingSlipPage(
  props: PageProps<"/admin/orders/[id]/packing-slip">,
) {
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

  const depositPaid =
    order.paymentStatus === "deposit_paid" && order.depositAmount && order.depositAmount > 0
      ? order.depositAmount
      : 0;
  const depositRequested =
    order.paymentStatus === "deposit_requested" && order.depositAmount && order.depositAmount > 0
      ? order.depositAmount
      : 0;
  const netCodToCollect =
    order.paymentMethod === "instapay" ||
    order.paymentStatus === "paid" ||
    order.paymentStatus === "refunded"
      ? 0
      : Math.max(0, order.total - depositPaid);

  const codCollectionLabel =
    netCodToCollect > 0
      ? formatMoney(netCodToCollect, "en")
      : order.paymentStatus === "refunded"
        ? "REFUNDED (EGP 0)"
        : order.paymentStatus === "paid"
          ? "PAID (EGP 0)"
          : "UNPAID INSTAPAY (HOLD)";

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/admin/orders/${order.id}`}
          className="text-xs font-bold text-ink-muted hover:text-pine-text"
        >
          ← Back to order {order.number}
        </Link>
        <PrintSlipButton />
      </div>

      {/* Staff-only internal note (visible on screen for packers, hidden when printing parcel slip) */}
      {order.adminNotes && (
        <div className="no-print rounded-2xl border border-ochre/45 bg-ochre/12 px-4 py-3 text-xs text-ink">
          <strong className="text-ochre-dark">Internal Staff Note (not printed):</strong>{" "}
          {order.adminNotes}
        </div>
      )}

      <article className="rounded-3xl border border-line bg-white text-[#111827] p-6 sm:p-8 shadow-sm space-y-6 print:border-0 print:shadow-none print:p-0 print:rounded-none">
        {/* Header */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-black/15 pb-5">
          <div className="space-y-1.5">
            <Image
              src="/images/spotaya-logo-sm.png"
              alt="spotaya"
              width={420}
              height={120}
              loading="eager"
              className="h-9 w-auto"
            />
            <p className="text-[11px] font-semibold text-black/60">
              Packing Slip &amp; Dispatch Sheet · WhatsApp: +{settings.whatsappNumber}
            </p>
          </div>
          <div className="text-end space-y-0.5">
            <p className="text-xs font-bold uppercase tracking-widest text-black/50">Order Number</p>
            <p className="text-2xl font-extrabold tracking-tight text-black">{order.number}</p>
            <p className="text-xs text-black/65">
              {formatDate(order.createdAt, "en")} · Source: {order.source.toUpperCase()}
            </p>
          </div>
        </header>

        {/* Customer + Collection Grid */}
        <div className="grid gap-4 sm:grid-cols-2">
          <section className="rounded-2xl border border-black/15 p-4 space-y-1.5 text-xs">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-black/55">
              Deliver To
            </p>
            <p className="text-base font-extrabold text-black">{order.customerName}</p>
            <p className="font-bold text-black">
              Phone: {order.phone}
              {order.altPhone ? ` · Alt: ${order.altPhone}` : ""}
            </p>
            <p className="text-black/85 leading-relaxed">
              {order.address}, {order.city}, {order.governorateName} ({order.governorateCode})
            </p>
            {order.notes && (
              <p className="mt-2 rounded-lg bg-black/5 p-2 text-[11px] text-black/80">
                <strong>Customer Notes:</strong> {order.notes}
              </p>
            )}
          </section>

          <section className="rounded-2xl border-2 border-black/25 p-4 space-y-2 text-xs">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-black/55">
              Collection &amp; Courier
            </p>
            <div className="flex items-center justify-between">
              <span className="text-black/70">Payment Method</span>
              <span className="font-extrabold uppercase text-black">{order.paymentMethod}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-black/70">Payment Status</span>
              <span className="font-bold uppercase text-black">{order.paymentStatus}</span>
            </div>
            {depositPaid > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-black/70">Deposit Paid</span>
                <span className="font-bold text-black">−{formatMoney(depositPaid, "en")}</span>
              </div>
            )}
            {depositRequested > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-black/70">Deposit Requested (Pending)</span>
                <span className="font-bold text-black">{formatMoney(depositRequested, "en")}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 border-t border-black/15 pt-2">
              <span className="font-extrabold text-black shrink-0">COD To Collect</span>
              <span className="text-base font-extrabold text-black text-end leading-tight">
                {codCollectionLabel}
              </span>
            </div>
            {(order.courierName || order.trackingNumber) && (
              <div className="border-t border-black/10 pt-2 text-[11px] text-black/75">
                Courier: <strong>{order.courierName || "—"}</strong>
                {order.trackingNumber ? ` · AWB: ${order.trackingNumber}` : ""}
              </div>
            )}
          </section>
        </div>

        {/* Packing Checklist */}
        <section className="space-y-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-black/60">
            Items Packing Checklist
          </h2>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b-2 border-black/20 text-black/65">
                <th className="py-2 text-start w-8">Pack</th>
                <th className="py-2 text-start w-12">Qty</th>
                <th className="py-2 text-start">Item &amp; Colorway Details</th>
                <th className="py-2 text-end w-24">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10">
              {order.items.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="py-2.5">
                    <span className="inline-block h-4 w-4 rounded border-2 border-black/45" />
                  </td>
                  <td className="py-2.5 font-extrabold text-sm">{item.quantity}×</td>
                  <td className="py-2.5 space-y-1">
                    <p className="font-bold text-black">
                      {item.kind === "gift" ? "[FREE GIFT] " : ""}
                      {item.name}
                      {item.variantName && item.kind !== "gift" ? ` — ${item.variantName}` : ""}
                      {isSurpriseGiftOrderItem(item) ? " (Surprise Pick)" : ""}
                    </p>
                    {item.components && item.components.length > 0 && (
                      <ul className="ps-4 list-disc text-[11px] text-black/75 space-y-0.5">
                        {item.components.map((c, idx) => (
                          <li key={idx}>
                            <strong>{c.slotLabel}:</strong> {c.productName} ({c.variantName})
                          </li>
                        ))}
                      </ul>
                    )}
                    {item.returnable && (
                      <p className="text-[10px] font-semibold text-black/55">
                        Eligible for {settings.returnWindowDays}-day return (chairs &amp; tables policy)
                      </p>
                    )}
                  </td>
                  <td className="py-2.5 text-end font-bold">
                    {item.kind === "gift" ? "FREE" : formatMoney(item.lineTotal, "en")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Financial Summary */}
        <footer className="flex flex-wrap items-end justify-between gap-4 border-t border-black/15 pt-4 text-xs">
          <div className="space-y-1 text-[11px] text-black/60 max-w-sm">
            <p className="font-bold text-black">Thank you for choosing {settings.storeName || "spotaya"}!</p>
            <p>
              Returns apply to chairs &amp; tables within {settings.returnWindowDays} days if unused.
              Need help? Message us on WhatsApp: +{settings.whatsappNumber}
            </p>
          </div>
          <div className="min-w-[200px] space-y-1">
            <div className="flex justify-between text-black/70">
              <span>Subtotal</span>
              <span>{formatMoney(order.subtotal, "en")}</span>
            </div>
            {order.autoDiscount > 0 && (
              <div className="flex justify-between text-black/75">
                <span>Auto Discount ({order.autoDiscountPercentSnapshot}%)</span>
                <span>−{formatMoney(order.autoDiscount, "en")}</span>
              </div>
            )}
            {order.promoDiscount > 0 && (
              <div className="flex justify-between text-black/75">
                <span>Promo ({order.promoCode})</span>
                <span>−{formatMoney(order.promoDiscount, "en")}</span>
              </div>
            )}
            <div className="flex justify-between text-black/70">
              <span>Shipping ({order.governorateName})</span>
              <span>{formatMoney(order.shippingFee, "en")}</span>
            </div>
            <div className="flex justify-between border-t border-black/20 pt-1.5 text-sm font-extrabold text-black">
              <span>Order Total</span>
              <span>{formatMoney(order.total, "en")}</span>
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}
