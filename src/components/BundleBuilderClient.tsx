"use client";

import { useMemo, useState } from "react";
import type { Bundle, StoreSettings } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { formatMoney } from "@/lib/format";
import type { ProductWithVariants } from "@/lib/pricing";
import { useCart } from "./CartProvider";
import { SpotlightCard } from "./motion/SpotlightCard";
import { ProductVisual } from "./ProductVisual";

type SlotPick = {
  productId: number;
  variantId: number;
};

export function BundleBuilderClient({
  bundle,
  products,
  locale,
  settings,
  separateTotal,
}: {
  bundle: Bundle;
  products: ProductWithVariants[];
  locale: Locale;
  settings: StoreSettings;
  separateTotal: number;
}) {
  const dict = getDictionary(locale);
  const { addBundle } = useCart();

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const [picks, setPicks] = useState<Record<string, SlotPick>>(() => {
    const initial: Record<string, SlotPick> = {};
    const usageCount = new Map<number, number>();

    bundle.slots.forEach((slot, slotIndex) => {
      for (const pid of slot.productIds) {
        const prod = productById.get(pid);
        if (!prod || !prod.active) continue;
        const activeVars = prod.variants.filter((v) => v.active && v.stock > 0);
        if (activeVars.length === 0) continue;

        const candidate =
          activeVars.find((v, i) => i === slotIndex % activeVars.length && (usageCount.get(v.id) ?? 0) < v.stock) ??
          activeVars.find((v) => (usageCount.get(v.id) ?? 0) < v.stock);

        if (candidate) {
          usageCount.set(candidate.id, (usageCount.get(candidate.id) ?? 0) + 1);
          initial[slot.key] = { productId: prod.id, variantId: candidate.id };
          break;
        }
      }
    });
    return initial;
  });

  const [added, setAdded] = useState(false);

  const selectedCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const pick of Object.values(picks)) {
      map.set(pick.variantId, (map.get(pick.variantId) ?? 0) + 1);
    }
    return map;
  }, [picks]);

  const completedCount = bundle.slots.filter((s) => Boolean(picks[s.key])).length;
  const allSlotsComplete = completedCount === bundle.slots.length;
  const progressPct =
    bundle.slots.length > 0 ? Math.round((completedCount / bundle.slots.length) * 100) : 100;

  const stockExceeded = useMemo(() => {
    for (const [vid, count] of selectedCounts.entries()) {
      for (const p of products) {
        const v = p.variants.find((x) => x.id === vid);
        if (v && count > v.stock) return true;
      }
    }
    return false;
  }, [selectedCounts, products]);

  const savings = Math.max(0, separateTotal - bundle.price);
  const tagline = locale === "ar" ? bundle.taglineAr : bundle.taglineEn;
  const description = locale === "ar" ? bundle.descriptionAr : bundle.descriptionEn;

  const handleAdd = () => {
    if (!allSlotsComplete || stockExceeded) return;
    const selections = bundle.slots.map((slot) => ({
      slotKey: slot.key,
      productId: picks[slot.key].productId,
      variantId: picks[slot.key].variantId,
    }));
    addBundle(bundle.id, selections, 1, true);
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  };

  return (
    <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
      {/* Left: Visual + Unlocked Free Gifts Card */}
      <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-28">
        <SpotlightCard
          accent={bundle.unlocksTrunkOrganizer ? "amber" : "emerald"}
          lift={false}
          className="group overflow-hidden rounded-[2rem]"
        >
          <div className="aspect-[4/3]">
            <ProductVisual
              slug={bundle.slug}
              name={bundle.name}
              imageUrl={bundle.imageUrl}
              isBundle
              unlocksTrunkOrganizer={bundle.unlocksTrunkOrganizer}
              placeholderLabel={dict.common.placeholderNote}
              className="h-full w-full"
            />
          </div>
        </SpotlightCard>

        {/* Unlocked Free Gifts Preview */}
        <div className="rounded-3xl border border-pine/30 bg-pine/10 p-5 space-y-3">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-pine-text">
            {dict.gifts.title}
          </p>
          <ul className="space-y-2.5 text-sm">
            {settings.freeGameEnabled && (
              <li className="flex items-center gap-3 font-bold text-ink">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-pine text-xs text-white shadow-sm">
                  ✓
                </span>
                <span>{dict.bundles.freeGame}</span>
              </li>
            )}
            {bundle.unlocksTrunkOrganizer && settings.trunkOrganizerEnabled && (
              <li className="flex items-center gap-3 font-bold text-ink">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-ochre text-xs font-extrabold text-[#0b130f] shadow-sm">
                  ✓
                </span>
                <span>{dict.bundles.freeOrganizer}</span>
              </li>
            )}
          </ul>
        </div>
      </div>

      {/* Right: Slot-by-Slot Mix-and-Match Builder */}
      <div className="lg:col-span-7 space-y-6">
        <div className="space-y-2.5">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-ink" dir="ltr">
            {bundle.name}
          </h1>
          <p className="text-base text-ink-muted">{tagline}</p>
          {description && (
            <p className="text-sm text-ink-muted/90 leading-relaxed">{description}</p>
          )}

          <div className="flex flex-wrap items-baseline gap-3 pt-2">
            <span className="text-3xl font-extrabold text-ink">
              {formatMoney(bundle.price, locale)}
            </span>
            {separateTotal > bundle.price && (
              <>
                <span className="text-sm text-ink-muted line-through">
                  {dict.bundles.separateTotal}: {formatMoney(separateTotal, locale)}
                </span>
                <span className="rounded-full border border-ochre/35 bg-ochre/15 px-3 py-1 text-xs font-extrabold text-ochre-dark">
                  {fmt(dict.bundles.youSave, { amount: formatMoney(savings, locale) })}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Live Slot Completion Progress */}
        <div className="rounded-2xl border border-line bg-surface p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-ink-muted">
              {locale === "ar" ? "تجهيز الباندل" : "Bundle progress"}
            </span>
            <span className="text-pine-text">
              {completedCount} / {bundle.slots.length}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-canvas-deep">
            <div
              className="progress-liquid h-full rounded-full bg-gradient-to-r from-pine via-pine-bright to-ochre transition-all duration-400"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Slots */}
        <div className="space-y-4">
          {bundle.slots.map((slot, index) => {
            const slotLabel = locale === "ar" && slot.labelAr ? slot.labelAr : slot.labelEn;
            const currentPick = picks[slot.key];
            const allowedProducts = slot.productIds
              .map((pid) => productById.get(pid))
              .filter((p): p is ProductWithVariants => Boolean(p && p.active));

            const chosenProduct =
              allowedProducts.find((p) => p.id === currentPick?.productId) ?? allowedProducts[0];
            const activeVariants = chosenProduct?.variants.filter((v) => v.active) ?? [];
            const chosenVariant = activeVariants.find((v) => v.id === currentPick?.variantId);

            return (
              <div
                key={slot.key}
                className="surface-card rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold transition-colors ${
                        currentPick
                          ? "bg-pine text-white shadow-sm shadow-pine/25"
                          : "bg-canvas-deep text-ink-muted"
                      }`}
                    >
                      {currentPick ? "✓" : index + 1}
                    </span>
                    <span className="text-sm font-bold text-ink">{slotLabel}</span>
                  </div>
                  {chosenProduct && (
                    <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted" dir="ltr">
                      {chosenProduct.name}
                      {chosenVariant ? ` · ${chosenVariant.name}` : ""}
                    </span>
                  )}
                </div>

                {allowedProducts.length === 0 && (
                  <p className="rounded-xl bg-amber-500/15 border border-amber-500/35 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                    {dict.common.soldOut}
                  </p>
                )}

                {allowedProducts.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {allowedProducts.map((prod) => {
                      const active = chosenProduct?.id === prod.id;
                      const firstVar = prod.variants.find((v) => v.active && v.stock > 0);
                      const prodUnavailable = !firstVar;
                      return (
                        <button
                          key={prod.id}
                          type="button"
                          disabled={prodUnavailable}
                          onClick={() => {
                            if (!firstVar) return;
                            setPicks((prev) => ({
                              ...prev,
                              [slot.key]: { productId: prod.id, variantId: firstVar.id },
                            }));
                          }}
                          className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                            active
                              ? "bg-pine text-white shadow-sm shadow-pine/25"
                              : prodUnavailable
                                ? "border border-line bg-canvas/40 text-ink-muted opacity-45 cursor-not-allowed"
                                : "border border-line bg-canvas text-ink hover:border-pine/50"
                          }`}
                          dir="ltr"
                        >
                          {prod.name}
                        </button>
                      );
                    })}
                  </div>
                )}

                {chosenProduct && (
                  <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                    {activeVariants.map((variant) => {
                      const isThisSlot = currentPick?.variantId === variant.id;
                      const usedElsewhere =
                        (selectedCounts.get(variant.id) ?? 0) - (isThisSlot ? 1 : 0);
                      const disabled = variant.stock - usedElsewhere <= 0;

                      return (
                        <button
                          key={variant.id}
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            setPicks((prev) => ({
                              ...prev,
                              [slot.key]: { productId: chosenProduct.id, variantId: variant.id },
                            }))
                          }
                          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all duration-200 hover:-translate-y-0.5 active:scale-95 ${
                            isThisSlot
                              ? "border-ochre bg-ochre/15 text-ink ring-1 ring-ochre shadow-xs"
                              : disabled
                                ? "border-line opacity-40 cursor-not-allowed text-ink-muted hover:translate-y-0"
                                : "border-line bg-canvas/70 text-ink hover:border-pine/50"
                          }`}
                        >
                          <span
                            className="h-5 w-5 rounded-full ring-1 ring-black/20 dark:ring-white/25 shrink-0"
                            style={{
                              background:
                                variant.pattern === "leaf"
                                  ? `conic-gradient(from 40deg, ${variant.colorHex} 0 25%, ${variant.accentHex || "#2F5A3B"} 25% 55%, #F59E0B 55% 78%, #9E4B32 78% 100%)`
                                  : variant.colorHex,
                            }}
                          />
                          <span dir="ltr">{variant.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Add Bundle Button */}
        <div className="space-y-2 pt-2">
          {!allSlotsComplete && (
            <p className="text-xs font-bold text-ochre-dark">{dict.bundles.incomplete}</p>
          )}
          <button
            type="button"
            disabled={!allSlotsComplete || stockExceeded}
            onClick={handleAdd}
            className={`glare-btn w-full rounded-full px-6 py-4 text-sm font-extrabold ${
              !allSlotsComplete || stockExceeded
                ? "bg-canvas-deep text-ink-muted cursor-not-allowed"
                : added
                  ? "bg-pine text-white shadow-lg shadow-pine/30"
                  : "bg-ochre text-[#0b130f] hover:bg-ochre-hover shadow-xl shadow-ochre/25"
            }`}
          >
            {added
              ? `${dict.common.added} ✓`
              : `${dict.bundles.addBundle} · ${formatMoney(bundle.price, locale)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
