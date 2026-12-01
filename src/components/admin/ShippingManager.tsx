"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Governorate } from "@/db/schema";

export function ShippingManager({ initialGovernorates }: { initialGovernorates: Governorate[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(initialGovernorates);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const grouped = useMemo(() => {
    const map = new Map<string, Governorate[]>();
    for (const g of rows) {
      const list = map.get(g.zone) ?? [];
      list.push(g);
      map.set(g.zone, list);
    }
    return Array.from(map.entries());
  }, [rows]);

  const updateRow = (id: number, patch: Partial<Governorate>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/shipping", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          updates: rows.map((r) => ({
            id: r.id,
            fee: Math.max(0, Math.round(Number(r.fee) || 0)),
            etaEn: r.etaEn,
            etaAr: r.etaAr,
            active: r.active,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ ok: false, text: data.error || "Could not save shipping zones." });
        return;
      }
      setRows(data.governorates);
      setFeedback({ ok: true, text: "Shipping zones saved." });
      router.refresh();
    } catch {
      setFeedback({ ok: false, text: "Could not save shipping zones." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Shipping Zones</h1>
          <p className="text-xs text-ink-muted">
            North Egypt governorates are active by default. Enable any other governorate whenever you expand coverage.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSaveAll}
          className="glare-btn rounded-full bg-pine px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save All Changes"}
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-2.5 text-xs font-bold ${
            feedback.ok
              ? "border border-pine/30 bg-pine/15 text-pine-text"
              : "border border-red-500/30 bg-red-500/10 text-red-500"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="space-y-6">
        {grouped.map(([zone, govs]) => (
          <section key={zone} className="surface-card rounded-3xl overflow-hidden">
            <div className="bg-canvas-deep/60 px-5 py-3.5 border-b border-line flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-ink">{zone}</h2>
              <span className="text-xs font-bold text-ink-muted">
                {govs.filter((g) => g.active).length} / {govs.length} active
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-line text-ink-muted">
                  <tr>
                    <th className="px-4 py-2.5 text-start">Active</th>
                    <th className="px-4 py-2.5 text-start">Governorate</th>
                    <th className="px-4 py-2.5 text-start">Fee (EGP)</th>
                    <th className="px-4 py-2.5 text-start">ETA (EN)</th>
                    <th className="px-4 py-2.5 text-start">ETA (AR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {govs.map((g) => (
                    <tr key={g.id} className={`${g.active ? "" : "opacity-55"} hover:bg-canvas/60 transition-colors`}>
                      <td className="px-4 py-2.5">
                        <input
                          type="checkbox"
                          checked={g.active}
                          onChange={(e) => updateRow(g.id, { active: e.target.checked })}
                          className="h-4 w-4 accent-pine"
                        />
                      </td>
                      <td className="px-4 py-2.5 font-bold text-ink">
                        {g.nameEn} <span className="text-ink-muted font-normal">({g.nameAr})</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number"
                          min={0}
                          value={g.fee}
                          onChange={(e) => updateRow(g.id, { fee: Number(e.target.value) })}
                          className="w-24 rounded-lg border border-line bg-canvas px-2.5 py-1 font-bold text-ink focus:border-pine focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          value={g.etaEn}
                          onChange={(e) => updateRow(g.id, { etaEn: e.target.value })}
                          className="w-32 rounded-lg border border-line bg-canvas px-2.5 py-1 text-ink focus:border-pine focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          dir="rtl"
                          value={g.etaAr}
                          onChange={(e) => updateRow(g.id, { etaAr: e.target.value })}
                          className="w-32 rounded-lg border border-line bg-canvas px-2.5 py-1 text-ink focus:border-pine focus:outline-none"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
