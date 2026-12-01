"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Season, StoreSettings } from "@/db/schema";

const FIELD_CLS =
  "w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus:border-pine focus:bg-surface focus:outline-none";

export function SettingsManager({ initialSettings }: { initialSettings: StoreSettings }) {
  const router = useRouter();
  const [form, setForm] = useState<StoreSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: data.error || "Could not save settings" });
        return;
      }
      setForm(data.settings);
      setFeedback({ ok: true, text: "Settings saved." });
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-extrabold text-ink">Store Settings</h1>
        <p className="text-xs text-ink-muted">
          Configure WhatsApp, InstaPay, seasonal theme, auto-discount threshold, and COD confirmation rules.
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-bold ${
            feedback.ok
              ? "border border-pine/30 bg-pine/15 text-pine-text"
              : "border border-red-500/30 bg-red-500/10 text-red-500"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Contact & Payments */}
      <section className="surface-card rounded-3xl p-6 space-y-4">
        <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
          WhatsApp, InstaPay & Socials
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>WhatsApp Number (international without +, e.g. 2010xxxxxxxx)</span>
            <input
              value={form.whatsappNumber}
              onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
              required
              className={FIELD_CLS}
            />
          </label>
          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>InstaPay Address</span>
            <input
              value={form.instapayHandle}
              onChange={(e) => setForm({ ...form, instapayHandle: e.target.value })}
              required
              className={FIELD_CLS}
            />
          </label>
          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>InstaPay Account Name</span>
            <input
              value={form.instapayAccountName}
              onChange={(e) => setForm({ ...form, instapayAccountName: e.target.value })}
              required
              className={FIELD_CLS}
            />
          </label>
          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>Return Window (days — chairs & tables only)</span>
            <input
              type="number"
              min={1}
              max={90}
              value={form.returnWindowDays}
              onChange={(e) => setForm({ ...form, returnWindowDays: Number(e.target.value) })}
              className={FIELD_CLS}
            />
          </label>
          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>Instagram URL</span>
            <input
              value={form.instagramUrl}
              onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
              className={FIELD_CLS}
            />
          </label>
          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>TikTok URL</span>
            <input
              value={form.tiktokUrl}
              onChange={(e) => setForm({ ...form, tiktokUrl: e.target.value })}
              className={FIELD_CLS}
            />
          </label>
        </div>
      </section>

      {/* Merchandising & Rules */}
      <section className="surface-card rounded-3xl p-6 space-y-4">
        <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
          Season, Discounts & COD Rules
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>Active Season Theme</span>
            <select
              value={form.activeSeason}
              onChange={(e) => setForm({ ...form, activeSeason: e.target.value as Season })}
              className={FIELD_CLS}
            >
              <option value="winter">Winter Drop (Behind-the-Trunk Nights)</option>
              <option value="summer">Summer Drop (Sahel Season)</option>
              <option value="core">Year-Round Core</option>
            </select>
          </label>

          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>COD Direct Max (EGP — orders above require WhatsApp confirmation)</span>
            <input
              type="number"
              min={0}
              value={form.codDirectMax}
              onChange={(e) => setForm({ ...form, codDirectMax: Number(e.target.value) })}
              className={FIELD_CLS}
            />
          </label>

          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>Auto-Discount Threshold (EGP, strictly above)</span>
            <input
              type="number"
              min={0}
              value={form.autoDiscountThreshold}
              onChange={(e) => setForm({ ...form, autoDiscountThreshold: Number(e.target.value) })}
              className={FIELD_CLS}
            />
          </label>

          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>Auto-Discount Percent (%)</span>
            <input
              type="number"
              min={0}
              max={90}
              value={form.autoDiscountPercent}
              onChange={(e) => setForm({ ...form, autoDiscountPercent: Number(e.target.value) })}
              className={FIELD_CLS}
            />
          </label>

          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>Top Announcement Bar (EN)</span>
            <input
              value={form.announcementEn}
              onChange={(e) => setForm({ ...form, announcementEn: e.target.value })}
              className={FIELD_CLS}
            />
          </label>

          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>Top Announcement Bar (AR)</span>
            <input
              dir="rtl"
              value={form.announcementAr}
              onChange={(e) => setForm({ ...form, announcementAr: e.target.value })}
              className={FIELD_CLS}
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-6 pt-2 text-xs font-bold text-ink">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.freeGameEnabled}
              onChange={(e) => setForm({ ...form, freeGameEnabled: e.target.checked })}
              className="accent-pine"
            />
            Enable Free Party Game on Bundles
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.trunkOrganizerEnabled}
              onChange={(e) => setForm({ ...form, trunkOrganizerEnabled: e.target.checked })}
              className="accent-pine"
            />
            Enable Free Trunk Organizer on Squad Trunk Kits
          </label>
        </div>
      </section>

      {/* Analytics & Ad Pixels */}
      <section className="surface-card rounded-3xl p-6 space-y-4">
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
            Analytics &amp; Ad Pixels (Optional)
          </h2>
          <p className="text-[11px] text-ink-muted mt-1">
            Leave blank to disable or fall back to environment variables. Receipt <code>?token=</code> parameters are automatically redacted before sending page views.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>Meta Pixel ID</span>
            <input
              value={form.metaPixelId ?? ""}
              onChange={(e) => setForm({ ...form, metaPixelId: e.target.value })}
              placeholder="e.g. 123456789012345"
              className={FIELD_CLS}
            />
          </label>
          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>TikTok Pixel ID</span>
            <input
              value={form.tiktokPixelId ?? ""}
              onChange={(e) => setForm({ ...form, tiktokPixelId: e.target.value })}
              placeholder="e.g. CXXXXXXXXXXXXX"
              className={FIELD_CLS}
            />
          </label>
          <label className="flex flex-col justify-between gap-1.5 text-xs font-bold text-ink">
            <span>GA4 Measurement ID</span>
            <input
              value={form.gaMeasurementId ?? ""}
              onChange={(e) => setForm({ ...form, gaMeasurementId: e.target.value })}
              placeholder="e.g. G-XXXXXXXXXX"
              className={FIELD_CLS}
            />
          </label>
        </div>
      </section>

      <button
        type="submit"
        disabled={saving}
        className="glare-btn rounded-full bg-pine px-7 py-3 text-sm font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark disabled:opacity-60"
      >
        {saving ? "Saving…" : "Save Settings"}
      </button>
    </form>
  );
}
