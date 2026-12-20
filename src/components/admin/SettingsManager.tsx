"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { buildDefaultMarqueeItems } from "@/components/motion/MarqueeTicker";
import type { Season, StoreSettings, ThemeMode } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { formatMoney } from "@/lib/format";
import { DEFAULT_SETTINGS } from "@/lib/settings-defaults";
import {
  buildSamplePreviewVars,
  renderWhatsAppTemplate,
  WHATSAPP_TEMPLATE_COMMANDS,
} from "@/lib/whatsapp-templates";

type SettingsTab = "brand" | "storefront" | "ux" | "commerce" | "whatsapp" | "checkout";

type GiftProductOption = {
  id: number;
  name: string;
  slug: string;
  active: boolean;
  giftOnly?: boolean;
};

type SampleCatalogNames = {
  bundleName?: string;
  chairName?: string;
  tableName?: string;
  gameName?: string;
  organizerName?: string;
};

type WhatsAppTemplateKey =
  | "whatsappAdminOrderAr"
  | "whatsappAdminOrderEn"
  | "whatsappAdminDepositAr"
  | "whatsappAdminDepositEn"
  | "whatsappAdminShippedAr"
  | "whatsappAdminShippedEn"
  | "whatsappCustomerCodConfirmAr"
  | "whatsappCustomerCodConfirmEn"
  | "whatsappCustomerInstapayAr"
  | "whatsappCustomerInstapayEn"
  | "whatsappSupportHelloAr"
  | "whatsappSupportHelloEn"
  | "whatsappReturnAr"
  | "whatsappReturnEn";

const TABS: Array<{ id: SettingsTab; label: string; badge?: string }> = [
  { id: "whatsapp", label: "WhatsApp Messages", badge: "Commands" },
  { id: "brand", label: "Brand & Contact" },
  { id: "storefront", label: "Storefront & Hero" },
  { id: "ux", label: "Appearance & Mobile UX" },
  { id: "commerce", label: "Pricing, Payments & Gifts" },
  { id: "checkout", label: "Checkout & Pixels" },
];

const WA_TEMPLATE_GROUPS: Array<{
  id: string;
  section: "admin_to_customer" | "customer_to_store";
  title: string;
  subtitle: string;
  arKey: WhatsAppTemplateKey;
  enKey: WhatsAppTemplateKey;
  rows: number;
}> = [
  {
    id: "admin_order",
    section: "admin_to_customer",
    title: "Default Order Confirmation (Admin → Customer)",
    subtitle: "Default message opened when you click 'WhatsApp Customer' on any order.",
    arKey: "whatsappAdminOrderAr",
    enKey: "whatsappAdminOrderEn",
    rows: 7,
  },
  {
    id: "admin_deposit",
    section: "admin_to_customer",
    title: "Deposit / InstaPay Request (Admin → Customer)",
    subtitle: "Quick preset in Admin Orders for requesting a deposit or InstaPay transfer.",
    arKey: "whatsappAdminDepositAr",
    enKey: "whatsappAdminDepositEn",
    rows: 6,
  },
  {
    id: "admin_shipped",
    section: "admin_to_customer",
    title: "Order Shipped & Tracking (Admin → Customer)",
    subtitle: "Quick preset in Admin Orders once the courier picks up the parcel.",
    arKey: "whatsappAdminShippedAr",
    enKey: "whatsappAdminShippedEn",
    rows: 5,
  },
  {
    id: "cust_cod",
    section: "customer_to_store",
    title: "High-Value COD Confirmation (Customer → Store)",
    subtitle: "Pre-filled message when a customer taps 'Confirm on WhatsApp' after checkout.",
    arKey: "whatsappCustomerCodConfirmAr",
    enKey: "whatsappCustomerCodConfirmEn",
    rows: 4,
  },
  {
    id: "cust_instapay",
    section: "customer_to_store",
    title: "InstaPay Transfer Proof (Customer → Store)",
    subtitle: "Pre-filled message when a customer taps 'Send transfer screenshot'.",
    arKey: "whatsappCustomerInstapayAr",
    enKey: "whatsappCustomerInstapayEn",
    rows: 3,
  },
  {
    id: "cust_hello",
    section: "customer_to_store",
    title: "Floating WhatsApp Support Greeting (Customer → Store)",
    subtitle: "Default greeting when shoppers tap the floating WhatsApp button or footer link.",
    arKey: "whatsappSupportHelloAr",
    enKey: "whatsappSupportHelloEn",
    rows: 2,
  },
  {
    id: "cust_return",
    section: "customer_to_store",
    title: "Return / Exchange Request (Customer → Store)",
    subtitle: "Pre-filled message when a customer starts a return from the Returns page.",
    arKey: "whatsappReturnAr",
    enKey: "whatsappReturnEn",
    rows: 2,
  },
];

const FIELD_CLS =
  "w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus:border-pine focus:bg-surface focus:outline-none transition-colors";

function ToggleCard({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-start justify-between gap-4 rounded-2xl border border-line bg-canvas/70 p-4 cursor-pointer hover:border-pine/45 transition-colors">
      <div className="space-y-0.5">
        <p className="text-xs font-extrabold text-ink">{title}</p>
        <p className="text-[11px] text-ink-muted leading-relaxed">{description}</p>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 accent-pine"
      />
    </label>
  );
}

