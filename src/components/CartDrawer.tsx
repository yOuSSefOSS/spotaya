"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Category, ChairTier, GameType, Pattern, StoreSettings } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { trackAnalyticsEvent } from "@/lib/analytics";
import type { CatalogMeta } from "@/lib/catalog-relations";
import { formatMoney } from "@/lib/format";
import { MAX_BUNDLE_QTY, MAX_PRODUCT_QTY, useCart } from "./CartProvider";
import { CartIcon } from "./CartIcon";
import { ProductVisual } from "./ProductVisual";

export type CartUpsellProduct = {
  productId: number;
  variantId: number;
  slug: string;
  name: string;
  category: Category;
  tier: ChairTier | null;
  gameType: GameType | null;
  price: number;
  variantName: string;
  colorHex: string;
  accentHex: string | null;
  pattern: Pattern;
  imageUrl: string | null;
};

const FOCUSABLE_SELECTOR =
  'a[href]:not([tabindex="-1"]), button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

export function CartDrawer({
  locale,
  settings,
  catalogMeta,
  upsellProducts = [],
}: {
  locale: Locale;
  settings: StoreSettings;
  catalogMeta: CatalogMeta;
  upsellProducts?: CartUpsellProduct[];
}) {
  const dict = getDictionary(locale);
  const {
    items,
    priced,
    loading,
    pricingError,
    drawerOpen,
    promoCode,
    freeGameProductId,
    closeDrawer,
    addProduct,
    updateQuantity,
    removeItem,
    applyPromo,
    removePromo,
    selectFreeGame,
    refreshPrice,
  } = useCart();

  const [promoInput, setPromoInput] = useState("");
  const displayedPromo = promoCode ?? promoInput;
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  // Focus trap + Escape close + body scroll lock + focus restoration
  useEffect(() => {
    if (!drawerOpen) return;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeDrawer();
        return;
      }
      if (e.key === "Tab" && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !panelRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !panelRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      restoreFocusRef.current?.focus();
    };
  }, [drawerOpen, closeDrawer]);

  const subtotal = priced?.subtotal ?? 0;
  const productSubtotal = useMemo(
    () =>
      (priced?.lines ?? [])
        .filter((l) => l.kind === "product" && !l.issue)
        .reduce((sum, l) => sum + l.lineTotal, 0),
    [priced],
  );
  const threshold = priced?.autoDiscountThreshold ?? settings.autoDiscountThreshold;
  const percent = priced?.autoDiscountPercent ?? settings.autoDiscountPercent;
  const showAutoDiscountBar = percent > 0 && (!priced?.hasAnyBundle || productSubtotal > 0);
  const discountUnlocked = showAutoDiscountBar && productSubtotal > threshold;
  const amountNeeded =
    priced?.amountToAutoDiscount ??
    (showAutoDiscountBar ? Math.max(0, threshold + 1 - productSubtotal) : 0);

  // Compute relevant 1-tap upsell suggestions (not already in cart, prioritized to help hit > 700 EGP)
  const visibleUpsells = useMemo(() => {
    if (upsellProducts.length === 0) return [];
    const inCartProductIds = new Set(
      items.filter((i) => i.kind === "product").map((i) => i.productId),
    );
    const candidates = upsellProducts.filter((u) => !inCartProductIds.has(u.productId));
    if (candidates.length === 0) return [];

    // If below auto-discount threshold, prioritize items closest to unlocking it (e.g. games & tables)
    if (!discountUnlocked && amountNeeded > 0) {
      return [...candidates]
        .sort((a, b) => {
          const aDiff = Math.abs(a.price - amountNeeded);
          const bDiff = Math.abs(b.price - amountNeeded);
          return aDiff - bDiff;
        })
        .slice(0, 4);
    }

    return candidates.slice(0, 3);
  }, [upsellProducts, items, discountUnlocked, amountNeeded]);

  if (!drawerOpen) return null;

  const progressPct =
    threshold > 0 ? Math.min(100, Math.round((productSubtotal / (threshold + 1)) * 100)) : 100;

  const promoMessage = (() => {
    if (!priced || priced.promo.status === "none") return null;
    const st = priced.promo.status;
    if (st === "applied" && priced.promo.code) {
      return { ok: true, text: fmt(dict.cart.promo.applied, { code: priced.promo.code }) };
    }
    if (st === "not_better") {
      return { ok: false, text: fmt(dict.cart.promo.not_better, { percent }) };
    }
    if (st === "min_subtotal") {
      return {
        ok: false,
        text: fmt(dict.cart.promo.min_subtotal, {
          amount: formatMoney(priced.promo.minSubtotal ?? 0, locale),
        }),
      };
    }
    return { ok: false, text: dict.cart.promo[st] };
  })();

  const handlePromoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayedPromo.trim()) return;
    applyPromo(displayedPromo);
  };

  const checkoutDisabled = !priced || loading || priced.hasIssues;
  const showGiftSection = settings.freeGameEnabled || settings.trunkOrganizerEnabled;
  const freeShippingThreshold = Math.max(0, settings.freeShippingThreshold ?? 0);
  const freeShippingUnlocked =
    freeShippingThreshold > 0 && subtotal > 0 && subtotal >= freeShippingThreshold;
  const amountToFreeShipping =
    freeShippingThreshold > 0 ? Math.max(0, freeShippingThreshold - subtotal) : 0;
  const showProgressCard = showAutoDiscountBar || freeShippingThreshold > 0 || showGiftSection;
  const surpriseEnabled = settings.surpriseMeGiftEnabled !== false;
  const chosenExplicitGame =
    freeGameProductId !== null
      ? priced?.availableFreeGames.find((g) => g.productId === freeGameProductId) ?? null
      : null;
  const selectGameValue =
    chosenExplicitGame?.productId ??
    (surpriseEnabled ? "" : (priced?.selectedFreeGameId ?? priced?.availableFreeGames[0]?.productId ?? ""));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={dict.cart.title}
    >
      <button
        type="button"
        data-no-spark="true"
        tabIndex={-1}
        aria-label={dict.nav.close}
        onClick={closeDrawer}
        className="drawer-backdrop fixed inset-0 bg-black/60 backdrop-blur-sm"
      />

      <div
        ref={panelRef}
        className="drawer-panel relative z-10 flex h-[100dvh] w-full max-w-md flex-col border-s border-line bg-surface shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-line px-4 sm:px-5 py-3.5 sm:py-4">
          <div className="flex items-center gap-2.5">
            <CartIcon size={20} strokeWidth={2.05} className="text-pine-text" />
            <h2 className="text-lg font-extrabold tracking-tight text-ink">{dict.cart.title}</h2>
            {priced && priced.itemCount > 0 && (
              <span className="rounded-full bg-pine/15 px-2.5 py-0.5 text-xs font-extrabold text-pine-text">
                {priced.itemCount}
              </span>
            )}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={closeDrawer}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-canvas text-ink-muted hover:border-pine/50 hover:text-ink transition-all hover:rotate-90 duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre"
            aria-label={dict.nav.close}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {/* Empty Cart State */}
        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center gap-5">
            <div className="h-20 w-20 rounded-3xl border border-line bg-canvas flex items-center justify-center text-pine-text shadow-inner">
              <CartIcon size={34} strokeWidth={1.75} />
            </div>
            <p className="text-base font-bold text-ink">{dict.cart.empty}</p>
            <Link
              href={`/${locale}/shop`}
              onClick={closeDrawer}
              className="glare-btn inline-flex min-h-[46px] items-center justify-center rounded-full bg-ochre px-7 py-3 text-sm font-extrabold text-[#0b130f] shadow-lg shadow-ochre/20 hover:bg-ochre-hover"
            >
              {dict.cart.emptyCta}
            </Link>
          </div>
        ) : (
          <>
            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-5">
              {/* Auto-Discount + Free Gift Progress Card */}
              {showProgressCard && (
                <div className="rounded-2xl border border-line bg-canvas p-4 space-y-3.5">
                  {showAutoDiscountBar && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold gap-2">
                        <span className={discountUnlocked ? "text-pine-text" : "text-ink"}>
                          {discountUnlocked
                            ? fmt(dict.gifts.discountUnlocked, { percent })
                            : fmt(dict.gifts.discountProgress, {
                                amount: formatMoney(amountNeeded, locale),
                                percent,
                              })}
                        </span>
                        <span className={discountUnlocked ? "text-pine-text" : "text-ochre-dark"}>
                          {progressPct}%
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-valuenow={progressPct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="h-2.5 w-full overflow-hidden rounded-full bg-canvas-deep border border-line/60"
                      >
                        <div
                          className={`progress-liquid h-full rounded-full transition-all duration-500 ${
                            discountUnlocked
                              ? "bg-gradient-to-r from-pine via-pine-bright to-pine"
                              : "bg-gradient-to-r from-ochre via-ochre-bright to-ochre"
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {freeShippingThreshold > 0 && (
                    <div
                      className={`flex items-center justify-between gap-2 text-xs font-bold ${
                        percent > 0 ? "pt-2.5 border-t border-line" : ""
                      }`}
                    >
                      <span className={freeShippingUnlocked ? "text-pine-text" : "text-ink-muted"}>
                        {freeShippingUnlocked
                          ? dict.gifts.freeShippingUnlocked
                          : fmt(dict.gifts.freeShippingProgress, {
                              amount: formatMoney(amountToFreeShipping, locale),
                            })}
                      </span>
                      {freeShippingUnlocked && (
                        <span className="rounded-full bg-pine/15 px-2 py-0.5 text-[10px] font-extrabold text-pine-text shrink-0">
                          {dict.common.free}
                        </span>
                      )}
                    </div>
                  )}

                  {showGiftSection && (
                    <div
                      className={`space-y-2.5 ${
                        percent > 0 || freeShippingThreshold > 0 ? "pt-2.5 border-t border-line" : ""
                      }`}
                    >
                      {settings.freeGameEnabled && (
                        <div className="flex items-start gap-2.5 text-xs">
                          <span
                            className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                              priced?.freeGameUnlocked
                                ? "bg-pine text-white shadow-sm shadow-pine/30"
                                : "bg-canvas-deep text-ink-muted"
                            }`}
                          >
                            {priced?.freeGameUnlocked ? "✓" : "1"}
                          </span>
                          <div className="flex-1">
                            <p className={priced?.freeGameUnlocked ? "font-bold text-pine-text" : "text-ink-muted"}>
                              {priced?.freeGameUnlocked ? dict.gifts.gameUnlocked : dict.gifts.gameLocked}
                            </p>
                            {!priced?.freeGameUnlocked && (
                              <Link
                                href={`/${locale}/bundles`}
                                onClick={closeDrawer}
                                className="inline-block mt-0.5 text-[11px] font-bold text-ochre-dark hover:underline"
                              >
                                {dict.home.bundlesCta}{" "}
                                <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span>
                              </Link>
                            )}
                          </div>
                        </div>
                      )}

                      {settings.trunkOrganizerEnabled && (
                        <div className="flex items-start gap-2.5 text-xs">
                          <span
                            className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                              priced?.trunkOrganizerUnlocked
                                ? "bg-ochre text-[#0b130f] shadow-sm shadow-ochre/30"
                                : "bg-canvas-deep text-ink-muted"
                            }`}
                          >
                            {priced?.trunkOrganizerUnlocked ? "✓" : "2"}
                          </span>
                          <div className="flex-1">
                            <p
                              className={
                                priced?.trunkOrganizerUnlocked ? "font-bold text-pine-text" : "text-ink-muted"
                              }
                            >
                              {priced?.trunkOrganizerUnlocked
                                ? priced.trunkOrganizerOutOfStock
                                  ? fmt(dict.gifts.organizerUnavailable, {
                                      organizer: catalogMeta.organizerProductName,
                                    })
                                  : fmt(dict.gifts.organizerUnlocked, {
                                      organizer: catalogMeta.organizerProductName,
                                    })
                                : fmt(dict.gifts.organizerLocked, {
                                    bundle: catalogMeta.organizerBundleName,
                                    organizer: catalogMeta.organizerProductName,
                                  })}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* 1-Tap In-Cart Upsell Strip */}
              {settings.cartUpsellEnabled !== false && visibleUpsells.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                      {!discountUnlocked && percent > 0 && amountNeeded > 0
                        ? fmt(dict.cart.upsellBoost, {
                            amount: formatMoney(amountNeeded, locale),
                            percent,
                          })
                        : dict.cart.upsellTitle}
                    </p>
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
                    {visibleUpsells.map((u) => (
                      <div
                        key={u.variantId}
                        className="shrink-0 w-56 rounded-2xl border border-line bg-canvas/85 p-2.5 flex items-center gap-2.5"
                      >
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-line">
                          <ProductVisual
                            slug={u.slug}
                            name={u.name}
                            category={u.category}
                            tier={u.tier}
                            gameType={u.gameType}
                            colorHex={u.colorHex}
                            accentHex={u.accentHex}
                            pattern={u.pattern}
                            imageUrl={u.imageUrl}
                            compact
                            className="h-full w-full"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-[11px] font-bold text-ink truncate">
                            <span dir="ltr">{u.name}</span>
                          </p>
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-extrabold text-pine-text shrink-0">
                              {formatMoney(u.price, locale)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                addProduct(u.productId, u.variantId, 1, false);
                                trackAnalyticsEvent("AddToCart", {
                                  contentId: u.slug,
                                  contentName: u.name,
                                  value: u.price,
                                  numItems: 1,
                                });
                              }}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-ochre px-3.5 py-2 text-[11px] font-extrabold text-[#0b130f] hover:bg-ochre-hover active:scale-95 transition-transform shrink-0"
                            >
                              {dict.cart.quickAdd}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {pricingError && (
                <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-600 dark:text-red-300">
                  <span className="font-semibold">{dict.checkout.errors.generic}</span>
                    <button
                      type="button"
                      onClick={() => void refreshPrice()}
                      className="rounded-full bg-red-600 px-3 py-1.5 text-[11px] font-bold text-white shrink-0 hover:bg-red-700"
                    >
                      {dict.common.retry}
                    </button>
                </div>
              )}

              {/* Cart Lines */}
              <ul className="divide-y divide-line">
                {(priced?.lines ?? []).map((line) => {
                  const maxLineQty = line.kind === "bundle" ? MAX_BUNDLE_QTY : MAX_PRODUCT_QTY;
                  const displayName =
                    line.issue?.code === "unavailable" &&
                    (line.name === "Unavailable item" || line.name === "Unavailable bundle")
                      ? line.kind === "bundle"
                        ? dict.common.unavailableBundle
                        : dict.common.unavailableItem
                      : line.name;

                  return (
                    <li key={line.key} className="py-3.5 first:pt-0">
                      <div className="flex gap-3">
                        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-line">
                          <ProductVisual
                            slug={line.slug}
                            name={displayName}
                            category={line.category}
                            tier={line.tier}
                            gameType={line.gameType}
                            colorHex={line.colorHex}
                            accentHex={line.accentHex}
                            pattern={line.pattern}
                            imageUrl={line.imageUrl}
                            isBundle={line.kind === "bundle"}
                            unlocksTrunkOrganizer={line.unlocksTrunkOrganizer}
                            bundleVisualKind={line.bundleVisualKind}
                            bundleIsPro={line.bundleIsPro}
                            bundleGameBoxName={line.bundleGameBoxName}
                            giftBadgeLabel={null}
                            compact
                            className="h-full w-full"
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-ink truncate">
                                <span dir={line.issue?.code === "unavailable" ? undefined : "ltr"}>
                                  {displayName}
                                </span>
                              </p>
                              {line.variantName && (
                                <p className="text-xs text-ink-muted">
                                  <span dir="ltr">{line.variantName}</span>
                                </p>
                              )}
                            </div>
                            <p className="text-sm font-extrabold text-ink shrink-0">
                              {formatMoney(line.lineTotal, locale)}
                            </p>
                          </div>

                          {line.components && line.components.length > 0 && (
                            <ul className="mt-1.5 space-y-0.5 text-[11px] text-ink-muted">
                              {line.components.map((c, idx) => (
                                <li key={`${c.slotLabel}-${idx}`} className="truncate">
                                  <span className="font-semibold text-ink/80">
                                    {locale === "ar" && c.slotLabelAr ? c.slotLabelAr : c.slotLabel}:
                                  </span>{" "}
                                  <span dir="ltr">
                                    {c.productName} · {c.variantName}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}

                          {line.issue && (
                            <p className="mt-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-red-600 dark:text-red-300">
                              {dict.cart.issues[line.issue.code]}
                            </p>
                          )}

                          <div className="mt-2.5 flex items-center justify-between">
                            <div className="inline-flex items-center rounded-full border border-line bg-canvas p-0.5">
                              <button
                                type="button"
                                onClick={() => updateQuantity(line.key, line.quantity - 1)}
                                className="h-11 w-11 rounded-full flex items-center justify-center text-base font-bold text-ink hover:bg-surface hover:text-pine-text transition-colors"
                                aria-label="-"
                              >
                                −
                              </button>
                              <span className="min-w-7 text-center text-xs font-extrabold text-ink">
                                {line.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={line.quantity >= maxLineQty}
                                onClick={() => updateQuantity(line.key, line.quantity + 1)}
                                className="h-11 w-11 rounded-full flex items-center justify-center text-base font-bold text-ink hover:bg-surface hover:text-pine-text transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                                aria-label="+"
                              >
                                +
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeItem(line.key)}
                              className="min-h-[44px] px-3 text-xs font-semibold text-ink-muted hover:text-red-500 transition-colors"
                            >
                              {dict.common.remove}
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Unlocked Free Gifts + Free Game Selector */}
              {priced && priced.gifts.length > 0 && (
                <div className="rounded-2xl border border-pine/30 bg-pine/10 p-4 space-y-3">
                  <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-pine-text">
                    {dict.gifts.title}
                  </p>

                  {priced.freeGameUnlocked && priced.availableFreeGames.length > 0 && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-ink">
                        {dict.gifts.chooseGame}
                      </label>
                      <select
                        value={selectGameValue}
                        onChange={(e) =>
                          selectFreeGame(e.target.value ? Number(e.target.value) : null)
                        }
                        className="w-full min-h-[42px] rounded-xl border border-line bg-surface px-3 py-2 text-base sm:text-xs font-semibold text-ink focus:border-pine focus:outline-none"
                      >
                        {surpriseEnabled && <option value="">{dict.gifts.teamPick}</option>}
                        {priced.availableFreeGames.map((g) => (
                          <option key={g.productId} value={g.productId}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <ul className="space-y-2">
                    {priced.gifts.map((gift) => {
                      const isSurpriseGame =
                        gift.giftKind === "free_game" &&
                        surpriseEnabled &&
                        !chosenExplicitGame;
                      const label = isSurpriseGame
                        ? dict.gifts.surpriseGiftLabel
                        : gift.giftKind === "free_game" && chosenExplicitGame
                          ? chosenExplicitGame.name
                          : gift.name;
                      return (
                        <li key={gift.giftKind} className="flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="rounded-full bg-ochre/20 px-2 py-0.5 text-[10px] font-extrabold text-ochre-dark shrink-0">
                              {dict.gifts.freeBadge}
                            </span>
                            <span
                              className="font-bold text-ink truncate"
                              dir={isSurpriseGame ? undefined : "ltr"}
                            >
                              {label}
                            </span>
                          </div>
                          <span className="text-ink-muted line-through shrink-0">
                            {formatMoney(
                              gift.giftKind === "free_game" && chosenExplicitGame
                                ? chosenExplicitGame.price
                                : gift.worth,
                              locale,
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Promo Code Form */}
              {settings.promoCodesEnabled !== false && (
                <form onSubmit={handlePromoSubmit} className="space-y-1.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={displayedPromo}
                      onChange={(e) => {
                        if (promoCode) removePromo();
                        setPromoInput(e.target.value.toUpperCase());
                      }}
                      placeholder={dict.cart.promoPlaceholder}
                      className="flex-1 min-h-[44px] rounded-xl border border-line bg-canvas px-3.5 py-2 text-base sm:text-xs font-bold uppercase tracking-wider text-ink placeholder:normal-case placeholder:tracking-normal placeholder:text-ink-muted focus:border-pine focus:bg-surface focus:outline-none transition-colors"
                    />
                    {promoCode ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPromoInput("");
                          removePromo();
                        }}
                        className="min-h-[44px] rounded-xl border border-line bg-canvas px-3.5 py-2 text-xs font-bold text-ink-muted hover:text-ink transition-colors"
                      >
                        {dict.cart.removePromo}
                      </button>
                    ) : (
                      <button
                        type="submit"
                        className="min-h-[44px] rounded-xl bg-ink px-4 py-2 text-xs font-bold text-ink-inv hover:bg-pine hover:text-white transition-colors"
                      >
                        {dict.cart.apply}
                      </button>
                    )}
                  </div>
                  {promoMessage && (
                    <p className={`text-xs font-semibold ${promoMessage.ok ? "text-pine-text" : "text-ochre-dark"}`}>
                      {promoMessage.text}
                    </p>
                  )}
                </form>
              )}
            </div>

            {/* Footer Totals & Checkout CTA */}
            <div className="border-t border-line bg-canvas/90 px-4 sm:px-5 pt-4 safe-pb space-y-3.5">
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-ink-muted">
                  <span>{dict.cart.subtotal}</span>
                  <span className="font-bold text-ink">{formatMoney(subtotal, locale)}</span>
                </div>

                {priced && priced.autoDiscount > 0 && (
                  <div className="flex justify-between text-pine-text">
                    <span>
                      {fmt(dict.cart.autoDiscount, {
                        percent: priced.autoDiscountPercent,
                        threshold: formatMoney(priced.autoDiscountThreshold, locale),
                      })}
                    </span>
                    <span className="font-bold">−{formatMoney(priced.autoDiscount, locale)}</span>
                  </div>
                )}

                {priced && priced.promoDiscount > 0 && priced.promo.code && (
                  <div className="flex justify-between text-pine-text">
                    <span>{fmt(dict.cart.promoDiscount, { code: priced.promo.code })}</span>
                    <span className="font-bold">−{formatMoney(priced.promoDiscount, locale)}</span>
                  </div>
                )}

                <div className="flex justify-between text-xs text-ink-muted">
                  <span>{dict.cart.shipping}</span>
                  <span className={freeShippingUnlocked ? "font-bold text-pine-text" : ""}>
                    {freeShippingUnlocked ? dict.cart.freeShipping : dict.cart.shippingAtCheckout}
                  </span>
                </div>

                <div className="flex justify-between border-t border-line pt-2.5 text-base font-extrabold text-ink">
                  <span>{dict.cart.total}</span>
                  <span>
                    {loading && !priced
                      ? dict.common.loading
                      : formatMoney(
                          Math.max(0, subtotal - (priced?.autoDiscount ?? 0) - (priced?.promoDiscount ?? 0)),
                          locale,
                        )}
                  </span>
                </div>
              </div>

              <div className="grid gap-2">
                <Link
                  href={`/${locale}/checkout`}
                  tabIndex={checkoutDisabled ? -1 : undefined}
                  aria-disabled={checkoutDisabled}
                  onClick={(e) => {
                    if (checkoutDisabled) {
                      e.preventDefault();
                      return;
                    }
                    closeDrawer();
                  }}
                  className={`glare-btn flex min-h-[48px] items-center justify-center rounded-full px-6 py-3.5 text-sm font-extrabold ${
                    checkoutDisabled
                      ? "bg-canvas-deep text-ink-muted pointer-events-none opacity-60"
                      : "bg-ochre text-[#0b130f] hover:bg-ochre-hover shadow-lg shadow-ochre/25"
                  }`}
                >
                  {dict.cart.checkout}
                </Link>
                <button
                  type="button"
                  onClick={closeDrawer}
                  className="min-h-[44px] text-center text-xs font-semibold text-ink-muted hover:text-ink py-1 transition-colors"
                >
                  {dict.cart.continue}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
