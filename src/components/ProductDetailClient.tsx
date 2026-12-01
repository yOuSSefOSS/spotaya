"use client";

import Link from "next/link";
import { useState } from "react";
import type { StoreSettings } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { formatMoney } from "@/lib/format";
import type { ProductWithVariants } from "@/lib/pricing";
import { useCart } from "./CartProvider";
import { SpotlightCard } from "./motion/SpotlightCard";
import { ColorSwatch, ProductVisual } from "./ProductVisual";

export function ProductDetailClient({
  product,
  locale,
  settings,
}: {
  product: ProductWithVariants;
  locale: Locale;
  settings: StoreSettings;
}) {
  const dict = getDictionary(locale);
  const { addProduct } = useCart();

  const activeVariants = product.variants.filter((v) => v.active);
  const defaultVariant = activeVariants.find((v) => v.stock > 0) ?? activeVariants[0];
  const [selectedId, setSelectedId] = useState<number>(defaultVariant?.id ?? 0);
  const [qty, setQty] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  const selected = activeVariants.find((v) => v.id === selectedId) ?? defaultVariant;
  const maxStock = selected?.stock ?? 0;
  const inStock = Boolean(selected && maxStock > 0 && !product.giftOnly);

  const tagline = locale === "ar" ? product.taglineAr : product.taglineEn;
  const description = locale === "ar" ? product.descriptionAr : product.descriptionEn;

  const maxQty = Math.min(50, Math.max(1, maxStock));
  const arrow = locale === "ar" ? "←" : "→";

  const handleAdd = () => {
    if (!selected || !inStock) return;
    addProduct(product.id, selected.id, Math.min(qty, maxQty), true);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1500);
  };

  return (
    <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
      {/* Visual Gallery */}
      <div className="lg:col-span-6 space-y-3.5 lg:sticky lg:top-28">
        <SpotlightCard
          accent={product.tier === "pro" ? "amber" : "emerald"}
          lift={false}
          className="group overflow-hidden rounded-[2rem]"
        >
          <div className="aspect-[4/3]">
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
          </div>
        </SpotlightCard>

        {/* Mini colorway preview strip if multiple variants */}
        {activeVariants.length > 1 && (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
            {activeVariants.map((v) => {
              const active = selected?.id === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(v.id);
                    setQty(1);
                  }}
                  className={`group overflow-hidden rounded-2xl border p-1.5 text-start transition-all duration-200 hover:-translate-y-0.5 ${
                    active
                      ? "border-ochre ring-2 ring-ochre/30 bg-surface shadow-md"
                      : "border-line bg-surface/75 hover:border-pine/50"
                  }`}
                >
                  <div className="aspect-[4/3] overflow-hidden rounded-xl">
                    <ProductVisual
                      slug={product.slug}
                      name={`${product.name} - ${v.name}`}
                      category={product.category}
                      tier={product.tier}
                      gameType={product.gameType}
                      colorHex={v.colorHex}
                      accentHex={v.accentHex}
                      pattern={v.pattern}
                      imageUrl={v.imageUrl ?? product.imageUrl}
                      compact
                      className="h-full w-full"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] font-bold text-ink truncate text-center" dir="ltr">
                    {v.name}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Product Info */}
      <div className="lg:col-span-6 space-y-6">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold text-ink-muted">
              {dict.categories[product.category]}
            </span>
            {product.tier && (
              <span
                className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                  product.tier === "pro"
                    ? "bg-ochre text-[#0b130f]"
                    : "bg-pine text-white"
                }`}
              >
                {dict.product.tiers[product.tier]}
              </span>
            )}
            {product.gameType && (
              <span className="rounded-full border border-ochre/30 bg-ochre/15 px-3 py-1 text-xs font-bold text-ochre-dark">
                {dict.product.gameTypes[product.gameType]}
              </span>
            )}
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-ink" dir="ltr">
            {product.name}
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
            <p>{dict.product.giftOnly}</p>
            <Link
              href={`/${locale}/bundles/squad-trunk-kit`}
              className="glare-btn inline-flex items-center gap-2 rounded-full bg-pine px-5 py-2.5 text-xs font-bold text-white hover:bg-pine-dark"
            >
              <span>{dict.home.bundlesCta}</span>
              <span aria-hidden="true">{arrow}</span>
            </Link>
          </div>
        ) : (
          <div className="surface-card rounded-3xl p-5 sm:p-6 space-y-5">
            {/* Colorway Picker */}
            {activeVariants.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-ink-muted">{dict.product.pickColor}</span>
                  <span className="rounded-full bg-canvas px-3 py-0.5 text-ink border border-line" dir="ltr">
                    {selected?.name}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3.5">
                  {activeVariants.map((variant) => (
                    <ColorSwatch
                      key={variant.id}
                      name={variant.name}
                      colorHex={variant.colorHex}
                      accentHex={variant.accentHex}
                      pattern={variant.pattern}
                      selected={selected?.id === variant.id}
                      disabled={variant.stock <= 0}
                      onClick={() => {
                        setSelectedId(variant.id);
                        setQty(1);
                      }}
                    />
                  ))}
                </div>
                {selected && selected.stock > 0 && selected.stock <= 5 && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-ochre-dark">
                    <span className="h-1.5 w-1.5 rounded-full bg-ochre animate-pulse" />
                    {fmt(dict.common.lowStock, { n: selected.stock })}
                  </p>
                )}
              </div>
            )}

            {/* Quantity + Add to Cart */}
            <div className="flex flex-wrap items-center gap-3">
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

              <button
                type="button"
                disabled={!inStock}
                onClick={handleAdd}
                className={`glare-btn flex-1 min-w-[180px] rounded-full px-6 py-3.5 text-sm font-extrabold ${
                  !inStock
                    ? "bg-canvas-deep text-ink-muted cursor-not-allowed"
                    : justAdded
                      ? "bg-pine text-white shadow-lg shadow-pine/30"
                      : "bg-ochre text-[#0b130f] hover:bg-ochre-hover shadow-lg shadow-ochre/25"
                }`}
              >
                {!inStock
                  ? dict.common.soldOut
                  : justAdded
                    ? `${dict.common.added} ✓`
                    : dict.common.addToCart}
              </button>
            </div>

            {/* Delivery & Returnability Badges */}
            <div className="space-y-2.5 border-t border-line pt-4 text-xs">
              <p className="text-ink-muted">{dict.product.deliveryNote}</p>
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

        {/* Contextual Chair Comparison & Squad Bundle Upsell */}
        {product.category === "chairs" && (
          <div className="flex flex-col gap-3">
            <Link
              href={`/${locale}/compare`}
              className="group surface-card rounded-2xl px-5 py-3.5 text-sm font-bold text-pine-text hover:bg-pine hover:text-white hover:border-pine flex items-center justify-between transition-all"
            >
              <span>{dict.product.compareLink}</span>
              <span
                aria-hidden="true"
                className="transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
              >
                {arrow}
              </span>
            </Link>
            <Link
              href={`/${locale}/bundles/${product.tier === "pro" ? "squad-trunk-kit-pro" : "squad-trunk-kit"}`}
              className="group rounded-2xl border border-ochre/35 bg-ochre/10 px-5 py-4 text-sm text-ink hover:border-ochre hover:bg-ochre/15 transition-all flex items-center justify-between gap-3"
            >
              <p className="font-bold leading-snug">{dict.product.bundleUpsell}</p>
              <span
                aria-hidden="true"
                className="text-ochre-dark font-bold shrink-0 transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
              >
                {arrow}
              </span>
            </Link>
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
      </div>
    </div>
  );
}