export function SettingsManager({
  initialSettings,
  giftProducts = [],
  legacyArabicCount = 0,
  shippingCoverage,
  sampleCatalogNames,
}: {
  initialSettings: StoreSettings;
  giftProducts?: GiftProductOption[];
  legacyArabicCount?: number;
  shippingCoverage?: { en: string; ar: string };
  sampleCatalogNames?: SampleCatalogNames;
}) {
  const router = useRouter();
  const [form, setForm] = useState<StoreSettings>(initialSettings);
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => JSON.stringify(initialSettings));
  const [activeTab, setActiveTab] = useState<SettingsTab>("whatsapp");
  const [saving, setSaving] = useState(false);
  const [upgradingArabic, setUpgradingArabic] = useState(false);
  const [remainingLegacyArabic, setRemainingLegacyArabic] = useState(legacyArabicCount);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // WhatsApp template editor focus & live preview controls
  const [focusedField, setFocusedField] = useState<WhatsAppTemplateKey>("whatsappAdminOrderAr");
  const [previewGroupId, setPreviewGroupId] = useState<string>("admin_order");
  const [previewLocale, setPreviewLocale] = useState<Locale>("ar");
  const [cmdFilter, setCmdFilter] = useState<string>("all");
  const textareaRefs = useRef<Partial<Record<WhatsAppTemplateKey, HTMLTextAreaElement | null>>>({});

  const isDirty = useMemo(() => JSON.stringify(form) !== savedSnapshot, [form, savedSnapshot]);

  const sampleVars = useMemo(
    () => buildSamplePreviewVars(form, previewLocale, sampleCatalogNames),
    [form, previewLocale, sampleCatalogNames],
  );

  const activePreviewGroup =
    WA_TEMPLATE_GROUPS.find((g) => g.id === previewGroupId) ?? WA_TEMPLATE_GROUPS[0];
  const activePreviewTemplate =
    previewLocale === "ar" ? form[activePreviewGroup.arKey] : form[activePreviewGroup.enKey];
  const renderedPreview = useMemo(
    () => renderWhatsAppTemplate(activePreviewTemplate, sampleVars),
    [activePreviewTemplate, sampleVars],
  );

  // Auto-generated moving-strip phrases (used as fallback when custom lists are empty & for 1-click "Load Auto Items")
  const autoMarqueeEn = useMemo(
    () =>
      buildDefaultMarqueeItems({
        locale: "en",
        autoDiscountPercent: form.autoDiscountPercent,
        autoDiscountThreshold: formatMoney(form.autoDiscountThreshold, "en"),
        freeGameEnabled: form.freeGameEnabled,
        trunkOrganizerEnabled: form.trunkOrganizerEnabled,
        organizerBundleName: sampleCatalogNames?.bundleName || "Squad Trunk Kit",
        organizerProductName: sampleCatalogNames?.organizerName || "Trunk Organizer Box",
        freeShippingThresholdText:
          form.freeShippingThreshold > 0 ? formatMoney(form.freeShippingThreshold, "en") : null,
        paymentText:
          form.codEnabled && form.instapayEnabled
            ? "Cash on Delivery & InstaPay"
            : form.instapayEnabled
              ? "InstaPay"
              : "Cash on Delivery",
        shippingCoverageText: shippingCoverage?.en,
      }),
    [form, sampleCatalogNames, shippingCoverage],
  );

  const autoMarqueeAr = useMemo(
    () =>
      buildDefaultMarqueeItems({
        locale: "ar",
        autoDiscountPercent: form.autoDiscountPercent,
        autoDiscountThreshold: formatMoney(form.autoDiscountThreshold, "ar"),
        freeGameEnabled: form.freeGameEnabled,
        trunkOrganizerEnabled: form.trunkOrganizerEnabled,
        organizerBundleName: sampleCatalogNames?.bundleName || "Squad Trunk Kit",
        organizerProductName: sampleCatalogNames?.organizerName || "Trunk Organizer Box",
        freeShippingThresholdText:
          form.freeShippingThreshold > 0 ? formatMoney(form.freeShippingThreshold, "ar") : null,
        paymentText:
          form.codEnabled && form.instapayEnabled
            ? "الدفع عند الاستلام أو InstaPay"
            : form.instapayEnabled
              ? "InstaPay"
              : "الدفع عند الاستلام",
        shippingCoverageText: shippingCoverage?.ar,
      }),
    [form, sampleCatalogNames, shippingCoverage],
  );

  const marqueeEnList = Array.isArray(form.marqueeItemsEn) ? form.marqueeItemsEn : [];
  const marqueeArList = Array.isArray(form.marqueeItemsAr) ? form.marqueeItemsAr : [];

  const updateMarqueeItem = (lang: "en" | "ar", index: number, value: string) => {
    const key = lang === "ar" ? "marqueeItemsAr" : "marqueeItemsEn";
    setForm((prev) => {
      const current = Array.isArray(prev[key]) ? [...prev[key]] : [];
      current[index] = value;
      return { ...prev, [key]: current };
    });
  };

  const moveMarqueeItem = (lang: "en" | "ar", index: number, dir: -1 | 1) => {
    const key = lang === "ar" ? "marqueeItemsAr" : "marqueeItemsEn";
    setForm((prev) => {
      const current = Array.isArray(prev[key]) ? [...prev[key]] : [];
      const target = index + dir;
      if (target < 0 || target >= current.length) return prev;
      [current[index], current[target]] = [current[target], current[index]];
      return { ...prev, [key]: current };
    });
  };

  const removeMarqueeItem = (lang: "en" | "ar", index: number) => {
    const key = lang === "ar" ? "marqueeItemsAr" : "marqueeItemsEn";
    setForm((prev) => {
      const current = Array.isArray(prev[key]) ? [...prev[key]] : [];
      return { ...prev, [key]: current.filter((_, i) => i !== index) };
    });
  };

  const addMarqueeItem = (lang: "en" | "ar") => {
    const key = lang === "ar" ? "marqueeItemsAr" : "marqueeItemsEn";
    setForm((prev) => {
      const current = Array.isArray(prev[key]) ? [...prev[key]] : [];
      if (current.length >= 20) return prev;
      return { ...prev, [key]: [...current, ""] };
    });
  };

  const insertCommandToken = (token: string) => {
    const key = focusedField;
    const el = textareaRefs.current[key];
    const currentVal = form[key] ?? "";

    if (el) {
      const start = el.selectionStart ?? currentVal.length;
      const end = el.selectionEnd ?? currentVal.length;
      const nextVal = `${currentVal.slice(0, start)}${token}${currentVal.slice(end)}`;
      setForm((prev) => ({ ...prev, [key]: nextVal }));
      window.requestAnimationFrame(() => {
        el.focus();
        const cursor = start + token.length;
        el.setSelectionRange(cursor, cursor);
      });
    } else {
      setForm((prev) => ({ ...prev, [key]: `${currentVal}${token}` }));
    }
  };

  const resetWhatsAppTemplates = () => {
    if (!window.confirm("Reset all WhatsApp message templates back to their defaults?")) return;
    setForm((prev) => ({
      ...prev,
      whatsappAdminOrderAr: DEFAULT_SETTINGS.whatsappAdminOrderAr,
      whatsappAdminOrderEn: DEFAULT_SETTINGS.whatsappAdminOrderEn,
      whatsappAdminDepositAr: DEFAULT_SETTINGS.whatsappAdminDepositAr,
      whatsappAdminDepositEn: DEFAULT_SETTINGS.whatsappAdminDepositEn,
      whatsappAdminShippedAr: DEFAULT_SETTINGS.whatsappAdminShippedAr,
      whatsappAdminShippedEn: DEFAULT_SETTINGS.whatsappAdminShippedEn,
      whatsappCustomerCodConfirmAr: DEFAULT_SETTINGS.whatsappCustomerCodConfirmAr,
      whatsappCustomerCodConfirmEn: DEFAULT_SETTINGS.whatsappCustomerCodConfirmEn,
      whatsappCustomerInstapayAr: DEFAULT_SETTINGS.whatsappCustomerInstapayAr,
      whatsappCustomerInstapayEn: DEFAULT_SETTINGS.whatsappCustomerInstapayEn,
      whatsappSupportHelloAr: DEFAULT_SETTINGS.whatsappSupportHelloAr,
      whatsappSupportHelloEn: DEFAULT_SETTINGS.whatsappSupportHelloEn,
      whatsappReturnAr: DEFAULT_SETTINGS.whatsappReturnAr,
      whatsappReturnEn: DEFAULT_SETTINGS.whatsappReturnEn,
    }));
  };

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
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const issueMsg =
          Array.isArray(data.issues) && data.issues[0]?.message
            ? `${data.issues[0].path?.join(".") ? `${data.issues[0].path.join(".")}: ` : ""}${data.issues[0].message}`
            : data.error || "Could not save settings";
        setFeedback({ ok: false, text: issueMsg });
        return;
      }
      setForm(data.settings);
      setSavedSnapshot(JSON.stringify(data.settings));
      setFeedback({ ok: true, text: "All store settings saved and live on the storefront." });
      router.refresh();
    } catch {
      setFeedback({ ok: false, text: "Network error while saving settings." });
    } finally {
      setSaving(false);
    }
  };

  const upgradeLegacyArabic = async () => {
    setUpgradingArabic(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/catalog/upgrade-arabic", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ ok: false, text: data.error || "Could not refresh Arabic copy." });
        return;
      }
      setRemainingLegacyArabic(0);
      if (data.updatedAnnouncement) {
        setForm((prev) => ({ ...prev, announcementAr: DEFAULT_SETTINGS.announcementAr }));
        setSavedSnapshot((prev) => {
          try {
            const parsed = JSON.parse(prev) as StoreSettings;
            return JSON.stringify({ ...parsed, announcementAr: DEFAULT_SETTINGS.announcementAr });
          } catch {
            return prev;
          }
        });
      }
      setFeedback({
        ok: true,
        text: `Refreshed Arabic copy (${data.updatedProducts ?? 0} product(s), ${data.updatedBundles ?? 0} bundle(s)${data.updatedAnnouncement ? ", announcement bar" : ""}). Custom edits were preserved.`,
      });
      router.refresh();
    } catch {
      setFeedback({ ok: false, text: "Network error while refreshing Arabic copy." });
    } finally {
      setUpgradingArabic(false);
    }
  };

  const visibleCommands =
    cmdFilter === "all"
      ? WHATSAPP_TEMPLATE_COMMANDS
      : WHATSAPP_TEMPLATE_COMMANDS.filter((c) => c.category === cmdFilter);

  const giftOnlyOptions = giftProducts.filter((p) => p.giftOnly);
  const otherCatalogGiftOptions = giftProducts.filter((p) => !p.giftOnly && p.active);
  const selectedOrganizerProduct =
    giftProducts.find((p) => p.id === form.trunkOrganizerProductId) ??
    giftOnlyOptions[0] ??
    giftProducts[0];

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-16">
      {/* Header + Sticky Save Action */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">Store Settings</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Customize WhatsApp templates with live order commands, hero copy, mobile scroll UX, pricing rules, and checkout options.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {isDirty && (
            <span className="rounded-full border border-ochre/40 bg-ochre/15 px-3 py-1 text-[11px] font-extrabold text-ochre-dark">
              Unsaved changes
            </span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="glare-btn rounded-full bg-pine px-6 py-2.5 text-xs sm:text-sm font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save All Settings"}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.ok ? "status" : "alert"}
          className={`rounded-2xl px-4 py-3 text-xs font-bold ${
            feedback.ok
              ? "border border-pine/30 bg-pine/15 text-pine-text"
              : "border border-red-500/35 bg-red-500/10 text-red-500"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {remainingLegacyArabic > 0 && (
        <div className="rounded-2xl border border-ochre/45 bg-ochre/12 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-extrabold text-ink">
              {remainingLegacyArabic} legacy seeded Arabic catalog item(s) detected in your database
            </p>
            <p className="text-[11px] text-ink-muted">
              Refresh unmodified seeded Arabic product/bundle descriptions and announcement copy to natural Egyptian Arabic. Any edits you already customized stay untouched.
            </p>
          </div>
          <button
            type="button"
            disabled={upgradingArabic}
            onClick={() => void upgradeLegacyArabic()}
            className="glare-btn shrink-0 rounded-full bg-ochre px-4 py-2 text-xs font-extrabold text-[#0b130f] hover:bg-ochre-hover disabled:opacity-60"
          >
            {upgradingArabic ? "Refreshing…" : "Refresh Arabic Copy"}
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto md:flex-wrap no-scrollbar pb-1">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-all ${
                active
                  ? "bg-pine text-white shadow-md shadow-pine/25"
                  : "border border-line bg-surface text-ink-muted hover:text-ink hover:border-pine/40"
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    active ? "bg-ochre text-[#0b130f]" : "bg-ochre/15 text-ochre-dark"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* =====================================================================
          TAB 1: WHATSAPP MESSAGES & ORDER DETAILS COMMANDS
         ===================================================================== */}
      {activeTab === "whatsapp" && (
        <div className="grid gap-6 xl:grid-cols-12 xl:items-start">
          {/* Left: Commands Palette + Template Editors */}
          <div className="xl:col-span-7 space-y-5">
            {/* Clickable Order Details Commands Toolbar */}
            <section className="surface-card rounded-3xl p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-pine-text">
                    Order Details Commands (Click to insert)
                  </h2>
                  <p className="text-[11px] text-ink-muted mt-0.5">
                    Click any box below first, then tap a command to insert it at the cursor. Currently inserting into:{" "}
                    <code className="rounded bg-canvas px-1.5 py-0.5 font-bold text-ink">{focusedField}</code>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetWhatsAppTemplates}
                  className="rounded-full border border-line bg-canvas px-3 py-1.5 text-[11px] font-bold text-ink-muted hover:border-ochre hover:text-ink"
                >
                  Reset Templates
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: "All" },
                  { id: "order", label: "Order" },
                  { id: "customer", label: "Customer" },
                  { id: "items", label: "Items & Gifts" },
                  { id: "payment", label: "Payment" },
                  { id: "shipping", label: "Courier" },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCmdFilter(cat.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      cmdFilter === cat.id
                        ? "bg-ink text-ink-inv"
                        : "border border-line bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {visibleCommands.map((cmd) => (
                  <button
                    key={cmd.key}
                    type="button"
                    title={`${cmd.label}: ${cmd.description}`}
                    onClick={() => insertCommandToken(cmd.token)}
                    className="inline-flex items-center gap-1 rounded-xl border border-line bg-canvas px-2.5 py-1.5 text-[11px] font-bold text-ink hover:border-pine hover:bg-pine/10 hover:text-pine-text active:scale-95 transition-all"
                  >
                    <code className="font-mono text-[10.5px] text-ochre-dark">{cmd.token}</code>
                  </button>
                ))}
              </div>
            </section>

            {/* Section A: Admin -> Customer Default Messages */}
            <div className="space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.16em] text-ochre-dark px-1">
                1. Messages You Send to the Customer (Admin → User)
              </h3>
              {WA_TEMPLATE_GROUPS.filter((g) => g.section === "admin_to_customer").map((group) => (
                <section key={group.id} className="surface-card rounded-3xl p-5 space-y-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-extrabold text-ink">{group.title}</h4>
                      <p className="text-[11px] text-ink-muted">{group.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewGroupId(group.id)}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                        previewGroupId === group.id
                          ? "bg-ochre text-[#0b130f]"
                          : "border border-line bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      {previewGroupId === group.id ? "Previewing ✓" : "Preview"}
                    </button>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                      <span>Arabic (AR)</span>
                      <textarea
                        ref={(el) => {
                          textareaRefs.current[group.arKey] = el;
                        }}
                        rows={group.rows}
                        dir="rtl"
                        value={form[group.arKey]}
                        onFocus={() => {
                          setFocusedField(group.arKey);
                          setPreviewGroupId(group.id);
                          setPreviewLocale("ar");
                        }}
                        onChange={(e) => setForm({ ...form, [group.arKey]: e.target.value })}
                        className={`${FIELD_CLS} text-xs leading-relaxed ${
                          focusedField === group.arKey ? "ring-2 ring-pine/30 border-pine" : ""
                        }`}
                      />
                    </label>
                    <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                      <span>English (EN)</span>
                      <textarea
                        ref={(el) => {
                          textareaRefs.current[group.enKey] = el;
                        }}
                        rows={group.rows}
                        dir="ltr"
                        value={form[group.enKey]}
                        onFocus={() => {
                          setFocusedField(group.enKey);
                          setPreviewGroupId(group.id);
                          setPreviewLocale("en");
                        }}
                        onChange={(e) => setForm({ ...form, [group.enKey]: e.target.value })}
                        className={`${FIELD_CLS} text-xs leading-relaxed ${
                          focusedField === group.enKey ? "ring-2 ring-pine/30 border-pine" : ""
                        }`}
                      />
                    </label>
                  </div>
                </section>
              ))}
            </div>

            {/* Section B: Customer -> Store Pre-filled Messages */}
            <div className="space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.16em] text-pine-text px-1">
                2. Messages Pre-filled for the Customer (User → Store)
              </h3>
              {WA_TEMPLATE_GROUPS.filter((g) => g.section === "customer_to_store").map((group) => (
                <section key={group.id} className="surface-card rounded-3xl p-5 space-y-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-extrabold text-ink">{group.title}</h4>
                      <p className="text-[11px] text-ink-muted">{group.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewGroupId(group.id)}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                        previewGroupId === group.id
                          ? "bg-ochre text-[#0b130f]"
                          : "border border-line bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      {previewGroupId === group.id ? "Previewing ✓" : "Preview"}
                    </button>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                      <span>Arabic (AR)</span>
                      <textarea
                        ref={(el) => {
                          textareaRefs.current[group.arKey] = el;
                        }}
                        rows={group.rows}
                        dir="rtl"
                        value={form[group.arKey]}
                        onFocus={() => {
                          setFocusedField(group.arKey);
                          setPreviewGroupId(group.id);
                          setPreviewLocale("ar");
                        }}
                        onChange={(e) => setForm({ ...form, [group.arKey]: e.target.value })}
                        className={`${FIELD_CLS} text-xs leading-relaxed ${
                          focusedField === group.arKey ? "ring-2 ring-pine/30 border-pine" : ""
                        }`}
                      />
                    </label>
                    <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                      <span>English (EN)</span>
                      <textarea
                        ref={(el) => {
                          textareaRefs.current[group.enKey] = el;
                        }}
                        rows={group.rows}
                        dir="ltr"
                        value={form[group.enKey]}
                        onFocus={() => {
                          setFocusedField(group.enKey);
                          setPreviewGroupId(group.id);
                          setPreviewLocale("en");
                        }}
                        onChange={(e) => setForm({ ...form, [group.enKey]: e.target.value })}
                        className={`${FIELD_CLS} text-xs leading-relaxed ${
                          focusedField === group.enKey ? "ring-2 ring-pine/30 border-pine" : ""
                        }`}
                      />
                    </label>
                  </div>
                </section>
              ))}
            </div>
          </div>

          {/* Right Sticky Live WhatsApp Preview Bubble */}
          <aside className="xl:col-span-5 xl:sticky xl:top-6 space-y-4">
            <div className="surface-card rounded-3xl overflow-hidden">
              <div className="bg-[#075E54] text-white px-5 py-3.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold tracking-wide">Live WhatsApp Preview</p>
                  <p className="text-[11px] text-white/75 truncate max-w-[240px]">
                    {activePreviewGroup.title}
                  </p>
                </div>
                <div className="inline-flex rounded-full bg-black/25 p-0.5 text-[11px] font-bold">
                  {(["ar", "en"] as const).map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => setPreviewLocale(loc)}
                      className={`rounded-full px-2.5 py-0.5 transition-colors ${
                        previewLocale === loc ? "bg-[#25D366] text-[#052311]" : "text-white/80"
                      }`}
                    >
                      {loc.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#0b141a] p-5 space-y-3 min-h-[260px]">
                <div
                  dir={previewLocale === "ar" ? "rtl" : "ltr"}
                  className="ms-auto max-w-[95%] rounded-2xl rounded-te-sm bg-[#005c4b] px-4 py-3 text-xs sm:text-[13px] text-[#e9edef] leading-relaxed whitespace-pre-wrap shadow-md"
                >
                  {renderedPreview || "—"}
                  <span className="block text-end text-[10px] text-[#8696a0] mt-1.5" dir="ltr">
                    21:42 ✓✓
                  </span>
                </div>
              </div>

              <div className="border-t border-line bg-canvas/70 px-4 py-3 text-[11px] text-ink-muted">
                Rendered with a sample order using your live store name, InstaPay handle, and current catalog product names.
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* =====================================================================
          TAB 2: BRAND & CONTACT
         ===================================================================== */}
      {activeTab === "brand" && (
        <div className="max-w-4xl space-y-6">
          <section className="surface-card rounded-3xl p-6 space-y-4">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
              Store Identity &amp; Support Contact
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Store Display Name</span>
                <input
                  value={form.storeName}
                  onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                  required
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>WhatsApp Business Number (no +, e.g. 2010xxxxxxxx)</span>
                <input
                  value={form.whatsappNumber}
                  onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                  required
                  dir="ltr"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Public Support Phone (optional, shown in footer)</span>
                <input
                  value={form.supportPhone}
                  onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
                  placeholder="e.g. 01012345678"
                  dir="ltr"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Support Email (optional, shown in footer)</span>
                <input
                  type="email"
                  value={form.supportEmail}
                  onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                  placeholder="hello@spotaya.eg"
                  dir="ltr"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Working Hours (EN)</span>
                <input
                  value={form.workingHoursEn}
                  onChange={(e) => setForm({ ...form, workingHoursEn: e.target.value })}
                  placeholder="Daily, 12 PM – 12 AM"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Working Hours (AR)</span>
                <input
                  dir="rtl"
                  value={form.workingHoursAr}
                  onChange={(e) => setForm({ ...form, workingHoursAr: e.target.value })}
                  placeholder="يومياً من 12 الضهر لـ 12 بالليل"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Custom Footer Tagline (EN — optional override)</span>
                <input
                  value={form.footerTaglineEn}
                  onChange={(e) => setForm({ ...form, footerTaglineEn: e.target.value })}
                  placeholder="Leave blank for default tagline"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Custom Footer Tagline (AR — optional override)</span>
                <input
                  dir="rtl"
                  value={form.footerTaglineAr}
                  onChange={(e) => setForm({ ...form, footerTaglineAr: e.target.value })}
                  placeholder="سيبها فاضية للاستخدام الافتراضي"
                  className={FIELD_CLS}
                />
              </label>
            </div>
          </section>

          <section className="surface-card rounded-3xl p-6 space-y-4">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
              Social Profiles
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Social Handle Badge (e.g. @spotaya.eg)</span>
                <input
                  value={form.socialHandle}
                  onChange={(e) => setForm({ ...form, socialHandle: e.target.value })}
                  dir="ltr"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Instagram URL</span>
                <input
                  value={form.instagramUrl}
                  onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
                  dir="ltr"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>TikTok URL</span>
                <input
                  value={form.tiktokUrl}
                  onChange={(e) => setForm({ ...form, tiktokUrl: e.target.value })}
                  dir="ltr"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Facebook URL (optional)</span>
                <input
                  value={form.facebookUrl}
                  onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })}
                  placeholder="https://facebook.com/..."
                  dir="ltr"
                  className={FIELD_CLS}
                />
              </label>
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 3: STOREFRONT, SEASON & HERO
         ===================================================================== */}
      {activeTab === "storefront" && (
        <div className="max-w-4xl space-y-6">
          <section className="surface-card rounded-3xl p-6 space-y-4">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
              Season &amp; Announcement Bar
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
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

              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Announcement Click Link (optional, e.g. /bundles or /shop)</span>
                <input
                  value={form.announcementLink}
                  onChange={(e) => setForm({ ...form, announcementLink: e.target.value })}
                  placeholder="/bundles"
                  dir="ltr"
                  className={FIELD_CLS}
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Top Announcement Bar (EN)</span>
                <input
                  value={form.announcementEn}
                  onChange={(e) => setForm({ ...form, announcementEn: e.target.value })}
                  className={FIELD_CLS}
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Top Announcement Bar (AR)</span>
                <input
                  dir="rtl"
                  value={form.announcementAr}
                  onChange={(e) => setForm({ ...form, announcementAr: e.target.value })}
                  className={FIELD_CLS}
                />
              </label>
            </div>

            <ToggleCard
              title="Show Top Announcement Bar"
              description="Displays the dark emerald announcement strip above the navigation header."
              checked={form.showAnnouncementBar}
              onChange={(v) => setForm({ ...form, showAnnouncementBar: v })}
            />
          </section>

          <section className="surface-card rounded-3xl p-6 space-y-4">
            <div>
              <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
                Custom Hero Copy Overrides (Optional)
              </h2>
              <p className="text-[11px] text-ink-muted mt-0.5">
                Leave any field blank to automatically use the active season&apos;s built-in copy.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Hero Eyebrow Pill (EN)</span>
                <input
                  value={form.heroEyebrowEn}
                  onChange={(e) => setForm({ ...form, heroEyebrowEn: e.target.value })}
                  placeholder="Default seasonal eyebrow"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Hero Eyebrow Pill (AR)</span>
                <input
                  dir="rtl"
                  value={form.heroEyebrowAr}
                  onChange={(e) => setForm({ ...form, heroEyebrowAr: e.target.value })}
                  placeholder="الافتراضي حسب الموسم"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Hero Headline (EN)</span>
                <input
                  value={form.heroTitleEn}
                  onChange={(e) => setForm({ ...form, heroTitleEn: e.target.value })}
                  placeholder="Default seasonal headline"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Hero Headline (AR)</span>
                <input
                  dir="rtl"
                  value={form.heroTitleAr}
                  onChange={(e) => setForm({ ...form, heroTitleAr: e.target.value })}
                  placeholder="العنوان الافتراضي حسب الموسم"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Primary Hero Button Text (EN)</span>
                <input
                  value={form.heroCtaEn}
                  onChange={(e) => setForm({ ...form, heroCtaEn: e.target.value })}
                  placeholder="e.g. Shop the drop"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Primary Hero Button Text (AR)</span>
                <input
                  dir="rtl"
                  value={form.heroCtaAr}
                  onChange={(e) => setForm({ ...form, heroCtaAr: e.target.value })}
                  placeholder="مثلاً: شوف المنتجات"
                  className={FIELD_CLS}
                />
              </label>
            </div>
          </section>

          <section className="surface-card rounded-3xl p-6 space-y-4">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
              Homepage Sections Visibility
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <ToggleCard
                title="Scrolling Ticker Strip (Marquee)"
                description="Live scrolling strip under the hero highlighting offers and delivery coverage."
                checked={form.showMarqueeTicker}
                onChange={(v) => setForm({ ...form, showMarqueeTicker: v })}
              />
              <ToggleCard
                title="Chair Tier Comparison Links"
                description="Shows Compare navigation link & Everyday vs Pro comparison button."
                checked={form.showChairComparison}
                onChange={(v) => setForm({ ...form, showChairComparison: v })}
              />
              <ToggleCard
                title="Trust & Shipping Strip"
                description="Shows Cash on Delivery, InstaPay, Egypt delivery & returns trust cards."
                checked={form.showTrustStrip}
                onChange={(v) => setForm({ ...form, showTrustStrip: v })}
              />
              <ToggleCard
                title="Social Community Strip"
                description="Shows Instagram, TikTok, and Facebook follow block near the footer."
                checked={form.showSocialStrip}
                onChange={(v) => setForm({ ...form, showSocialStrip: v })}
              />
            </div>
          </section>

          {/* Custom Moving Strip (Marquee Ticker) Editor */}
          <section className="surface-card rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
                    Moving Strip Phrases (Marquee)
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                      marqueeEnList.some((s) => s.trim()) || marqueeArList.some((s) => s.trim())
                        ? "bg-ochre/20 text-ochre-dark"
                        : "bg-pine/15 text-pine-text"
                    }`}
                  >
                    {marqueeEnList.some((s) => s.trim()) || marqueeArList.some((s) => s.trim())
                      ? "Custom"
                      : "Auto"}
                  </span>
                </div>
                <p className="text-xs text-ink-muted">
                  Customize every phrase scrolling in the strip under the hero (EN &amp; AR). Leave a language empty to auto-generate from your live discount, shipping, gifts &amp; payment settings.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      marqueeItemsEn: [...autoMarqueeEn],
                      marqueeItemsAr: [...autoMarqueeAr],
                    }))
                  }
                  className="rounded-full border border-pine/40 bg-pine/10 px-3.5 py-1.5 text-[11px] font-bold text-pine-text hover:bg-pine hover:text-white transition-colors"
                >
                  Load Current Auto Items
                </button>
                {(marqueeEnList.length > 0 || marqueeArList.length > 0) && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        marqueeItemsEn: [],
                        marqueeItemsAr: [],
                      }))
                    }
                    className="rounded-full border border-line bg-canvas px-3.5 py-1.5 text-[11px] font-bold text-ink-muted hover:text-ink transition-colors"
                  >
                    Reset to Auto
                  </button>
                )}
              </div>
            </div>

            {!form.showMarqueeTicker && (
              <p className="rounded-2xl border border-ochre/35 bg-ochre/10 px-3.5 py-2 text-xs font-semibold text-ochre-dark">
                The moving strip is currently hidden — turn on &ldquo;Scrolling Ticker Strip (Marquee)&rdquo; above to show it on the homepage.
              </p>
            )}

            <div className="grid gap-5 lg:grid-cols-2">
              {/* English Items */}
              <div className="rounded-2xl border border-line bg-canvas/55 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-ink">
                    English Strip Items ({marqueeEnList.filter((s) => s.trim()).length}/20)
                  </span>
                  <button
                    type="button"
                    disabled={marqueeEnList.length >= 20}
                    onClick={() => addMarqueeItem("en")}
                    className="rounded-full border border-pine/40 bg-pine/10 px-3 py-1 text-[11px] font-bold text-pine-text hover:bg-pine hover:text-white transition-colors disabled:opacity-45"
                  >
                    + Add EN Item
                  </button>
                </div>

                {marqueeEnList.length === 0 ? (
                  <p className="text-[11px] text-ink-muted">
                    Using auto-generated EN phrases. Click <strong>Load Current Auto Items</strong> to edit them, or <strong>+ Add EN Item</strong> to start fresh.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {marqueeEnList.map((item, idx) => (
                      <div key={`en-${idx}`} className="flex items-center gap-1.5">
                        <input
                          value={item}
                          maxLength={160}
                          onChange={(e) => updateMarqueeItem("en", idx, e.target.value)}
                          placeholder="e.g. FAST 48H DELIVERY ACROSS EGYPT"
                          className="flex-1 min-w-0 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-pine focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveMarqueeItem("en", idx, -1)}
                          title="Move up"
                          className="rounded-lg border border-line bg-surface px-2 py-2 text-[11px] font-bold text-ink-muted hover:text-ink disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === marqueeEnList.length - 1}
                          onClick={() => moveMarqueeItem("en", idx, 1)}
                          title="Move down"
                          className="rounded-lg border border-line bg-surface px-2 py-2 text-[11px] font-bold text-ink-muted hover:text-ink disabled:opacity-30"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => removeMarqueeItem("en", idx)}
                          title="Remove item"
                          className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-[11px] font-bold text-red-500 hover:bg-red-600 hover:text-white transition-colors"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Live EN preview */}
                <div className="rounded-xl border border-line/80 bg-surface px-3 py-2 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                    Live EN Preview
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold text-ink-muted">
                    {(marqueeEnList.map((s) => s.trim()).filter(Boolean).length > 0
                      ? marqueeEnList.map((s) => s.trim()).filter(Boolean)
                      : autoMarqueeEn
                    ).map((text, idx) => (
                      <span key={`prev-en-${idx}`} className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-ochre shrink-0" />
                        <span>{text}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Arabic Items */}
              <div className="rounded-2xl border border-line bg-canvas/55 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-ink">
                    Arabic Strip Items ({marqueeArList.filter((s) => s.trim()).length}/20)
                  </span>
                  <button
                    type="button"
                    disabled={marqueeArList.length >= 20}
                    onClick={() => addMarqueeItem("ar")}
                    className="rounded-full border border-pine/40 bg-pine/10 px-3 py-1 text-[11px] font-bold text-pine-text hover:bg-pine hover:text-white transition-colors disabled:opacity-45"
                  >
                    + Add AR Item
                  </button>
                </div>

                {marqueeArList.length === 0 ? (
                  <p className="text-[11px] text-ink-muted">
                    Using auto-generated AR phrases. Click <strong>Load Current Auto Items</strong> to edit them, or <strong>+ Add AR Item</strong> to start fresh.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {marqueeArList.map((item, idx) => (
                      <div key={`ar-${idx}`} className="flex items-center gap-1.5">
                        <input
                          dir="rtl"
                          value={item}
                          maxLength={160}
                          onChange={(e) => updateMarqueeItem("ar", idx, e.target.value)}
                          placeholder="مثلاً: توصيل سريع لكل محافظات مصر"
                          className="flex-1 min-w-0 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-pine focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveMarqueeItem("ar", idx, -1)}
                          title="Move up"
                          className="rounded-lg border border-line bg-surface px-2 py-2 text-[11px] font-bold text-ink-muted hover:text-ink disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === marqueeArList.length - 1}
                          onClick={() => moveMarqueeItem("ar", idx, 1)}
                          title="Move down"
                          className="rounded-lg border border-line bg-surface px-2 py-2 text-[11px] font-bold text-ink-muted hover:text-ink disabled:opacity-30"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => removeMarqueeItem("ar", idx)}
                          title="Remove item"
                          className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-[11px] font-bold text-red-500 hover:bg-red-600 hover:text-white transition-colors"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Live AR preview */}
                <div className="rounded-xl border border-line/80 bg-surface px-3 py-2 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                    Live AR Preview
                  </p>
                  <div dir="rtl" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold text-ink-muted">
                    {(marqueeArList.map((s) => s.trim()).filter(Boolean).length > 0
                      ? marqueeArList.map((s) => s.trim()).filter(Boolean)
                      : autoMarqueeAr
                    ).map((text, idx) => (
                      <span key={`prev-ar-${idx}`} className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-ochre shrink-0" />
                        <span>{text}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="surface-card rounded-3xl p-6 space-y-4">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
              Urgent Store Notice / Holiday Banner
            </h2>
            <ToggleCard
              title="Enable Highlighted Amber Notice Strip"
              description="Pin an urgent shipping cutoff, Ramadan/Eid holiday schedule, or flash-drop alert below the header."
              checked={form.storeNoticeEnabled}
              onChange={(v) => setForm({ ...form, storeNoticeEnabled: v })}
            />
            {form.storeNoticeEnabled && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                  <span>Notice Text (EN)</span>
                  <input
                    value={form.storeNoticeEn}
                    onChange={(e) => setForm({ ...form, storeNoticeEn: e.target.value })}
                    placeholder="e.g. Same-day Cairo dispatch for orders before 4 PM"
                    className={FIELD_CLS}
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                  <span>Notice Text (AR)</span>
                  <input
                    dir="rtl"
                    value={form.storeNoticeAr}
                    onChange={(e) => setForm({ ...form, storeNoticeAr: e.target.value })}
                    placeholder="مثلاً: الأوردرات قبل 4 العصر بتتشحن نفس اليوم"
                    className={FIELD_CLS}
                  />
                </label>
              </div>
            )}
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 4: APPEARANCE & MOBILE SCROLL UX
         ===================================================================== */}
      {activeTab === "ux" && (
        <div className="max-w-4xl space-y-6">
          <section className="surface-card rounded-3xl p-6 space-y-4">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
              Theme &amp; Mobile Scrolling Experience
            </h2>
            <div className="max-w-sm">
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Default Theme for First-Time Visitors</span>
                <select
                  value={form.defaultTheme}
                  onChange={(e) => setForm({ ...form, defaultTheme: e.target.value as ThemeMode })}
                  className={FIELD_CLS}
                >
                  <option value="dark">Dark Mode (Nocturnal Trunk Spot)</option>
                  <option value="light">Light Mode (Warm Chalk &amp; Pine)</option>
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <ToggleCard
                title="Mobile Smart Bottom Dock"
                description="Floating glass quick-nav & live cart bar at the bottom of phone screens (auto-hides on fast downward scroll)."
                checked={form.mobileBottomDockEnabled}
                onChange={(v) => setForm({ ...form, mobileBottomDockEnabled: v })}
              />
              <ToggleCard
                title="Top Scroll Progress Bar"
                description="Subtle emerald-to-amber hairline progress indicator across the top edge while scrolling."
                checked={form.scrollProgressBarEnabled}
                onChange={(v) => setForm({ ...form, scrollProgressBarEnabled: v })}
              />
              <ToggleCard
                title="Back-to-Top Floating Button"
                description="Smoothly glides in after scrolling down so phone shoppers can jump back to the top in one tap."
                checked={form.backToTopEnabled}
                onChange={(v) => setForm({ ...form, backToTopEnabled: v })}
              />
              <ToggleCard
                title="Floating WhatsApp Support Button"
                description="Shows the quick-chat WhatsApp button in the bottom corner on storefront pages."
                checked={form.whatsappFloatEnabled}
                onChange={(v) => setForm({ ...form, whatsappFloatEnabled: v })}
              />
              <ToggleCard
                title="Interactive Click Spark Effect"
                description="Subtle tactile amber/emerald spark burst when shoppers click buttons and links."
                checked={form.clickSparkEnabled}
                onChange={(v) => setForm({ ...form, clickSparkEnabled: v })}
              />
              <ToggleCard
                title='Show "Photos Coming Soon" Pill on Placeholders'
                description="Displays a badge on vector product placeholders until you upload real photography."
                checked={form.showPlaceholderPhotoNote}
                onChange={(v) => setForm({ ...form, showPlaceholderPhotoNote: v })}
              />
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 5: COMMERCE, PRICING, PAYMENTS & RELATIONAL GIFTS
         ===================================================================== */}
      {activeTab === "commerce" && (
        <div className="max-w-4xl space-y-6">
          <section className="surface-card rounded-3xl p-6 space-y-4">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
              Payments &amp; InstaPay
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <ToggleCard
                title="Enable Cash on Delivery (COD)"
                description="Allow shoppers to pay cash to the courier (orders above COD Direct Max require WhatsApp confirmation)."
                checked={form.codEnabled}
                onChange={(v) => setForm({ ...form, codEnabled: v })}
              />
              <ToggleCard
                title="Enable InstaPay Transfers"
                description="Allow shoppers to transfer via InstaPay and confirm on WhatsApp."
                checked={form.instapayEnabled}
                onChange={(v) => setForm({ ...form, instapayEnabled: v })}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3 pt-1">
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>COD Direct Max (EGP)</span>
                <input
                  type="number"
                  min={0}
                  value={form.codDirectMax}
                  onChange={(e) => setForm({ ...form, codDirectMax: Number(e.target.value) })}
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>InstaPay Address</span>
                <input
                  value={form.instapayHandle}
                  onChange={(e) => setForm({ ...form, instapayHandle: e.target.value })}
                  required
                  dir="ltr"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>InstaPay Account Name</span>
                <input
                  value={form.instapayAccountName}
                  onChange={(e) => setForm({ ...form, instapayAccountName: e.target.value })}
                  required
                  className={FIELD_CLS}
                />
              </label>
            </div>
          </section>

          <section className="surface-card rounded-3xl p-6 space-y-4">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
              Discounts, Free Shipping &amp; Inventory Signals
            </h2>
            <p className="text-xs text-ink-muted">
              Storewide auto-discount applies to individual products only — each bundle uses its own discount configured in <strong>Bundles</strong>.
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Product Auto-Discount Threshold (EGP, strictly above)</span>
                <input
                  type="number"
                  min={0}
                  value={form.autoDiscountThreshold}
                  onChange={(e) => setForm({ ...form, autoDiscountThreshold: Number(e.target.value) })}
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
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
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Free Shipping From (EGP, 0 = disabled)</span>
                <input
                  type="number"
                  min={0}
                  value={form.freeShippingThreshold}
                  onChange={(e) => setForm({ ...form, freeShippingThreshold: Number(e.target.value) })}
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Admin Low-Stock Alert Threshold (≤ units)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.lowStockBadgeThreshold}
                  onChange={(e) => setForm({ ...form, lowStockBadgeThreshold: Number(e.target.value) })}
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Return Window (days — chairs &amp; tables)</span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={form.returnWindowDays}
                  onChange={(e) => setForm({ ...form, returnWindowDays: Number(e.target.value) })}
                  className={FIELD_CLS}
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 pt-1">
              <ToggleCard
                title="Enable Promo Codes"
                description="Show the promo code box in Cart & Checkout and evaluate active codes."
                checked={form.promoCodesEnabled}
                onChange={(v) => setForm({ ...form, promoCodesEnabled: v })}
              />
              <ToggleCard
                title="Enable 1-Tap Cart Upsells"
                description="Suggest quick add-on items inside the cart drawer to help shoppers hit discount thresholds."
                checked={form.cartUpsellEnabled}
                onChange={(v) => setForm({ ...form, cartUpsellEnabled: v })}
              />
            </div>
          </section>

          <section className="surface-card rounded-3xl p-6 space-y-4">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
              Bundle Free Gifts (Relational)
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <ToggleCard
                title="Enable Free Party Game on Bundles"
                description="Every active bundle unlocks 1 free individual game pulled relationally from Products (gameType = single)."
                checked={form.freeGameEnabled}
                onChange={(v) => setForm({ ...form, freeGameEnabled: v })}
              />
              <ToggleCard
                title='Allow "Surprise Me" Gift Option'
                description="Lets shoppers pick a mystery team-choice game without revealing which card game will be packed."
                checked={form.surpriseMeGiftEnabled}
                onChange={(v) => setForm({ ...form, surpriseMeGiftEnabled: v })}
              />
              <ToggleCard
                title={`Enable Free ${selectedOrganizerProduct?.name ?? "Bonus Gift"} on Flagship Kits`}
                description="Bundles marked 'Unlocks Bonus Gift' automatically include the selected gift-only product below."
                checked={form.trunkOrganizerEnabled}
                onChange={(v) => setForm({ ...form, trunkOrganizerEnabled: v })}
              />
              <div className="rounded-2xl border border-line bg-canvas/70 p-4 space-y-1.5">
                <label className="block text-xs font-extrabold text-ink">
                  Flagship Bonus Gift Product (Relational)
                </label>
                <select
                  value={form.trunkOrganizerProductId ?? ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      trunkOrganizerProductId: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className={FIELD_CLS}
                >
                  <option value="">
                    Auto-select gift-only product ({giftOnlyOptions[0]?.name ?? selectedOrganizerProduct?.name ?? "None"})
                  </option>
                  {giftOnlyOptions.length > 0 && (
                    <optgroup label="Gift-Only Products">
                      {giftOnlyOptions.map((gp) => (
                        <option key={gp.id} value={gp.id}>
                          {gp.name} {!gp.active ? "(Archived)" : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {otherCatalogGiftOptions.length > 0 && (
                    <optgroup label="Other Active Catalog Products">
                      {otherCatalogGiftOptions.map((gp) => (
                        <option key={gp.id} value={gp.id}>
                          {gp.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <p className="text-[11px] text-ink-muted">
                  Rename this product in Products &amp; Stock and it updates across the entire storefront automatically.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          TAB 6: CHECKOUT & ANALYTICS PIXELS
         ===================================================================== */}
      {activeTab === "checkout" && (
        <div className="max-w-4xl space-y-6">
          <section className="surface-card rounded-3xl p-6 space-y-4">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
              Checkout Form Customization
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <ToggleCard
                title="Require Email Address"
                description="Makes the email field mandatory during checkout."
                checked={form.checkoutRequireEmail}
                onChange={(v) => setForm({ ...form, checkoutRequireEmail: v })}
              />
              <ToggleCard
                title="Show Second Phone Field"
                description="Lets shoppers add a backup phone number for the courier."
                checked={form.checkoutShowAltPhone}
                onChange={(v) => setForm({ ...form, checkoutShowAltPhone: v })}
              />
              <ToggleCard
                title="Show Delivery Notes Field"
                description="Lets shoppers leave landmark or call-time notes."
                checked={form.checkoutShowNotes}
                onChange={(v) => setForm({ ...form, checkoutShowNotes: v })}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 pt-1">
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Checkout Helper Banner (EN — optional)</span>
                <input
                  value={form.checkoutBannerEn}
                  onChange={(e) => setForm({ ...form, checkoutBannerEn: e.target.value })}
                  placeholder="e.g. Our team calls before dispatch to confirm delivery time."
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Checkout Helper Banner (AR — optional)</span>
                <input
                  dir="rtl"
                  value={form.checkoutBannerAr}
                  onChange={(e) => setForm({ ...form, checkoutBannerAr: e.target.value })}
                  placeholder="مثلاً: فريقنا بيكلمك قبل الشحن يأكد معاك ميعاد التوصيل."
                  className={FIELD_CLS}
                />
              </label>
            </div>
          </section>

          <section className="surface-card rounded-3xl p-6 space-y-4">
            <div>
              <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-muted">
                Analytics &amp; Ad Pixels (Optional)
              </h2>
              <p className="text-[11px] text-ink-muted mt-1">
                Leave blank to disable or fall back to environment variables. Receipt{" "}
                <code>?token=</code> parameters are automatically redacted before sending page views.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Meta Pixel ID</span>
                <input
                  value={form.metaPixelId ?? ""}
                  onChange={(e) => setForm({ ...form, metaPixelId: e.target.value })}
                  placeholder="e.g. 123456789012345"
                  dir="ltr"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>TikTok Pixel ID</span>
                <input
                  value={form.tiktokPixelId ?? ""}
                  onChange={(e) => setForm({ ...form, tiktokPixelId: e.target.value })}
                  placeholder="e.g. CXXXXXXXXXXXXX"
                  dir="ltr"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>GA4 Measurement ID</span>
                <input
                  value={form.gaMeasurementId ?? ""}
                  onChange={(e) => setForm({ ...form, gaMeasurementId: e.target.value })}
                  placeholder="e.g. G-XXXXXXXXXX"
                  dir="ltr"
                  className={FIELD_CLS}
                />
              </label>
            </div>
          </section>
        </div>
      )}

      {/* Bottom Save Button */}
      <div className="flex items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={saving}
          className="glare-btn rounded-full bg-pine px-7 py-3 text-sm font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save All Settings"}
        </button>
        {isDirty && (
          <span className="text-xs font-bold text-ochre-dark">
            Remember to save your changes before leaving this tab.
          </span>
        )}
      </div>
    </form>
  );
}
