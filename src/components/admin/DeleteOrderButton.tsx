"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { OrderStatus } from "@/db/schema";

export function DeleteOrderButton({
  orderId,
  orderNumber,
  status,
  hasPromo,
}: {
  orderId: number;
  orderNumber: string;
  status: OrderStatus;
  hasPromo: boolean;
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    const stockNote =
      status === "cancelled"
        ? "Stock and promo usage were already restored when cancelled."
        : status === "returned"
          ? hasPromo
            ? "Promo usage will be released. Stock will not be double-restored."
            : "Stock will not be double-restored."
          : hasPromo
            ? "Item stock and promo code usage will be restored, and all dashboard stats/revenue will update."
            : "Item stock will be restored, and all dashboard stats/revenue will update.";

    const confirmed = window.confirm(
      `Permanently remove order ${orderNumber}?\n\n${stockNote}\n\nThis cannot be undone.`,
    );
    if (!confirmed) return;

    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        window.alert(data.error || "Could not delete order.");
        return;
      }
      router.refresh();
    } catch {
      window.alert("Network error while deleting order.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <button
      type="button"
      disabled={deleting}
      onClick={() => void handleDelete()}
      title={`Permanently delete order ${orderNumber}`}
      className="inline-flex items-center rounded-full border border-red-500/35 bg-red-500/10 px-2.5 py-1 text-[11px] font-bold text-red-500 hover:bg-red-600 hover:text-white hover:border-red-600 transition-colors disabled:opacity-50"
    >
      {deleting ? "Removing…" : "Remove"}
    </button>
  );
}
