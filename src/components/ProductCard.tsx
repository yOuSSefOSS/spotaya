"use client";

import Link from "next/link";
import { useState } from "react";
import type { Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { formatMoney } from "@/lib/format";
import type { ProductWithVariants } from "@/lib/pricing";
import { useCart } from "./CartProvider";
import { SpotlightCard } from "./motion/SpotlightCard";
import { ColorSwatch, ProductVisual } from "./ProductVisual";

export function ProductCard({
  product,
  locale,
}: {
  product: ProductWithVariants;
  locale: Locale;
}) {
  const dict = getDictionary(locale);
  const { addProduct } = useCart();

  const activeVariants = product.variants.filter((v) => v.active);
  const firstInStock = activeVariants.find((v) => v.stock > 0) ?? activeVariants[0];
  const [selectedId, setSelectedId] = useState<number>(firstInStock?.id ?? 0);
  const [justAdded, setJustAdded] = useState(false);

  const selected = activeVariants.find((v) => v.id === selectedId) ?? firstInStock;
  const inStock = Boolean(selected && selected.stock > 0);
  const tagline = locale === "ar" ? product.taglineAr : product.taglineEn;

  const handleAdd = () => {
    if (!selected || !inStock) return;
    addProduct(product.id, selected.id, 1, true);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1400);
  };

  return (
    <SpotlightCard
      as="article"
      accent={product.tier === "pro" ? "amber" : "emerald"}
      className="group overflow-hidden rounded-3xl h-full"
    >
      <Link
        href={`/${locale}/products/${product.slug}`}
        className="relative block aspect-[4/3] overflow-hidden"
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
          imageUrl={selected?.imageUrl ?? product.imageUrl}
          placeholderLabel={dict.common.placeholderNote}
          className="h-full w-full"
        />

        {/* Subtle bottom vignette fade on hover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/15 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        />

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
              {dict.product.tiers[product.tier]}
            </span>
          )}
          {product.seasons.includes("winter") && product.seasons.length === 1 && (
            <span className="rounded-full bg-[#0c1a2a]/90 backdrop-blur-md border border-white/15 px-3 py-1 text-[11px] font-semibold text-white">
              {dict.nav.winter}
            </span>
          )}
          {selected && selected.stock > 0 && selected.stock <= 5 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-ochre px-2.5 py-1 text-[11px] font-bold text-[#0b130f] shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0b130f] animate-pulse" />
              {fmt(dict.common.lowStock, { n: selected.stock })}
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2 min-h-[2.75rem]">
          <Link
            href={`/${locale}/products/${product.slug}`}
            className="text-base font-bold text-ink group-hover:text-pine-text transition-colors"
            dir="ltr"
          >
            {product.name}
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
          <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-line/70 bg-canvas/60 px-3 py-2">
            <div className="flex items-center gap-2">
              {activeVariants.map((variant) => (
                <ColorSwatch
                  key={variant.id}
                  name={variant.name}
                  colorHex={variant.colorHex}
                  accentHex={variant.accentHex}
                  pattern={variant.pattern}
                  selected={selected?.id === variant.id}
                  disabled={variant.stock <= 0}
                  onClick={() => setSelectedId(variant.id)}
                  size="sm"
                />
              ))}
            </div>
            {selected && (
              <span className="text-[11px] font-semibold text-ink-muted truncate" dir="ltr">
                {selected.name}
              </span>
            )}
          </div>
        )}

        <div className="mt-auto pt-4 flex items-center gap-2">
          <button
            type="button"
            disabled={!inStock}
            onClick={handleAdd}
            className={`glare-btn flex-1 rounded-full px-4 py-2.5 text-xs sm:text-sm font-bold ${
              !inStock
                ? "bg-canvas-deep text-ink-muted cursor-not-allowed"
                : justAdded
                  ? "bg-pine text-white shadow-md shadow-pine/30"
                  : "bg-ink text-ink-inv hover:bg-pine hover:text-white shadow-sm hover:shadow-md hover:shadow-pine/25"
            }`}
          >
            {!inStock
              ? dict.common.soldOut
              : justAdded
                ? `${dict.common.added} ✓`
                : dict.common.addToCart}
          </button>

          <Link
            href={`/${locale}/products/${product.slug}`}
            className="group/view inline-flex items-center gap-1 rounded-full border border-line bg-canvas/70 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-ink hover:border-pine/60 hover:text-pine-text transition-all duration-200 hover:-translate-y-0.5 active:scale-95"
          >
            <span>{dict.common.viewDetails}</span>
            <span
              aria-hidden="true"
              className="transition-transform duration-200 group-hover/view:translate-x-0.5 rtl:group-hover/view:-translate-x-0.5"
            >
              {locale === "ar" ? "←" : "→"}
            </span>
          </Link>
        </div>
      </div>
    </SpotlightCard>
  );
}
