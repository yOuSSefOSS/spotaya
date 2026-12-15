"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Bundle, StoreSettings } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { trackAnalyticsEvent } from "@/lib/analytics";
import {
  deriveBundleVisualHints,
  type CatalogMeta,
} from "@/lib/catalog-relations";
import { formatMoney } from "@/lib/format";
import type { ProductWithVariants } from "@/lib/pricing";
import { CartIcon, CheckIcon } from "./CartIcon";
import { makeBundleKey, MAX_BUNDLE_QTY, useCart } from "./CartProvider";
import { SpotlightCard } from "./motion/SpotlightCard";
import { ProductVisual, type BundleSlotColorPreview } from "./ProductVisual";

type SlotPick = {
  productId: number;
  variantId: number;
};

export function BundleBuilderClient({
  bundle,
  products,
  locale,
  settings,
  catalogMeta,
  separateTotal,
}: {
  bundle: Bundle;
  products: ProductWithVariants[];
  locale: Locale;
  settings: StoreSettings;
  catalogMeta: CatalogMeta;
  separateTotal: number;
}) {
  const dict = getDictionary(locale);
  const router = useRouter();
  const { items, addBundle, closeDrawer } = useCart();

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const variantById = useMemo(() => {
    const map = new Map<number, ProductWithVariants["variants"][number]>();
    for (const p of products) {
      for (const v of p.variants) map.set(v.id, v);
    }
    return map;
  }, [products]);

  const buildMixPicks = () => {
    const next: Record<string, SlotPick> = {};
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
          next[slot.key] = { productId: prod.id, variantId: candidate.id };
          break;
        }
      }
    });
    return next;
  };

  const [picks, setPicks] = useState<Record<string, SlotPick>>(buildMixPicks);
  const [bundleQty, setBundleQty] = useState(1);
  const [added, setAdded] = useState(false);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current);
    };
  }, []);

  // Fire ViewContent analytics
  useEffect(() => {
    trackAnalyticsEvent("ViewContent", {
      contentId: bundle.slug,
      contentName: bundle.name,
      value: bundle.price,
    });
  }, [bundle.slug, bundle.name, bundle.price]);

  // Coordinate sticky mobile CTA bar with WhatsAppFloat
  useEffect(() => {
    document.body.dataset.stickyCta = "true";
    return () => {
      delete document.body.dataset.stickyCta;
    };
  }, []);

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

  const maxBundlesPossible = useMemo(() => {
    if (!allSlotsComplete || selectedCounts.size === 0) return 0;
    let max = MAX_BUNDLE_QTY;
    for (const [vid, countPerBundle] of selectedCounts.entries()) {
      const stock = variantById.get(vid)?.stock ?? 0;
      max = Math.min(max, Math.floor(stock / countPerBundle));
    }
    return Math.max(0, max);
  }, [allSlotsComplete, selectedCounts, variantById]);

  const stockExceeded = allSlotsComplete && (maxBundlesPossible < bundleQty || maxBundlesPossible === 0);

  // Build live slot colorway preview array for ProductVisual
  const bundleSlotColors = useMemo<BundleSlotColorPreview[]>(() => {
    return bundle.slots.map((slot) => {
      const pick = picks[slot.key];
      const v = pick ? variantById.get(pick.variantId) : undefined;
      return {
        colorHex: v?.colorHex ?? "#D9C8A9",
        accentHex: v?.accentHex ?? null,
        pattern: v?.pattern ?? "solid",
      };
    });
  }, [bundle.slots, picks, variantById]);

  // Determine whether presets make sense (2+ slots share a product with 2+ active variants)
  const primaryMultiSlotProduct = useMemo(() => {
    const freq = new Map<number, number>();
    for (const slot of bundle.slots) {
      const pid = slot.productIds[0];
      if (pid) freq.set(pid, (freq.get(pid) ?? 0) + 1);
    }
    for (const [pid, count] of freq.entries()) {
      if (count >= 2) {
        const prod = productById.get(pid);
        if (prod && prod.variants.filter((v) => v.active && v.stock > 0).length >= 2) {
          return prod;
        }
      }
    }
    return null;
  }, [bundle.slots, productById]);

  const applyAllSameColor = (variantId?: number) => {
    if (!primaryMultiSlotProduct) return;
    const firstSlot = bundle.slots.find((s) => s.productIds.includes(primaryMultiSlotProduct.id));
    const targetVarId = variantId ?? (firstSlot ? picks[firstSlot.key]?.variantId : undefined);
    const activeVars = primaryMultiSlotProduct.variants.filter((v) => v.active && v.stock > 0);
    const targetVar = activeVars.find((v) => v.id === targetVarId);
    if (!targetVar) return;

    setPicks((prev) => {
      const next = { ...prev };
      const usage = new Map<number, number>();
      // Seed usage from unrelated slots so aggregate stock stays strictly respected
      for (const slot of bundle.slots) {
        if (slot.productIds.includes(primaryMultiSlotProduct.id)) continue;
        const p = next[slot.key];
        if (p) usage.set(p.variantId, (usage.get(p.variantId) ?? 0) + 1);
      }
      for (const slot of bundle.slots) {
        if (!slot.productIds.includes(primaryMultiSlotProduct.id)) continue;
        if ((usage.get(targetVar.id) ?? 0) < targetVar.stock) {
          next[slot.key] = { productId: primaryMultiSlotProduct.id, variantId: targetVar.id };
          usage.set(targetVar.id, (usage.get(targetVar.id) ?? 0) + 1);
        } else {
          const fallback = activeVars.find((v) => (usage.get(v.id) ?? 0) < v.stock);
          if (fallback) {
            next[slot.key] = { productId: primaryMultiSlotProduct.id, variantId: fallback.id };
            usage.set(fallback.id, (usage.get(fallback.id) ?? 0) + 1);
          }
        }
      }
      return next;
    });
    setBundleQty(1);
  };

  const applyMixPreset = () => {
    setPicks(buildMixPicks());
    setBundleQty(1);
  };

  const savings = Math.max(0, separateTotal - bundle.price);
  const tagline = locale === "ar" ? bundle.taglineAr : bundle.taglineEn;
  const description = locale === "ar" ? bundle.descriptionAr : bundle.descriptionEn;

  const showFreeGame = settings.freeGameEnabled;
  const showTrunkOrganizer = bundle.unlocksTrunkOrganizer && settings.trunkOrganizerEnabled;
  const showGiftsCard = showFreeGame || showTrunkOrganizer;
  const enabledGiftCount = (showFreeGame ? 1 : 0) + (showTrunkOrganizer ? 1 : 0);
  const giftBadgeLabel =
    enabledGiftCount > 0
      ? locale === "ar"
        ? enabledGiftCount === 1
          ? "+هدية"
          : enabledGiftCount === 2
            ? "+هديتين"
            : `+${enabledGiftCount} هدايا`
        : `+${enabledGiftCount} ${enabledGiftCount === 1 ? "GIFT" : "GIFTS"}`
      : null;

  const bundleVisual = useMemo(
    () => deriveBundleVisualHints(bundle, products),
    [bundle, products],
  );

  const handleAdd = () => {
    if (!allSlotsComplete || stockExceeded) return;
    const selections = bundle.slots.map((slot) => ({
      slotKey: slot.key,
      productId: picks[slot.key].productId,
      variantId: picks[slot.key].variantId,
    }));
    addBundle(bundle.id, selections, bundleQty, false);
    trackAnalyticsEvent("AddToCart", {
      contentId: bundle.slug,
      contentName: bundle.name,
      value: bundle.price * bundleQty,
      numItems: bundleQty,
    });
    setAdded(true);
    if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current);
    addedTimerRef.current = window.setTimeout(() => setAdded(false), 1500);
  };

  const handleBuyNow = () => {
    if (!allSlotsComplete || stockExceeded) return;
    const selections = bundle.slots.map((slot) => ({
      slotKey: slot.key,
      productId: picks[slot.key].productId,
      variantId: picks[slot.key].variantId,
    }));
    const bundleKey = makeBundleKey(bundle.id, selections);
    const existingQty = items.find((it) => it.kind === "bundle" && it.key === bundleKey)?.quantity ?? 0;
    const toAdd = Math.max(0, Math.min(bundleQty, maxBundlesPossible - existingQty));
    if (toAdd > 0) {
      addBundle(bundle.id, selections, toAdd, false);
      trackAnalyticsEvent("AddToCart", {
        contentId: bundle.slug,
        contentName: bundle.name,
        value: bundle.price * toAdd,
        numItems: toAdd,
      });
    }
    closeDrawer();
    router.push(`/${locale}/checkout`);
  };

  return (
    <>
      <div className="grid gap-8 lg:gap-10 lg:grid-cols-12 lg:items-start pb-28 md:pb-0">
        {/* Left: Live Visual Preview + Unlocked Free Gifts Card */}
        <div className="min-w-0 lg:col-span-5 space-y-5 lg:sticky lg:top-28">
          <SpotlightCard
            accent={bundle.unlocksTrunkOrganizer ? "amber" : "emerald"}
            lift={false}
            className="group overflow-hidden rounded-[1.75rem] sm:rounded-[2rem]"
          >
            <div className="aspect-[4/3]">
              <ProductVisual
                slug={bundle.slug}
                name={bundle.name}
                imageUrl={bundle.imageUrl}
                isBundle
                unlocksTrunkOrganizer={bundle.unlocksTrunkOrganizer}
                bundleVisualKind={bundleVisual.visualKind}
                bundleIsPro={bundleVisual.isPro}
                bundleGameBoxName={bundleVisual.gameBoxName}
                giftBadgeLabel={giftBadgeLabel}
                bundleSlotColors={bundleSlotColors}
                placeholderLabel={
                  settings.showPlaceholderPhotoNote !== false ? dict.common.placeholderNote : undefined
                }
                className="h-full w-full"
              />
            </div>
          </SpotlightCard>

          {/* Unlocked Free Gifts Preview — hidden completely when disabled in settings */}
          {showGiftsCard && (
            <div className="rounded-3xl border border-pine/30 bg-pine/10 p-5 space-y-3">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-pine-text">
                {dict.gifts.title}
              </p>
              <ul className="space-y-2.5 text-sm">
                {showFreeGame && (
                  <li className="flex items-start gap-3 font-bold text-ink">
                    <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pine text-xs text-white shadow-sm">
                      ✓
                    </span>
                    <div className="space-y-0.5">
                      <span>{dict.bundles.freeGame}</span>
                      {catalogMeta.freeGameNames.length > 0 && (
                        <p className="text-[11px] font-medium text-ink-muted">
                          {fmt(dict.bundles.freeGamesPreview, {
                            games: catalogMeta.freeGameNames.join(" · "),
                          })}
                        </p>
                      )}
                    </div>
                  </li>
                )}
                {showTrunkOrganizer && (
                  <li className="flex items-center gap-3 font-bold text-ink">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ochre text-xs font-extrabold text-[#0b130f] shadow-sm">
                      ✓
                    </span>
                    <span>
                      {fmt(dict.bundles.freeOrganizer, {
                        organizer: catalogMeta.organizerProductName,
                      })}
                    </span>
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>

        {/* Right: Slot-by-Slot Mix-and-Match Builder */}
        <div className="min-w-0 lg:col-span-7 space-y-5 sm:space-y-6">
          <div className="space-y-2.5">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-ink">
              <span dir="ltr" className="inline-block">
                {bundle.name}
              </span>
            </h1>
            <p className="text-base text-ink-muted">{tagline}</p>
            {description && (
              <p className="text-sm text-ink-muted/90 leading-relaxed">{description}</p>
            )}

            <div className="flex flex-wrap items-baseline gap-3 pt-1">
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

          {/* Live Slot Completion Progress + 1-Click Presets */}
          <div className="rounded-2xl border border-line bg-surface p-3.5 sm:p-4 space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-ink-muted">
                  {dict.bundles.builderProgress}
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

            {primaryMultiSlotProduct && (
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  {dict.bundles.quickPresets}:
                </span>
                <button
                  type="button"
                  onClick={applyMixPreset}
                  className="min-h-[44px] rounded-full border border-pine/40 bg-pine/10 px-4 py-1.5 text-xs font-bold text-pine-text hover:bg-pine hover:text-white transition-colors active:scale-95"
                >
                  {dict.bundles.mixPreset}
                </button>
                <button
                  type="button"
                  onClick={() => applyAllSameColor()}
                  className="min-h-[44px] rounded-full border border-line bg-canvas px-4 py-1.5 text-xs font-bold text-ink hover:border-ochre transition-colors active:scale-95"
                >
                  {dict.bundles.sameColorPreset}
                </button>
                <div className="flex items-center gap-0.5">
                  {primaryMultiSlotProduct.variants
                    .filter((v) => v.active)
                    .map((v) => {
                      const isOos = v.stock <= 0;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={isOos}
                          onClick={() => {
                            if (!isOos) applyAllSameColor(v.id);
                          }}
                          title={
                            isOos
                              ? `${v.name} — ${dict.common.soldOut}`
                              : `${dict.bundles.sameColorPreset}: ${v.name}`
                          }
                          aria-label={
                            isOos
                              ? `${v.name} — ${dict.common.soldOut}`
                              : `${dict.bundles.sameColorPreset}: ${v.name}`
                          }
                          className={`inline-flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre ${
                            isOos ? "cursor-not-allowed" : ""
                          }`}
                        >
                          <span
                            className={`relative h-7 w-7 rounded-full ring-1 ring-black/20 dark:ring-white/25 transition-transform ${
                              isOos ? "grayscale opacity-60" : "hover:scale-110 active:scale-95"
                            }`}
                            style={{
                              background: isOos
                                ? "#8E959C"
                                : v.pattern === "leaf"
                                  ? `conic-gradient(from 40deg, ${v.colorHex} 0 25%, ${v.accentHex || "#2F5A3B"} 25% 55%, #F59E0B 55% 78%, #9E4B32 78% 100%)`
                                  : v.colorHex,
                            }}
                          >
                            {isOos && (
                              <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                                <span className="h-[1.5px] w-full -rotate-45 bg-white/85 dark:bg-black/75" />
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
          </div>

          {/* Slots */}
          <div className="space-y-3.5 sm:space-y-4">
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
                <div key={slot.key} className="surface-card rounded-2xl p-4 sm:p-5 space-y-3.5">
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
                      <span
                        className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted truncate max-w-[55%]"
                        dir="ltr"
                      >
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
                            className={`min-h-[44px] rounded-full px-4 py-1.5 text-xs font-bold transition-all active:scale-95 ${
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
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {activeVariants.map((variant) => {
                        const isThisSlot = currentPick?.variantId === variant.id;
                        const usedElsewhere =
                          (selectedCounts.get(variant.id) ?? 0) - (isThisSlot ? 1 : 0);
                        const isOos = variant.stock <= 0;
                        const disabled = isOos || variant.stock - usedElsewhere * bundleQty < bundleQty;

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
                            className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all duration-200 hover:-translate-y-0.5 active:scale-95 ${
                              isThisSlot
                                ? "border-ochre bg-ochre/15 text-ink ring-1 ring-ochre shadow-xs"
                                : disabled
                                  ? "border-line bg-canvas/40 opacity-60 cursor-not-allowed text-ink-muted hover:translate-y-0"
                                  : "border-line bg-canvas/70 text-ink hover:border-pine/50"
                            }`}
                          >
                            <span
                              className={`relative h-5 w-5 rounded-full ring-1 ring-black/20 dark:ring-white/25 shrink-0 ${
                                disabled ? "grayscale" : ""
                              }`}
                              style={{
                                background: disabled
                                  ? "#8E959C"
                                  : variant.pattern === "leaf"
                                    ? `conic-gradient(from 40deg, ${variant.colorHex} 0 25%, ${variant.accentHex || "#2F5A3B"} 25% 55%, #F59E0B 55% 78%, #9E4B32 78% 100%)`
                                    : variant.colorHex,
                              }}
                            >
                              {disabled && (
                                <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                                  <span className="h-[1.5px] w-full -rotate-45 bg-white/85 dark:bg-black/75" />
                                </span>
                              )}
                            </span>
                            <span dir="ltr" className={isOos ? "line-through" : ""}>
                              {variant.name}
                            </span>
                            {isOos && (
                              <span className="text-[10px] font-semibold text-ink-muted">
                                · {dict.common.soldOut}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Quantity + Add Bundle CTA */}
          <div className="space-y-3 pt-2">
            {!allSlotsComplete && (
              <p className="rounded-xl border border-ochre/40 bg-ochre/12 px-3.5 py-2.5 text-xs font-bold text-ochre-dark">
                {dict.bundles.incomplete}
              </p>
            )}
            {stockExceeded && (
              <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs font-bold text-red-600 dark:text-red-300">
                {dict.bundles.stockExceeded}
              </p>
            )}

            <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-ink-muted">{dict.bundles.bundleQty}</span>
                  <div className="inline-flex items-center rounded-full border border-line bg-canvas p-0.5">
                    <button
                      type="button"
                      onClick={() => setBundleQty((q) => Math.max(1, q - 1))}
                      className="h-10 w-10 rounded-full flex items-center justify-center text-lg font-bold text-ink hover:bg-surface hover:text-pine-text transition-colors"
                      aria-label="-"
                    >
                      −
                    </button>
                    <span className="min-w-9 text-center text-sm font-extrabold text-ink">{bundleQty}</span>
                    <button
                      type="button"
                      disabled={bundleQty >= Math.max(1, maxBundlesPossible)}
                      onClick={() => setBundleQty((q) => Math.min(Math.max(1, maxBundlesPossible), q + 1))}
                      className="h-10 w-10 rounded-full flex items-center justify-center text-lg font-bold text-ink hover:bg-surface hover:text-pine-text transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                      aria-label="+"
                    >
                      +
                    </button>
                  </div>
                </div>
                <p className="text-lg font-extrabold text-ink shrink-0">
                  {formatMoney(bundle.price * bundleQty, locale)}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!allSlotsComplete || stockExceeded}
                  onClick={handleAdd}
                  className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border px-5 py-3 text-sm font-extrabold whitespace-nowrap transition-all duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine ${
                    !allSlotsComplete || stockExceeded
                      ? "border-line bg-canvas-deep text-ink-muted cursor-not-allowed"
                      : added
                        ? "border-pine bg-pine text-white shadow-md shadow-pine/25"
                        : "border-line-strong bg-canvas text-ink hover:border-pine hover:bg-pine/10 hover:text-pine-text"
                  }`}
                >
                  {added ? (
                    <>
                      <CheckIcon size={16} />
                      <span>{dict.common.added}</span>
                    </>
                  ) : (
                    <>
                      <CartIcon size={17} strokeWidth={2.05} />
                      <span>{dict.bundles.addBundle}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={!allSlotsComplete || stockExceeded}
                  onClick={handleBuyNow}
                  className={`glare-btn inline-flex min-h-[48px] w-full items-center justify-center rounded-full px-5 py-3 text-sm font-extrabold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre ${
                    !allSlotsComplete || stockExceeded
                      ? "bg-canvas-deep text-ink-muted cursor-not-allowed"
                      : "bg-ochre text-[#0b130f] hover:bg-ochre-hover shadow-lg shadow-ochre/25"
                  }`}
                >
                  {dict.common.buyNow}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Bundle CTA */}
      <div
        data-sticky-cta-bar="md"
        className="md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-line-strong/80 bg-surface/[0.97] backdrop-blur-xl px-3.5 pt-2 safe-pb shadow-[0_-8px_30px_-10px_rgba(0,0,0,0.45)]"
      >
        <div className="mx-auto max-w-lg space-y-2">
          <div className="flex items-center justify-between gap-2 px-1 text-xs">
            <span className="font-bold text-pine-text">
              {completedCount}/{bundle.slots.length} · ×{bundleQty}
            </span>
            <span className="text-sm font-extrabold text-ink shrink-0">
              {formatMoney(bundle.price * bundleQty, locale)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!allSlotsComplete || stockExceeded}
              onClick={handleAdd}
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-extrabold whitespace-nowrap transition-all active:scale-[0.98] ${
                !allSlotsComplete || stockExceeded
                  ? "border-line bg-canvas-deep text-ink-muted cursor-not-allowed"
                  : added
                    ? "border-pine bg-pine text-white shadow-sm shadow-pine/25"
                    : "border-line-strong bg-canvas text-ink hover:border-pine hover:text-pine-text"
              }`}
            >
              {added ? (
                <>
                  <CheckIcon size={14} />
                  <span>{dict.common.added}</span>
                </>
              ) : (
                <>
                  <CartIcon size={15} strokeWidth={2.1} />
                  <span>{dict.common.addToCart}</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={!allSlotsComplete || stockExceeded}
              onClick={handleBuyNow}
              className={`glare-btn inline-flex min-h-[44px] w-full items-center justify-center rounded-full px-3 py-2 text-xs font-extrabold whitespace-nowrap ${
                !allSlotsComplete || stockExceeded
                  ? "bg-canvas-deep text-ink-muted cursor-not-allowed"
                  : "bg-ochre text-[#0b130f] shadow-md shadow-ochre/25"
              }`}
            >
              {dict.common.buyNow}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
