"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ORDER_STATUSES, PAYMENT_STATUSES, type OrderStatus, type PaymentStatus } from "@/db/schema";
import type { OrderWithItems } from "@/lib/orders";

export function OrderDetailEditor({ order }: { order: OrderWithItems }) {
  const router = useRouter();
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(order.paymentStatus);
  const [depositAmount, setDepositAmount] = useState<string>(
    order.depositAmount !== null && order.depositAmount !== undefined ? String(order.depositAmount) : "",
  );
  const [instapayReference, setInstapayReference] = useState(order.instapayReference ?? "");
  const [adminNotes, setAdminNotes] = useState(order.adminNotes ?? "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          paymentStatus,
          depositAmount: depositAmount.trim() === "" ? null : Math.max(0, Math.round(Number(depositAmount))),
          instapayReference: instapayReference.trim() || null,
          adminNotes: adminNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: data.error || "Could not update order" });
        return;
      }
      setFeedback({ ok: true, text: "Order updated." });
      router.refresh();
    } catch {
      setFeedback({ ok: false, text: "Network error" });
    } finally {
      setSaving(false);
    }
  };

  const fieldCls =
    "w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm font-semibold text-ink focus:border-pine focus:bg-surface focus:outline-none";

  return (
    <form onSubmit={handleSave} className="surface-card rounded-3xl p-5 sm:p-6 space-y-4">
      <h2 className="text-base font-extrabold text-ink">Manage Order</h2>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="block text-xs font-bold text-ink-muted">Order Status</label>
          <select value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)} className={fieldCls}>
            {ORDER_STATUSES.map((st) => (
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
        Changing status to <strong className="text-ink">cancelled</strong> automatically restores product variant stock.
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
  );
}
