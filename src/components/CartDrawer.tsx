"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { StoreSettings } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { formatMoney } from "@/lib/format";
import { MAX_BUNDLE_QTY, MAX_PRODUCT_QTY, useCart } from "./CartProvider";
import { ProductVisual } from "./ProductVisual";

export function CartDrawer({
  locale,
  settings,
}: {
  locale: Locale;
  settings: StoreSettings;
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
    updateQuantity,
    removeItem,
    applyPromo,
    removePromo,
    selectFreeGame,
    refreshPrice,
  } = useCart();

  const [promoInput, setPromoInput] = useState("");
  const displayedPromo = promoCode ?? promoInput;
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen, closeDrawer]);

  if (!drawerOpen) return null;

  const subtotal = priced?.subtotal ?? 0;
  const threshold = priced?.autoDiscountThreshold ?? settings.autoDiscountThreshold;
  const percent = priced?.autoDiscountPercent ?? settings.autoDiscountPercent;
  const discountUnlocked = subtotal > threshold && percent > 0;
  const progressPct =
    threshold > 0 ? Math.min(100, Math.round((subtotal / (threshold + 1)) * 100)) : 100;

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
        aria-label={dict.nav.close}
        onClick={closeDrawer}
        className="drawer-backdrop fixed inset-0 bg-black/55 backdrop-blur-sm"
      />

      <div className="drawer-panel relative z-10 flex h-full w-full max-w-md flex-col border-s border-line bg-surface shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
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
            className="rounded-full border border-line bg-canvas p-2 text-ink-muted hover:border-pine/50 hover:text-ink transition-all hover:rotate-90 duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre"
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
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M6 7h12l-1 13H7L6 7Z" />
                <path d="M9 7a3 3 0 0 1 6 0" />
              </svg>
            </div>
            <p className="text-base font-bold text-ink">{dict.cart.empty}</p>
            <Link
              href={`/${locale}/shop`}
              onClick={closeDrawer}
              className="glare-btn rounded-full bg-ochre px-7 py-3 text-sm font-extrabold text-[#0b130f] shadow-lg shadow-ochre/20 hover:bg-ochre-hover"
            >
              {dict.cart.emptyCta}
            </Link>
          </div>
        ) : (
          <>
            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {/* Auto-Discount + Free Gift Progress Card */}
              <div className="rounded-2xl border border-line bg-canvas p-4 space-y-3.5">
                {percent > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className={discountUnlocked ? "text-pine-text" : "text-ink"}>
                        {discountUnlocked
                          ? fmt(dict.gifts.discountUnlocked, { percent })
                          : fmt(dict.gifts.discountProgress, {
                              amount: formatMoney(priced?.amountToAutoDiscount ?? threshold + 1, locale),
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

                {/* Bundle-Gated Free Gifts Status */}
                {(settings.freeGameEnabled || settings.trunkOrganizerEnabled) && (
                  <div className="space-y-2.5 pt-2.5 border-t border-line">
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
                                ? dict.gifts.organizerUnavailable
                                : dict.gifts.organizerUnlocked
                              : dict.gifts.organizerLocked}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {pricingError && (
                <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-600 dark:text-red-300">
                  <span className="font-semibold">{dict.checkout.errors.generic}</span>
                  <button
                    type="button"
                    onClick={() => void refreshPrice()}
                    className="rounded-full bg-red-600 px-3 py-1 text-[11px] font-bold text-white shrink-0 hover:bg-red-700"
                  >
                    {locale === "ar" ? "جرّب تاني" : "Retry"}
                  </button>
                </div>
              )}

              {/* Cart Lines */}
              <ul className="divide-y divide-line">
                {(priced?.lines ?? []).map((line) => {
                  const maxLineQty = line.kind === "bundle" ? MAX_BUNDLE_QTY : MAX_PRODUCT_QTY;
                  return (
                    <li key={line.key} className="py-3.5 first:pt-0">
                      <div className="flex gap-3.5">
                        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-line">
                          <ProductVisual
                            slug={line.slug}
                            name={line.name}
                            category={line.category}
                            tier={line.tier}
                            gameType={line.gameType}
                            colorHex={line.colorHex}
                            accentHex={line.accentHex}
                            pattern={line.pattern}
                            imageUrl={line.imageUrl}
                            isBundle={line.kind === "bundle"}
                            unlocksTrunkOrganizer={line.unlocksTrunkOrganizer}
                            compact
                            className="h-full w-full"
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-ink truncate" dir="ltr">
                                {line.name}
                              </p>
                              {line.variantName && (
                                <p className="text-xs text-ink-muted" dir="ltr">
                                  {line.variantName}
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
                                <li key={`${c.slotLabel}-${idx}`} className="truncate" dir="ltr">
                                  <span className="font-semibold text-ink/80">{c.slotLabel}:</span>{" "}
                                  <span>{c.variantName}</span>
                                </li>
                              ))}
                            </ul>
                          )}

                          {line.issue && (
                            <p className="mt-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-red-600 dark:text-red-300">
                              {line.issue.code === "insufficient_stock"
                                ? fmt(dict.cart.issues.insufficient_stock, { n: line.issue.available ?? 0 })
                                : dict.cart.issues[line.issue.code]}
                            </p>
                          )}

                          <div className="mt-2.5 flex items-center justify-between">
                            <div className="inline-flex items-center rounded-full border border-line bg-canvas p-0.5">
                              <button
                                type="button"
                                onClick={() => updateQuantity(line.key, line.quantity - 1)}
                                className="h-7 w-7 rounded-full flex items-center justify-center text-sm font-bold text-ink hover:bg-surface hover:text-pine-text transition-colors"
                                aria-label="-"
                              >
                                −
                              </button>
                              <span className="min-w-6 text-center text-xs font-extrabold text-ink">
                                {line.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={line.quantity >= maxLineQty}
                                onClick={() => updateQuantity(line.key, line.quantity + 1)}
                                className="h-7 w-7 rounded-full flex items-center justify-center text-sm font-bold text-ink hover:bg-surface hover:text-pine-text transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                                aria-label="+"
                              >
                                +
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeItem(line.key)}
                              className="text-xs font-semibold text-ink-muted hover:text-red-500 transition-colors"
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
                        value={freeGameProductId ?? ""}
                        onChange={(e) =>
                          selectFreeGame(e.target.value ? Number(e.target.value) : null)
                        }
                        className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink focus:border-pine focus:outline-none"
                      >
                        <option value="">{dict.gifts.teamPick}</option>
                        {priced.availableFreeGames.map((g) => (
                          <option key={g.productId} value={g.productId}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <ul className="space-y-2">
                    {priced.gifts.map((gift) => (
                      <li key={gift.giftKind} className="flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="rounded-full bg-ochre/20 px-2 py-0.5 text-[10px] font-extrabold text-ochre-dark shrink-0">
                            {dict.common.free}
                          </span>
                          <span className="font-bold text-ink truncate" dir="ltr">
                            {gift.name}
                          </span>
                        </div>
                        <span className="text-ink-muted line-through shrink-0">
                          {formatMoney(gift.worth, locale)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Promo Code Form */}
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
                    className="flex-1 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider text-ink placeholder:normal-case placeholder:tracking-normal placeholder:text-ink-muted focus:border-pine focus:bg-surface focus:outline-none transition-colors"
                  />
                  {promoCode ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPromoInput("");
                        removePromo();
                      }}
                      className="rounded-xl border border-line bg-canvas px-3.5 py-2 text-xs font-bold text-ink-muted hover:text-ink transition-colors"
                    >
                      {dict.cart.removePromo}
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="rounded-xl bg-ink px-4 py-2 text-xs font-bold text-ink-inv hover:bg-pine hover:text-white transition-colors"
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
            </div>

            {/* Footer Totals & Checkout CTA */}
            <div className="border-t border-line bg-canvas/80 px-5 py-4 space-y-3.5">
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
                  <span>{dict.cart.shippingAtCheckout}</span>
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
                  onClick={closeDrawer}
                  aria-disabled={!priced || loading || priced.hasIssues}
                  className={`glare-btn flex items-center justify-center rounded-full px-6 py-3.5 text-sm font-extrabold ${
                    !priced || loading || priced.hasIssues
                      ? "bg-canvas-deep text-ink-muted pointer-events-none opacity-60"
                      : "bg-ochre text-[#0b130f] hover:bg-ochre-hover shadow-lg shadow-ochre/25"
                  }`}
                >
                  {dict.cart.checkout}
                </Link>
                <button
                  type="button"
                  onClick={closeDrawer}
                  className="text-center text-xs font-semibold text-ink-muted hover:text-ink py-1 transition-colors"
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
