"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PromoCode } from "@/db/schema";
import { cairoDateBoundaryToIso, formatDate, toCairoDateInput } from "@/lib/format";

export function PromosManager({ initialPromos }: { initialPromos: PromoCode[] }) {
  const router = useRouter();
  const [promos, setPromos] = useState(initialPromos);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [code, setCode] = useState("");
  const [type, setType] = useState<"fixed" | "percent">("fixed");
  const [value, setValue] = useState("50");
  const [minSubtotal, setMinSubtotal] = useState("0");
  const [maxUses, setMaxUses] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [active, setActive] = useState(true);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setCode("");
    setType("fixed");
    setValue("50");
    setMinSubtotal("0");
    setMaxUses("");
    setStartsAt("");
    setEndsAt("");
    setActive(true);
  };

  const startEdit = (promo: PromoCode) => {
    setEditingId(promo.id);
    setCode(promo.code);
    setType(promo.type);
    setValue(String(promo.value));
    setMinSubtotal(String(promo.minSubtotal));
    setMaxUses(promo.maxUses != null ? String(promo.maxUses) : "");
    setStartsAt(toCairoDateInput(promo.startsAt));
    setEndsAt(toCairoDateInput(promo.endsAt));
    setActive(promo.active);
    setFeedback(null);
  };

  const reload = async () => {
    const res = await fetch("/api/admin/promos");
    if (res.ok) {
      const data = await res.json();
      setPromos(data.promos);
    }
    router.refresh();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsedValue = Math.round(Number(value) || 0);
    if (type === "percent" && (parsedValue < 1 || parsedValue > 100)) {
      setFeedback({ ok: false, text: "Percent discount must be between 1% and 100%." });
      return;
    }

    const startsAtIso = startsAt.trim() ? cairoDateBoundaryToIso(startsAt, "start") : null;
    const endsAtIso = endsAt.trim() ? cairoDateBoundaryToIso(endsAt, "end") : null;

    if (startsAtIso && endsAtIso && Date.parse(startsAtIso) >= Date.parse(endsAtIso)) {
      setFeedback({ ok: false, text: "Expiry date must be on or after the start date." });
      return;
    }

    setBusy(true);
    try {
      const url = editingId === null ? "/api/admin/promos" : `/api/admin/promos/${editingId}`;
      const method = editingId === null ? "POST" : "PATCH";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          type,
          value: parsedValue,
          minSubtotal: Math.max(0, Math.round(Number(minSubtotal) || 0)),
          maxUses: maxUses.trim() ? Math.max(1, Math.round(Number(maxUses))) : null,
          startsAt: startsAtIso,
          endsAt: endsAtIso,
          active,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ ok: false, text: data.error || "Could not save promo code" });
        return;
      }
      const wasEdit = editingId !== null;
      resetForm();
      await reload();
      setFeedback({ ok: true, text: wasEdit ? "Promo code updated." : "Promo code created." });
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (promo: PromoCode) => {
    setFeedback(null);
    const res = await fetch(`/api/admin/promos/${promo.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !promo.active }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setFeedback({ ok: false, text: data.error || "Could not update promo" });
      return;
    }
    await reload();
  };

  const deletePromo = async (id: number) => {
    if (!window.confirm("Delete this promo code?")) return;
    setFeedback(null);
    const res = await fetch(`/api/admin/promos/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setFeedback({ ok: false, text: data.error || "Could not delete promo" });
      return;
    }
    if (editingId === id) resetForm();
    await reload();
    setFeedback({ ok: true, text: "Promo code deleted." });
  };

  const inputCls =
    "rounded-xl border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted/65 focus:border-pine focus:bg-surface focus:outline-none";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-ink">Promo Codes</h1>
        <p className="text-xs text-ink-muted">
          Codes don&apos;t stack with the automatic discount — whichever saves the customer more applies. Dates use Cairo time (Africa/Cairo).
        </p>
      </div>

      {feedback && (
        <div
          role={feedback.ok ? "status" : "alert"}
          className={`rounded-2xl px-4 py-2.5 text-xs font-bold ${
            feedback.ok
              ? "border border-pine/30 bg-pine/15 text-pine-text"
              : "border border-red-500/35 bg-red-500/10 text-red-500"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className={`surface-card rounded-3xl p-5 space-y-4 ${
          editingId !== null ? "border-2 border-pine/45" : ""
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-ink">
            {editingId === null ? "Create New Code" : `Edit Code: ${code}`}
          </h2>
          {editingId !== null && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-bold text-ink-muted hover:text-ink"
            >
              Cancel edit
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
              onChange={(e) => {
                const nextType = e.target.value as "fixed" | "percent";
                setType(nextType);
                if (nextType === "percent" && Number(value) > 100) {
                  setValue("15");
                }
              }}
              className={`${inputCls} w-full`}
            >
              <option value="fixed">Fixed (EGP)</option>
              <option value="percent">Percent (%)</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[11px] font-bold text-ink-muted">
            <span>{type === "percent" ? "Discount (1–100%)" : "Discount (EGP)"}</span>
            <input
              type="number"
              min={1}
              max={type === "percent" ? 100 : undefined}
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
            <span>Start Date (Cairo)</span>
            <input
              type="date"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              aria-label="Start date"
              className={`${inputCls} w-full`}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[11px] font-bold text-ink-muted">
            <span>Expiry Date (Cairo)</span>
            <input
              type="date"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              aria-label="Expiry date"
              className={`${inputCls} w-full`}
            />
          </label>
          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-ink">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="accent-pine h-4 w-4"
              />
              Active
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="glare-btn rounded-full bg-pine px-5 py-2 text-xs font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark disabled:opacity-60"
        >
          {busy
            ? editingId === null
              ? "Creating…"
              : "Saving…"
            : editingId === null
              ? "Create Code"
              : "Save Changes"}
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
                <th className="px-4 py-3 text-start">Window (Cairo)</th>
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
                    {p.startsAt || p.endsAt
                      ? `${p.startsAt ? formatDate(p.startsAt, "en") : "Now"} → ${
                          p.endsAt ? formatDate(p.endsAt, "en") : "Never"
                        }`
                      : "Always"}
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
                  <td className="px-4 py-3 text-end space-x-3">
                    <button
                      type="button"
                      onClick={() => startEdit(p)}
                      className="text-xs font-bold text-pine-text hover:underline"
                    >
                      Edit
                    </button>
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
