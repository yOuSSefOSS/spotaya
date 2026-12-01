"use client";

import { useMemo, useState } from "react";
import type { StoreSettings } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { whatsappLink } from "@/lib/format";
import type { OrderWithItems } from "@/lib/orders";
import {
  buildOrderTemplateVars,
  getDefaultAdminWhatsAppPreset,
  renderWhatsAppTemplate,
  selectAdminWhatsAppTemplate,
  type AdminWhatsAppPreset,
} from "@/lib/whatsapp-templates";

const PRESETS: Array<{ key: AdminWhatsAppPreset; label: string }> = [
  { key: "confirm", label: "Order Confirmation" },
  { key: "deposit", label: "Deposit / InstaPay" },
  { key: "shipped", label: "Shipped & Tracking" },
];

export function OrderWhatsAppComposer({
  order,
  settings,
  receiptUrl,
}: {
  order: OrderWithItems;
  settings: StoreSettings;
  receiptUrl: string;
}) {
  const initialLocale: Locale = order.locale === "ar" ? "ar" : "en";
  const initialPreset: AdminWhatsAppPreset = getDefaultAdminWhatsAppPreset(order);

  const [msgLocale, setMsgLocale] = useState<Locale>(initialLocale);
  const [preset, setPreset] = useState<AdminWhatsAppPreset>(initialPreset);
  const [customDraft, setCustomDraft] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const renderedDefault = useMemo(() => {
    const vars = buildOrderTemplateVars(order, settings, msgLocale, {
      receiptUrl,
      hideSurpriseGameName: true,
    });
    const template = selectAdminWhatsAppTemplate(preset, settings, msgLocale);
    return renderWhatsAppTemplate(template, vars);
  }, [order, settings, msgLocale, preset, receiptUrl]);

  const message = customDraft ?? renderedDefault;
  const customerIntlPhone = `20${order.phone.replace(/^0/, "")}`;
  const waHref = whatsappLink(customerIntlPhone, message);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="surface-card rounded-3xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-ink">WhatsApp Customer</h2>
          <p className="text-[11px] text-ink-muted">
            Auto-filled from your Settings templates with live order details.
          </p>
        </div>
        <div className="inline-flex rounded-full border border-line bg-canvas p-0.5 text-xs font-bold">
          {(["ar", "en"] as const).map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => {
                setMsgLocale(loc);
                setCustomDraft(null);
              }}
              className={`rounded-full px-3 py-1 transition-colors ${
                msgLocale === loc
                  ? "bg-pine text-white shadow-xs"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              {loc.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Template Preset Pills */}
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => {
              setPreset(p.key);
              setCustomDraft(null);
            }}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
              preset === p.key
                ? "bg-ochre text-[#0b130f] shadow-xs"
                : "border border-line bg-canvas text-ink-muted hover:text-ink"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <textarea
        rows={7}
        dir={msgLocale === "ar" ? "rtl" : "ltr"}
        value={message}
        onChange={(e) => setCustomDraft(e.target.value)}
        className="w-full rounded-2xl border border-line bg-canvas px-3.5 py-3 text-xs sm:text-sm text-ink leading-relaxed focus:border-pine focus:bg-surface focus:outline-none"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="rounded-full border border-line bg-canvas px-3.5 py-2 text-xs font-bold text-ink hover:border-pine/50"
          >
            {copied ? "Copied ✓" : "Copy Text"}
          </button>
          {customDraft !== null && (
            <button
              type="button"
              onClick={() => setCustomDraft(null)}
              className="text-xs font-bold text-ink-muted hover:text-ink underline"
            >
              Reset
            </button>
          )}
        </div>

        <a
          href={waHref}
          target="_blank"
          rel="noreferrer"
          className="glare-btn inline-flex items-center gap-1.5 rounded-full bg-[#167D42] px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-[#167D42]/25 hover:bg-[#126635]"
        >
          <span>Send on WhatsApp ({msgLocale.toUpperCase()}) ↗</span>
        </a>
      </div>
    </div>
  );
}
