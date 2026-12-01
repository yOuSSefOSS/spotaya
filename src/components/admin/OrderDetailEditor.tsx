"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PAYMENT_STATUSES, type OrderStatus, type PaymentStatus } from "@/db/schema";
import type { OrderWithItems } from "@/lib/orders";

const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  new: ["confirmed", "shipped", "cancelled"],
  pending_whatsapp: ["confirmed", "cancelled"],
  awaiting_payment: ["confirmed", "cancelled"],
  confirmed: ["shipped", "delivered", "cancelled"],
  shipped: ["delivered", "returned", "cancelled"],
  delivered: ["returned"],
  cancelled: ["new", "pending_whatsapp", "awaiting_payment", "confirmed"],
  returned: [],
};

const COURIER_PRESETS = ["", "Bosta", "Mylerz", "Aramex", "Own Courier"] as const;

export function OrderDetailEditor({ order }: { order: OrderWithItems }) {
  const router = useRouter();
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(order.paymentStatus);
  const [depositAmount, setDepositAmount] = useState<string>(
    order.depositAmount !== null && order.depositAmount !== undefined ? String(order.depositAmount) : "",
  );
  const [instapayReference, setInstapayReference] = useState(order.instapayReference ?? "");
  const initialCourier = order.courierName ?? "";
  const isInitialPreset = (COURIER_PRESETS as readonly string[]).includes(initialCourier);
  const [courierSelect, setCourierSelect] = useState<string>(isInitialPreset ? initialCourier : "Other");
  const [customCourier, setCustomCourier] = useState<string>(isInitialPreset ? "" : initialCourier);
  const courierName = courierSelect === "Other" ? customCourier : courierSelect;
  const [trackingNumber, setTrackingNumber] = useState(order.trackingNumber ?? "");
  const [adminNotes, setAdminNotes] = useState(order.adminNotes ?? "");
  const [restockReturned, setRestockReturned] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const validStatusOptions: OrderStatus[] = [
    order.status,
    ...ALLOWED_TRANSITIONS[order.status].filter((s) => s !== order.status),
  ];

  const submitPatch = async (payload: Record<string, unknown>, successText = "Order updated.") => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: data.error || "Could not update order" });
        return;
      }
      if (data.order) {
        setStatus(data.order.status);
        setPaymentStatus(data.order.paymentStatus);
      }
      setFeedback({ ok: true, text: successText });
      router.refresh();
    } catch {
      setFeedback({ ok: false, text: "Network error" });
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitPatch({
      status,
      paymentStatus,
      depositAmount: depositAmount.trim() === "" ? null : Math.max(0, Math.round(Number(depositAmount))),
      instapayReference: instapayReference.trim() || null,
      courierName: courierName.trim() || null,
      trackingNumber: trackingNumber.trim() || null,
      adminNotes: adminNotes.trim() || null,
      ...(status === "returned" && order.status !== "returned" ? { restockReturned } : {}),
    });
  };

  const fieldCls =
    "w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm font-semibold text-ink focus:border-pine focus:bg-surface focus:outline-none";

  const canConfirm = ALLOWED_TRANSITIONS[order.status].includes("confirmed");
  const canShip = ALLOWED_TRANSITIONS[order.status].includes("shipped");
  const canDeliver = ALLOWED_TRANSITIONS[order.status].includes("delivered");
  const canCancel = ALLOWED_TRANSITIONS[order.status].includes("cancelled");

  return (
    <div className="space-y-4">
      {/* 1-Click Quick Status Actions */}
      {(canConfirm || canShip || canDeliver || canCancel) && (
        <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-3">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
            1-Click Actions
          </p>
          <div className="flex flex-wrap gap-2">
            {canConfirm && (
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void submitPatch(
                    {
                      status: "confirmed",
                      ...(order.paymentMethod === "instapay" ? { paymentStatus: "paid" } : {}),
                    },
                    "Order confirmed.",
                  )
                }
                className="rounded-full bg-pine px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-pine-dark disabled:opacity-50"
              >
                ✓ Confirm Order
              </button>
            )}
            {canShip && (
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void submitPatch(
                    {
                      status: "shipped",
                      courierName: courierName.trim() || order.courierName || null,
                      trackingNumber: trackingNumber.trim() || order.trackingNumber || null,
                    },
                    "Marked as shipped.",
                  )
                }
                className="rounded-full bg-ochre px-4 py-2 text-xs font-extrabold text-[#0b130f] shadow-sm hover:bg-ochre-hover disabled:opacity-50"
              >
                🚚 Mark Shipped
              </button>
            )}
            {canDeliver && (
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void submitPatch({ status: "delivered", paymentStatus: "paid" }, "Marked as delivered & paid.")
                }
                className="rounded-full bg-pine px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-pine-dark disabled:opacity-50"
              >
                ✓ Delivered & Paid
              </button>
            )}
            {canCancel && (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  if (!window.confirm("Cancel this order and restore variant stock & promo usage?")) return;
                  void submitPatch({ status: "cancelled" }, "Order cancelled and stock restored.");
                }}
                className="rounded-full border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-bold text-red-500 hover:bg-red-500/20 disabled:opacity-50"
              >
                Cancel & Restock
              </button>
            )}
          </div>
        </div>
      )}

      {/* Detailed Editor Form */}
      <form onSubmit={handleSave} className="surface-card rounded-3xl p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-extrabold text-ink">Manage Order</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-ink-muted">Order Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)} className={fieldCls}>
              {validStatusOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-ink-muted">Payment Status</label>
            <select
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
              className={fieldCls}
            >
              {PAYMENT_STATUSES.map((ps) => (
                <option key={ps} value={ps}>
                  {ps}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Optional restock toggle when transitioning to "returned" */}
        {status === "returned" && order.status !== "returned" && (
          <label className="flex items-center gap-2.5 rounded-2xl border border-ochre/40 bg-ochre/12 px-3.5 py-2.5 text-xs font-bold text-ink">
            <input
              type="checkbox"
              checked={restockReturned}
              onChange={(e) => setRestockReturned(e.target.checked)}
              className="h-4 w-4 accent-pine"
            />
            <span>Restock returned items back into inventory</span>
          </label>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-ink-muted">Deposit Amount (EGP)</label>
            <input
              type="number"
              min={0}
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
              placeholder="Optional deposit"
              className={fieldCls}
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-ink-muted">InstaPay Reference</label>
            <input
              type="text"
              value={instapayReference}
              onChange={(e) => setInstapayReference(e.target.value)}
              placeholder="Transfer ref / last 4 digits"
              className={fieldCls}
            />
          </div>
        </div>

        {/* Courier & Tracking Number */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-ink-muted">Courier</label>
            <select
              value={courierSelect}
              onChange={(e) => setCourierSelect(e.target.value)}
              className={fieldCls}
            >
              {COURIER_PRESETS.map((c) => (
                <option key={c || "none"} value={c}>
                  {c || "Select courier…"}
                </option>
              ))}
              <option value="Other">Other (custom)</option>
            </select>
            {courierSelect === "Other" && (
              <input
                type="text"
                value={customCourier}
                onChange={(e) => setCustomCourier(e.target.value)}
                placeholder="Enter courier name…"
                className={fieldCls}
              />
            )}
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-ink-muted">Tracking Number</label>
            <input
              type="text"
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              placeholder="Bosta / Mylerz AWB"
              className={fieldCls}
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-bold text-ink-muted">Internal Admin Notes</label>
          <textarea
            rows={3}
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            placeholder="Courier info, WhatsApp agreement, deposit note…"
            className={fieldCls}
          />
        </div>

        <p className="text-[11px] text-ink-muted">
          Cancelling automatically restores variant stock and releases any used promo code slot.
        </p>

        {feedback && (
          <p className={`text-xs font-bold ${feedback.ok ? "text-pine-text" : "text-red-500"}`}>
            {feedback.text}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="glare-btn rounded-full bg-pine px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save Changes"}
        </button>
      </form>
    </div>
  );
}
