"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PromoCode } from "@/db/schema";
import { formatDate } from "@/lib/format";

export function PromosManager({ initialPromos }: { initialPromos: PromoCode[] }) {
  const router = useRouter();
  const [promos, setPromos] = useState(initialPromos);
  const [code, setCode] = useState("");
  const [type, setType] = useState<"fixed" | "percent">("fixed");
  const [value, setValue] = useState("50");
  const [minSubtotal, setMinSubtotal] = useState("0");
  const [maxUses, setMaxUses] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    const res = await fetch("/api/admin/promos");
    if (res.ok) {
      const data = await res.json();
      setPromos(data.promos);
    }
    router.refresh();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const endsAtIso = endsAt.trim() ? `${endsAt.trim()}T23:59:59.999Z` : null;
      const res = await fetch("/api/admin/promos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          type,
          value: Math.round(Number(value) || 0),
          minSubtotal: Math.round(Number(minSubtotal) || 0),
          maxUses: maxUses.trim() ? Math.round(Number(maxUses)) : null,
          endsAt: endsAtIso,
          active: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create promo");
        return;
      }
      setCode("");
      setValue("50");
      setMinSubtotal("0");
      setMaxUses("");
      setEndsAt("");
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (promo: PromoCode) => {
    setError(null);
    const res = await fetch(`/api/admin/promos/${promo.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !promo.active }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Could not update promo");
      return;
    }
    await reload();
  };

  const deletePromo = async (id: number) => {
    if (!window.confirm("Delete this promo code?")) return;
    setError(null);
    const res = await fetch(`/api/admin/promos/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Could not delete promo");
      return;
    }
    await reload();
  };

  const inputCls =
    "rounded-xl border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted/65 focus:border-pine focus:bg-surface focus:outline-none";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-ink">Promo Codes</h1>
        <p className="text-xs text-ink-muted">
          Codes don&apos;t stack with the automatic 10% discount — whichever saves the customer more applies.
        </p>
      </div>

      <form onSubmit={handleCreate} className="surface-card rounded-3xl p-5 space-y-4">
        <h2 className="text-sm font-extrabold text-ink">Create New Code</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <label className="flex flex-col gap-1.5 text-[11px] font-bold text-ink-muted">
            <span>Code</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. WINTER15"
              required
              className={`${inputCls} w-full uppercase font-bold`}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[11px] font-bold text-ink-muted">
            <span>Type</span>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as "fixed" | "percent")}
              className={`${inputCls} w-full`}
            >
              <option value="fixed">Fixed (EGP)</option>
              <option value="percent">Percent (%)</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[11px] font-bold text-ink-muted">
            <span>{type === "percent" ? "Discount (%)" : "Discount (EGP)"}</span>
            <input
              type="number"
              min={1}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Value"
              required
              className={`${inputCls} w-full`}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[11px] font-bold text-ink-muted">
            <span>Min Subtotal (EGP)</span>
            <input
              type="number"
              min={0}
              value={minSubtotal}
              onChange={(e) => setMinSubtotal(e.target.value)}
              placeholder="0"
              className={`${inputCls} w-full`}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[11px] font-bold text-ink-muted">
            <span>Max Uses</span>
            <input
              type="number"
              min={1}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              placeholder="Unlimited"
              className={`${inputCls} w-full`}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[11px] font-bold text-ink-muted">
            <span>Expiry Date</span>
            <input
              type="date"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              aria-label="Expiry date"
              className={`${inputCls} w-full`}
            />
          </label>
        </div>
        {error && <p className="text-xs font-bold text-red-500">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="glare-btn rounded-full bg-pine px-5 py-2 text-xs font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark"
        >
          {busy ? "Creating…" : "Create Code"}
        </button>
      </form>

      <div className="surface-card rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-canvas-deep/60 text-xs uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3 text-start">Code</th>
                <th className="px-4 py-3 text-start">Discount</th>
                <th className="px-4 py-3 text-start">Min Subtotal</th>
                <th className="px-4 py-3 text-start">Uses</th>
                <th className="px-4 py-3 text-start">Expires</th>
                <th className="px-4 py-3 text-start">Status</th>
                <th className="px-4 py-3 text-end">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {promos.map((p) => (
                <tr key={p.id} className="hover:bg-canvas/70 transition-colors">
                  <td className="px-4 py-3 font-extrabold text-ink">{p.code}</td>
                  <td className="px-4 py-3 font-bold text-ink">
                    {p.type === "percent" ? `${p.value}%` : `EGP ${p.value}`}
                  </td>
                  <td className="px-4 py-3 text-ink-muted">EGP {p.minSubtotal}</td>
                  <td className="px-4 py-3 text-ink-muted">
                    {p.usedCount} / {p.maxUses ?? "∞"}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-muted">
                    {p.endsAt ? formatDate(p.endsAt, "en") : "Never"}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => void toggleActive(p)}
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        p.active
                          ? "bg-pine/15 text-pine-text"
                          : "bg-canvas-deep text-ink-muted"
                      }`}
                    >
                      {p.active ? "Active" : "Inactive"}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-end">
                    <button
                      type="button"
                      onClick={() => void deletePromo(p.id)}
                      className="text-xs font-bold text-red-500 hover:underline"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
