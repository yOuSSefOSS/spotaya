"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { deriveShortChairName } from "@/lib/catalog-relations";
import { formatMoney } from "@/lib/format";
import { getVariantGalleryPhotos } from "@/lib/official-catalog-media";
import type { ProductWithVariants } from "@/lib/pricing";
import { CartIcon, CheckIcon } from "./CartIcon";
import { useCart } from "./CartProvider";
import { SpotlightCard } from "./motion/SpotlightCard";
import { ColorSwatch, ProductVisual } from "./ProductVisual";

export function ProductCard({
  product,
  locale,
  showPlaceholderNote = true,
  preferredColorName,
}: {
  product: ProductWithVariants;
  locale: Locale;
  showPlaceholderNote?: boolean;
  lowStockThreshold?: number;
  preferredColorName?: string;
}) {
  const dict = getDictionary(locale);
  const router = useRouter();
  const { items, addProduct, closeDrawer } = useCart();

  const activeVariants = product.variants.filter((v) => v.active);
  const firstInStock = activeVariants.find((v) => v.stock > 0) ?? activeVariants[0];
  const preferredVariant = preferredColorName
    ? activeVariants.find((v) => v.name === preferredColorName)
    : undefined;
  const [selectedId, setSelectedId] = useState<number>(
    (preferredVariant ?? firstInStock)?.id ?? 0,
  );
  const [lastPreferred, setLastPreferred] = useState<string | undefined>(preferredColorName);
  if (preferredColorName !== lastPreferred) {
    setLastPreferred(preferredColorName);
    if (preferredVariant && preferredVariant.id !== selectedId) {
      setSelectedId(preferredVariant.id);
    }
  }
  const [justAdded, setJustAdded] = useState(false);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current);
    };
  }, []);

  const selected = activeVariants.find((v) => v.id === selectedId) ?? firstInStock;
  const inStock = Boolean(selected && selected.stock > 0);
  const tagline = locale === "ar" ? product.taglineAr : product.taglineEn;
  const variantGallery = getVariantGalleryPhotos(product, selected);
  const displayImageUrl = variantGallery[0] ?? selected?.imageUrl ?? product.imageUrl;
  const productHref = selected
    ? `/${locale}/products/${product.slug}?variant=${selected.id}`
    : `/${locale}/products/${product.slug}`;

  const isWinterOnly = product.seasons.length === 1 && product.seasons[0] === "winter";
  const isSummerOnly = product.seasons.length === 1 && product.seasons[0] === "summer";

  const handleAdd = () => {
    if (!selected || !inStock) return;
    addProduct(product.id, selected.id, 1, false);
    trackAnalyticsEvent("AddToCart", {
      contentId: product.slug,
      contentName: `${product.name} - ${selected.name}`,
      value: product.price,
      numItems: 1,
    });
    setJustAdded(true);
    if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current);
    addedTimerRef.current = window.setTimeout(() => setJustAdded(false), 1500);
  };

  const handleBuyNow = () => {
    if (!selected || !inStock) return;
    const existingQty =
      items.find(
        (it) => it.kind === "product" && it.productId === product.id && it.variantId === selected.id,
      )?.quantity ?? 0;
    if (existingQty < selected.stock) {
      addProduct(product.id, selected.id, 1, false);
      trackAnalyticsEvent("AddToCart", {
        contentId: product.slug,
        contentName: `${product.name} - ${selected.name}`,
        value: product.price,
        numItems: 1,
      });
    }
    closeDrawer();
    router.push(`/${locale}/checkout`);
  };

  return (
    <SpotlightCard
      as="article"
      accent={product.tier === "pro" ? "amber" : "emerald"}
      className="group overflow-hidden rounded-3xl h-full"
    >
      <Link
        href={productHref}
        className="relative block aspect-[4/3] overflow-hidden"
      >
        <ProductVisual
          slug={product.slug}
          name={selected ? `${product.name} - ${selected.name}` : product.name}
          category={product.category}
          tier={product.tier}
          gameType={product.gameType}
          colorHex={selected?.colorHex}
          accentHex={selected?.accentHex}
          pattern={selected?.pattern}
          imageUrl={displayImageUrl}
          placeholderLabel={showPlaceholderNote ? dict.common.placeholderNote : undefined}
          className={`h-full w-full transition-all duration-300 ${!inStock ? "grayscale opacity-75" : ""}`}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/15 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        />

        {/* Multi-photo indicator badge when selected colorway has multiple studio angles */}
        {variantGallery.length > 1 && (
          <span
            aria-label={locale === "ar" ? `${variantGallery.length} صور` : `${variantGallery.length} photos`}
            className="pointer-events-none absolute bottom-2.5 end-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 px-2.5 py-0.5 text-[10.5px] font-bold text-white shadow-xs"
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <rect x="3" y="5" width="14" height="14" rx="2.5" />
              <path d="M17 9h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-2" />
            </svg>
            <span>{variantGallery.length}</span>
          </span>
        )}

        {/* Top badges */}
        <div className="absolute top-3 start-3 z-20 flex flex-wrap gap-1.5">
          {product.tier && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold tracking-wide shadow-sm ${
                product.tier === "pro"
                  ? "bg-ochre text-[#0b130f]"
                  : "bg-pine text-white"
              }`}
            >
              {product.tier === "pro" && <span className="h-1.5 w-1.5 rounded-full bg-[#0b130f]" />}
              <span dir="ltr">{deriveShortChairName(product.name, dict.product.tiers[product.tier])}</span>
            </span>
          )}
          {isWinterOnly && (
            <span className="rounded-full bg-[#0c1a2a]/90 backdrop-blur-md border border-white/15 px-3 py-1 text-[11px] font-semibold text-white">
              {dict.nav.winter}
            </span>
          )}
          {isSummerOnly && (
            <span className="rounded-full bg-[#b86b38]/95 backdrop-blur-md border border-white/20 px-3 py-1 text-[11px] font-semibold text-white">
              {dict.nav.summer}
            </span>
          )}
          {!inStock && (
            <span className="rounded-full bg-neutral-700/90 backdrop-blur-md border border-white/15 px-3 py-1 text-[11px] font-bold text-white shadow-sm">
              {dict.common.soldOut}
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4 sm:p-5 @container">
        <div className="flex items-start justify-between gap-2 min-h-[2.5rem]">
          <Link
            href={productHref}
            className="text-base font-bold text-ink group-hover:text-pine-text transition-colors"
          >
            <span dir="ltr" className="inline-block">
              {product.name}
            </span>
          </Link>
          <div className="text-end shrink-0">
            <p className="text-base font-extrabold text-ink">{formatMoney(product.price, locale)}</p>
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <p className="text-xs text-ink-muted line-through">
                {formatMoney(product.compareAtPrice, locale)}
              </p>
            )}
          </div>
        </div>

        <p className="mt-1.5 text-xs sm:text-sm text-ink-muted line-clamp-2 leading-relaxed">
          {tagline}
        </p>

        {/* Colorway Swatches */}
        {activeVariants.length > 1 && (
          <div className="mt-3.5 flex items-center justify-between gap-2 rounded-2xl border border-line/70 bg-canvas/60 px-3 py-0.5">
            <div className="flex flex-wrap items-center gap-2">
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
                    setJustAdded(false);
                  }}
                  size="sm"
                />
              ))}
            </div>
            {selected && (
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`text-[11px] font-semibold truncate ${
                    !inStock ? "text-ink-muted/70 line-through" : "text-ink-muted"
                  }`}
                  dir="ltr"
                >
                  {selected.name}
                </span>
                {!inStock && (
                  <span className="shrink-0 rounded-full bg-neutral-500/20 px-2 py-0.5 text-[10px] font-bold text-ink-muted">
                    {dict.common.soldOut}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <div className="mt-auto pt-4">
          {!inStock ? (
            <button
              type="button"
              disabled
              className="flex min-h-[44px] w-full items-center justify-center rounded-full bg-canvas-deep px-4 py-2.5 text-xs sm:text-sm font-bold text-ink-muted cursor-not-allowed"
            >
              {dict.common.soldOut}
            </button>
          ) : (
            <div className="grid grid-cols-1 @[255px]:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleAdd}
                className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold whitespace-nowrap transition-all duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine ${
                  justAdded
                    ? "border-pine bg-pine text-white shadow-sm shadow-pine/25"
                    : "border-line-strong bg-canvas/85 text-ink hover:border-pine hover:bg-pine/10 hover:text-pine-text"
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
                className="glare-btn inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-ochre px-3 py-2 text-xs font-extrabold text-[#0b130f] whitespace-nowrap shadow-sm shadow-ochre/20 hover:bg-ochre-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre"
              >
                {dict.common.buyNow}
              </button>
            </div>
          )}
        </div>
      </div>
    </SpotlightCard>
  );
}
