"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { StoreSettings } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { deriveShortChairName, type CatalogMeta } from "@/lib/catalog-relations";
import { formatMoney, getUploadThumbUrl } from "@/lib/format";
import { getVariantGalleryPhotos } from "@/lib/official-catalog-media";
import type { ProductWithVariants } from "@/lib/pricing";
import { CartIcon, CheckIcon } from "./CartIcon";
import { useCart } from "./CartProvider";
import { SpotlightCard } from "./motion/SpotlightCard";
import { ColorSwatch, ProductVisual } from "./ProductVisual";

export type UpsellBundleSummary = {
  slug: string;
  name: string;
  price: number;
  unlocksTrunkOrganizer: boolean;
  contentsSummary: string;
};

export function ProductDetailClient({
  product,
  locale,
  settings,
  catalogMeta,
  upsellBundle,
  organizerBundle,
  initialVariantId,
}: {
  product: ProductWithVariants;
  locale: Locale;
  settings: StoreSettings;
  catalogMeta: CatalogMeta;
  upsellBundle?: UpsellBundleSummary | null;
  organizerBundle?: UpsellBundleSummary | null;
  initialVariantId?: number | null;
}) {
  const dict = getDictionary(locale);
  const router = useRouter();
  const { items, addProduct, closeDrawer } = useCart();

  const activeVariants = product.variants.filter((v) => v.active);
  const requestedVariant = initialVariantId
    ? activeVariants.find((v) => v.id === initialVariantId)
    : undefined;
  const defaultVariant = requestedVariant ?? activeVariants.find((v) => v.stock > 0) ?? activeVariants[0];
  const [selectedId, setSelectedId] = useState<number>(defaultVariant?.id ?? 0);
  const [qty, setQty] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const touchStartX = useRef<number | null>(null);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current);
    };
  }, []);

  const selected = activeVariants.find((v) => v.id === selectedId) ?? defaultVariant;
  const maxStock = selected?.stock ?? 0;
  const inStock = Boolean(selected && maxStock > 0 && !product.giftOnly);

  const tagline = locale === "ar" ? product.taglineAr : product.taglineEn;
  const description = locale === "ar" ? product.descriptionAr : product.descriptionEn;

  const maxQty = Math.min(50, Math.max(1, maxStock));
  const arrow = locale === "ar" ? "←" : "→";
  const hasAnyGiftFeature = settings.freeGameEnabled || settings.trunkOrganizerEnabled;

  // Build color-isolated multi-photo gallery slides strictly for the currently selected colorway
  const galleryPhotos = getVariantGalleryPhotos(product, selected);

  const safeSlideIndex = Math.min(activeSlide, Math.max(0, galleryPhotos.length - 1));
  const currentPhotoUrl = galleryPhotos[safeSlideIndex] ?? null;

  // Fire ViewContent analytics once per product visit
  useEffect(() => {
    trackAnalyticsEvent("ViewContent", {
      contentId: product.slug,
      contentName: product.name,
      value: product.price,
    });
  }, [product.slug, product.name, product.price]);

  // Coordinate sticky mobile Add-to-Cart bar with WhatsAppFloat
  useEffect(() => {
    if (product.giftOnly) return;
    document.body.dataset.stickyCta = "true";
    return () => {
      delete document.body.dataset.stickyCta;
    };
  }, [product.giftOnly]);

  // Close zoom modal on Escape
  useEffect(() => {
    if (!zoomOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomOpen(false);
      if (galleryPhotos.length > 1) {
        if (e.key === "ArrowRight") setActiveSlide((i) => (i + 1) % galleryPhotos.length);
        if (e.key === "ArrowLeft")
          setActiveSlide((i) => (i - 1 + galleryPhotos.length) % galleryPhotos.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomOpen, galleryPhotos.length]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || galleryPhotos.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 36) return;
    const isRtl = locale === "ar";
    const nextDir = isRtl ? delta > 0 : delta < 0;
    setActiveSlide((i) =>
      nextDir ? (i + 1) % galleryPhotos.length : (i - 1 + galleryPhotos.length) % galleryPhotos.length,
    );
  };

  const handleAdd = () => {
    if (!selected || !inStock) return;
    const count = Math.min(qty, maxQty);
    addProduct(product.id, selected.id, count, false);
    trackAnalyticsEvent("AddToCart", {
      contentId: product.slug,
      contentName: `${product.name} - ${selected.name}`,
      value: product.price * count,
      numItems: count,
    });
    setJustAdded(true);
    if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current);
    addedTimerRef.current = window.setTimeout(() => setJustAdded(false), 1500);
  };

  const handleBuyNow = () => {
    if (!selected || !inStock) return;
    const count = Math.min(qty, maxQty);
    const existingQty =
      items.find(
        (it) => it.kind === "product" && it.productId === product.id && it.variantId === selected.id,
      )?.quantity ?? 0;
    const toAdd = Math.max(0, Math.min(count, maxStock - existingQty));
    if (toAdd > 0) {
      addProduct(product.id, selected.id, toAdd, false);
      trackAnalyticsEvent("AddToCart", {
        contentId: product.slug,
        contentName: `${product.name} - ${selected.name}`,
        value: product.price * toAdd,
        numItems: toAdd,
      });
    }
    closeDrawer();
    router.push(`/${locale}/checkout`);
  };

  const codMaxFormatted = formatMoney(settings.codDirectMax, locale);

  return (
    <>
      <div className="grid gap-8 lg:gap-10 lg:grid-cols-12 lg:items-start pb-28 md:pb-0">
        {/* Visual / Swipeable Multi-Photo Gallery */}
        <div className="min-w-0 lg:col-span-6 space-y-3.5 lg:sticky lg:top-28">
          <SpotlightCard
            accent={product.tier === "pro" ? "amber" : "emerald"}
            lift={false}
            className="group overflow-hidden rounded-[1.75rem] sm:rounded-[2rem]"
          >
            <div
              className="relative aspect-[4/3] select-none"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              <ProductVisual
                slug={product.slug}
                name={product.name}
                category={product.category}
                tier={product.tier}
                gameType={product.gameType}
                colorHex={selected?.colorHex}
                accentHex={selected?.accentHex}
                pattern={selected?.pattern}
                imageUrl={currentPhotoUrl}
                placeholderLabel={
                  settings.showPlaceholderPhotoNote !== false ? dict.common.placeholderNote : undefined
                }
                className={`h-full w-full transition-all duration-300 ${!inStock && !product.giftOnly ? "grayscale opacity-80" : ""}`}
              />

              {/* Out of stock badge on main photo when selected color is unavailable */}
              {!inStock && !product.giftOnly && (
                <span className="pointer-events-none absolute bottom-3 start-3 z-20 inline-flex items-center rounded-full bg-neutral-800/90 backdrop-blur-md border border-white/15 px-3.5 py-1 text-xs font-bold text-white shadow-sm">
                  {dict.common.soldOut}
                </span>
              )}

              {/* Photo counter badge when multiple colorway angles exist */}
              {galleryPhotos.length > 1 && (
                <span className="pointer-events-none absolute top-3 start-3 z-20 inline-flex items-center rounded-full bg-black/60 backdrop-blur-md border border-white/15 px-3 py-1 text-[11px] font-bold text-white">
                  <span dir="ltr">
                    {safeSlideIndex + 1} / {galleryPhotos.length}
                  </span>
                </span>
              )}

              {/* Zoom trigger when real photo is loaded */}
              {currentPhotoUrl && (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label={dict.product.zoomHint}
                  className="absolute top-3 end-3 z-20 inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15 px-3 text-[11px] font-bold text-white hover:bg-black/80 transition-all active:scale-95"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5M11 8v6M8 11h6" strokeLinecap="round" />
                  </svg>
                  <span className="hidden sm:inline">{dict.product.zoomHint}</span>
                </button>
              )}

              {/* Prev / Next arrows when multiple gallery photos exist */}
              {galleryPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSlide((i) => (i - 1 + galleryPhotos.length) % galleryPhotos.length)
                    }
                    aria-label="Previous photo"
                    className="absolute top-1/2 -translate-y-1/2 start-3 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white hover:bg-black/80 active:scale-95 transition-all"
                  >
                    {locale === "ar" ? "→" : "←"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSlide((i) => (i + 1) % galleryPhotos.length)}
                    aria-label="Next photo"
                    className="absolute top-1/2 -translate-y-1/2 end-3 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white hover:bg-black/80 active:scale-95 transition-all"
                  >
                    {locale === "ar" ? "←" : "→"}
                  </button>

                  {/* Slide dots */}
                  <div className="absolute bottom-2 inset-x-0 z-20 flex items-center justify-center gap-0.5">
                    {galleryPhotos.map((u, idx) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setActiveSlide(idx)}
                        aria-label={`Photo ${idx + 1}`}
                        className="inline-flex h-9 items-center justify-center px-1.5"
                      >
                        <span
                          className={`h-2 rounded-full transition-all shadow-xs ${
                            idx === safeSlideIndex
                              ? "w-6 bg-ochre-bright ring-1 ring-black/20"
                              : "w-2 bg-black/30 ring-1 ring-white/55"
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </SpotlightCard>

          {/* Gallery photo thumbnails if multiple photos */}
          {galleryPhotos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {galleryPhotos.map((url, idx) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  className={`relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border transition-all ${
                    idx === safeSlideIndex
                      ? "border-ochre ring-2 ring-ochre/35"
                      : "border-line opacity-75 hover:opacity-100"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getUploadThumbUrl(url) ?? url}
                    alt={`${product.name} ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {/* Mini colorway preview strip if multiple variants */}
          {activeVariants.length > 1 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {activeVariants.map((v) => {
                const active = selected?.id === v.id;
                const isOos = v.stock <= 0;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(v.id);
                      setActiveSlide(0);
                      setQty(1);
                      setJustAdded(false);
                    }}
                    className={`group overflow-hidden rounded-2xl border p-1.5 text-start transition-all duration-200 hover:-translate-y-0.5 active:scale-95 ${
                      active
                        ? isOos
                          ? "border-neutral-400 ring-2 ring-neutral-400/35 bg-surface shadow-sm"
                          : "border-ochre ring-2 ring-ochre/30 bg-surface shadow-md"
                        : isOos
                          ? "border-line/70 bg-surface/50 opacity-75 hover:opacity-95"
                          : "border-line bg-surface/75 hover:border-pine/50"
                    }`}
                  >
                    <div className={`aspect-[4/3] overflow-hidden rounded-xl ${isOos ? "grayscale opacity-60" : ""}`}>
                      <ProductVisual
                        slug={product.slug}
                        name={`${product.name} - ${v.name}`}
                        category={product.category}
                        tier={product.tier}
                        gameType={product.gameType}
                        colorHex={v.colorHex}
                        accentHex={v.accentHex}
                        pattern={v.pattern}
                        imageUrl={getVariantGalleryPhotos(product, v)[0] ?? v.imageUrl ?? product.imageUrl}
                        compact
                        className="h-full w-full"
                      />
                    </div>
                    <p
                      className={`mt-1.5 text-[11px] font-bold truncate text-center ${
                        isOos ? "text-ink-muted line-through" : "text-ink"
                      }`}
                      dir="ltr"
                    >
                      {v.name}
                    </p>
                    {isOos && (
                      <p className="text-[10px] font-bold text-ink-muted text-center truncate">
                        {dict.common.soldOut}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="min-w-0 lg:col-span-6 space-y-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold text-ink-muted">
                {dict.categories[product.category]}
              </span>
              {product.tier && (
                <span
                  dir="ltr"
                  className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                    product.tier === "pro" ? "bg-ochre text-[#0b130f]" : "bg-pine text-white"
                  }`}
                >
                  {deriveShortChairName(product.name, dict.product.tiers[product.tier])}
                </span>
              )}
              {product.gameType && (
                <span className="rounded-full border border-ochre/30 bg-ochre/15 px-3 py-1 text-xs font-bold text-ochre-dark">
                  {dict.product.gameTypes[product.gameType]}
                </span>
              )}
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-ink">
              <span dir="ltr" className="inline-block">
                {product.name}
              </span>
            </h1>

            <p className="text-base text-ink-muted leading-relaxed">{tagline}</p>

            <div className="flex items-baseline gap-3 pt-1">
              <span className="text-3xl font-extrabold text-ink">
                {formatMoney(product.price, locale)}
              </span>
              {product.compareAtPrice && product.compareAtPrice > product.price && (
                <span className="text-base text-ink-muted line-through">
                  {formatMoney(product.compareAtPrice, locale)}
                </span>
              )}
            </div>
          </div>

          {/* Gift-only notice */}
          {product.giftOnly ? (
            <div className="rounded-3xl border border-ochre/40 bg-ochre/10 p-5 text-sm font-semibold text-ink space-y-3">
              <p>
                {fmt(dict.product.giftOnly, {
                  bundle: organizerBundle?.name ?? catalogMeta.organizerBundleName,
                })}
              </p>
              <Link
                href={organizerBundle ? `/${locale}/bundles/${organizerBundle.slug}` : `/${locale}/bundles`}
                className="glare-btn inline-flex min-h-[44px] items-center gap-2 rounded-full bg-pine px-5 py-2.5 text-xs font-bold text-white hover:bg-pine-dark"
              >
                <span dir="ltr">{organizerBundle ? organizerBundle.name : dict.home.bundlesCta}</span>
                <span aria-hidden="true">{arrow}</span>
              </Link>
            </div>
          ) : (
            <div className="surface-card rounded-3xl p-5 sm:p-6 space-y-5">
              {/* Colorway Picker */}
              {activeVariants.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="text-ink-muted">{dict.product.pickColor}</span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded-full bg-canvas px-3 py-0.5 border border-line ${
                          selected && selected.stock <= 0 ? "text-ink-muted line-through" : "text-ink"
                        }`}
                        dir="ltr"
                      >
                        {selected?.name}
                      </span>
                      {selected && selected.stock <= 0 && (
                        <span className="rounded-full bg-neutral-500/20 border border-neutral-500/30 px-2.5 py-0.5 text-[11px] font-bold text-ink-muted">
                          {dict.common.soldOut}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    {activeVariants.map((variant) => (
                      <ColorSwatch
                        key={variant.id}
                        name={variant.name}
                        colorHex={variant.colorHex}
                        accentHex={variant.accentHex}
                        pattern={variant.pattern}
                        selected={selected?.id === variant.id}
                        outOfStock={variant.stock <= 0}
                        outOfStockLabel={dict.common.soldOut}
                        onClick={() => {
                          setSelectedId(variant.id);
                          setActiveSlide(0);
                          setQty(1);
                          setJustAdded(false);
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Quantity + Two Clear Actions (Instant Add to Cart + Direct Buy Now) */}
              <div className="space-y-3.5">
                {inStock && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-ink-muted">{dict.common.quantity}</span>
                    <div className="inline-flex items-center rounded-full border border-line bg-canvas p-0.5">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        className="h-10 w-10 rounded-full flex items-center justify-center text-lg font-bold text-ink hover:bg-surface hover:text-pine-text transition-colors"
                        aria-label="-"
                      >
                        −
                      </button>
                      <span className="min-w-9 text-center text-sm font-extrabold text-ink">{qty}</span>
                      <button
                        type="button"
                        disabled={qty >= maxQty}
                        onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                        className="h-10 w-10 rounded-full flex items-center justify-center text-lg font-bold text-ink hover:bg-surface hover:text-pine-text transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                        aria-label="+"
                      >
                        +
                      </button>
                    </div>
                  </div>
                )}

                {!inStock ? (
                  <button
                    type="button"
                    disabled
                    className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-canvas-deep px-6 py-3.5 text-sm font-extrabold text-ink-muted cursor-not-allowed"
                  >
                    {dict.common.soldOut}
                  </button>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleAdd}
                      className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border px-5 py-3 text-sm font-extrabold whitespace-nowrap transition-all duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine ${
                        justAdded
                          ? "border-pine bg-pine text-white shadow-md shadow-pine/25"
                          : "border-line-strong bg-canvas text-ink hover:border-pine hover:bg-pine/10 hover:text-pine-text"
                      }`}
                    >
                      {justAdded ? (
                        <>
                          <CheckIcon size={16} />
                          <span>{dict.common.added}</span>
                        </>
                      ) : (
                        <>
                          <CartIcon size={17} strokeWidth={2.05} />
                          <span>{dict.common.addToCart}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleBuyNow}
                      className="glare-btn inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-ochre px-5 py-3 text-sm font-extrabold text-[#0b130f] whitespace-nowrap shadow-lg shadow-ochre/25 hover:bg-ochre-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre"
                    >
                      {dict.common.buyNow}
                    </button>
                  </div>
                )}
              </div>

              {/* Delivery & Returnability Badges */}
              <div className="space-y-2.5 border-t border-line pt-4 text-xs">
                <p className="text-ink-muted">
                  {settings.codEnabled && settings.instapayEnabled
                    ? dict.product.deliveryNote
                    : settings.instapayEnabled
                      ? dict.product.deliveryNoteInstapayOnly
                      : dict.product.deliveryNoteCodOnly}
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`inline-flex items-center rounded-full px-3 py-1 font-bold ${
                      product.returnable
                        ? "border border-pine/25 bg-pine/10 text-pine-text"
                        : "border border-line bg-canvas text-ink-muted"
                    }`}
                  >
                    {product.returnable
                      ? fmt(dict.common.returnable, { days: settings.returnWindowDays })
                      : dict.common.finalSale}
                  </span>
                  <Link
                    href={`/${locale}/returns`}
                    className="text-xs font-semibold text-ink-muted underline underline-offset-4 hover:text-pine-text transition-colors"
                  >
                    {dict.footer.returns}
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* Single-game free-with-bundle hint */}
          {product.category === "games" &&
            product.gameType === "single" &&
            settings.freeGameEnabled && (
              <Link
                href={`/${locale}/bundles`}
                className="group rounded-2xl border border-pine/30 bg-pine/10 px-5 py-3.5 text-sm font-bold text-pine-text hover:bg-pine hover:text-white transition-all flex items-center justify-between gap-3"
              >
                <span>{dict.product.freeGameHint}</span>
                <span
                  aria-hidden="true"
                  className="shrink-0 transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
                >
                  {arrow}
                </span>
              </Link>
            )}

          {/* Contextual Chair Comparison & Dynamic Relational Bundle Upsell (for any bundled product!) */}
          {((product.category === "chairs" && settings.showChairComparison !== false) || upsellBundle) && (
            <div className="flex flex-col gap-3">
              {product.category === "chairs" && settings.showChairComparison !== false && (
                <Link
                  href={`/${locale}/compare`}
                  className="group surface-card rounded-2xl px-5 py-3.5 text-sm font-bold text-pine-text hover:bg-pine hover:text-white hover:border-pine flex items-center justify-between transition-all"
                >
                  <span>
                    {fmt(dict.product.compareLink, {
                      everyday: catalogMeta.everydayChairShortName,
                      pro: catalogMeta.proChairShortName,
                    })}
                  </span>
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
                  >
                    {arrow}
                  </span>
                </Link>
              )}
              {upsellBundle && (
                <Link
                  href={`/${locale}/bundles/${upsellBundle.slug}`}
                  className="group rounded-2xl border border-ochre/35 bg-ochre/10 px-5 py-4 text-sm text-ink hover:border-ochre hover:bg-ochre/15 transition-all flex items-center justify-between gap-3"
                >
                  <p className="font-bold leading-snug">
                    {fmt(
                      hasAnyGiftFeature ? dict.product.bundleUpsell : dict.product.bundleUpsellNoGifts,
                      {
                        name: upsellBundle.name,
                        contents: upsellBundle.contentsSummary,
                      },
                    )}
                  </p>
                  <span
                    aria-hidden="true"
                    className="text-ochre-dark font-bold shrink-0 transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
                  >
                    {arrow}
                  </span>
                </Link>
              )}
            </div>
          )}

          {/* Description */}
          {description && (
            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">
                {dict.product.details}
              </h2>
              <p className="text-sm sm:text-base text-ink/90 leading-relaxed">{description}</p>
            </div>
          )}

          {/* Specs Table */}
          {product.specs.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">
                {dict.product.specs}
              </h2>
              <dl className="divide-y divide-line rounded-2xl border border-line bg-surface overflow-hidden">
                {product.specs.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-2 px-4 py-3 text-sm hover:bg-canvas/50 transition-colors"
                  >
                    <dt className="font-medium text-ink-muted">
                      {locale === "ar" && row.labelAr ? row.labelAr : row.labelEn}
                    </dt>
                    <dd className="font-bold text-ink text-end">
                      {locale === "ar" && row.valueAr ? row.valueAr : row.valueEn}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {/* Egypt FAQ Accordion */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">
              {dict.product.faqTitle}
            </h2>
            <div className="divide-y divide-line rounded-2xl border border-line bg-surface overflow-hidden">
              {dict.product.faqs.map((faq, idx) => {
                const isOpen = openFaq === idx;
                const answer = fmt(faq.a, {
                  codMax: codMaxFormatted,
                  days: settings.returnWindowDays,
                });
                return (
                  <div key={faq.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full min-h-[48px] items-center justify-between gap-3 px-4 py-3.5 text-start text-sm font-bold text-ink hover:bg-canvas/60 transition-colors"
                    >
                      <span>{faq.q}</span>
                      <span
                        aria-hidden="true"
                        className={`shrink-0 text-pine-text transition-transform duration-200 ${
                          isOpen ? "rotate-45" : ""
                        }`}
                      >
                        +
                      </span>
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 text-xs sm:text-sm text-ink-muted leading-relaxed">
                        {answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Action Bar */}
      {!product.giftOnly && (
        <div
          data-sticky-cta-bar="md"
          className="md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-line-strong/80 bg-surface/[0.97] backdrop-blur-xl px-3.5 pt-2 safe-pb shadow-[0_-8px_30px_-10px_rgba(0,0,0,0.45)]"
        >
          <div className="mx-auto max-w-lg space-y-2">
            <div className="flex items-center justify-between gap-2 px-1 text-xs">
              <span className="font-semibold text-ink-muted truncate" dir="ltr">
                {selected
                  ? inStock
                    ? `${selected.name} · ×${qty}`
                    : `${selected.name} · ${dict.common.soldOut}`
                  : `×${qty}`}
              </span>
              <span className="text-sm font-extrabold text-ink shrink-0">
                {formatMoney(product.price * qty, locale)}
              </span>
            </div>
            {!inStock ? (
              <button
                type="button"
                disabled
                className="flex min-h-[44px] w-full items-center justify-center rounded-full bg-canvas-deep px-5 py-2.5 text-xs font-extrabold text-ink-muted cursor-not-allowed"
              >
                {dict.common.soldOut}
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleAdd}
                  className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-extrabold whitespace-nowrap transition-all active:scale-[0.98] ${
                    justAdded
                      ? "border-pine bg-pine text-white shadow-sm shadow-pine/25"
                      : "border-line-strong bg-canvas text-ink hover:border-pine hover:text-pine-text"
                  }`}
                >
                  {justAdded ? (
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
                  onClick={handleBuyNow}
                  className="glare-btn inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-ochre px-3 py-2 text-xs font-extrabold text-[#0b130f] whitespace-nowrap shadow-md shadow-ochre/25"
                >
                  {dict.common.buyNow}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Lightbox Fullscreen Zoom Modal (swipeable + prev/next arrows for multi-photo galleries) */}
      {zoomOpen && currentPhotoUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={product.name}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 backdrop-blur-md p-4"
          onClick={() => setZoomOpen(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label={dict.product.closeZoom}
            className="absolute top-4 end-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
          >
            ✕
          </button>
          {galleryPhotos.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveSlide((i) => (i - 1 + galleryPhotos.length) % galleryPhotos.length);
                }}
                aria-label="Previous photo"
                className="absolute top-1/2 -translate-y-1/2 start-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
              >
                {locale === "ar" ? "→" : "←"}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveSlide((i) => (i + 1) % galleryPhotos.length);
                }}
                aria-label="Next photo"
                className="absolute top-1/2 -translate-y-1/2 end-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
              >
                {locale === "ar" ? "←" : "→"}
              </button>
            </>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={currentPhotoUrl}
            alt={product.name}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[94vw] rounded-2xl object-contain shadow-2xl"
          />
          {galleryPhotos.length > 1 && (
            <span
              dir="ltr"
              className="absolute bottom-5 rounded-full bg-black/70 border border-white/15 px-3.5 py-1 text-xs font-bold text-white"
            >
              {safeSlideIndex + 1} / {galleryPhotos.length}
            </span>
          )}
        </div>
      )}
    </>
  );
}
