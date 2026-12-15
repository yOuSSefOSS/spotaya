"use client";

import { useMemo, useState } from "react";
import type { Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import type { ProductWithVariants } from "@/lib/pricing";
import { GooeyCategoryTabs, type CategoryTabItem } from "./motion/GooeyCategoryTabs";
import { ProductCard } from "./ProductCard";

type SortMode = "featured" | "price_asc" | "price_desc";

/** Temporarily hidden on storefront; flip to `true` to restore the shop search bar. */
const SHOW_SHOP_SEARCH_BAR = false;

export function ShopClient({
  products,
  tabs,
  selectedCategory,
  locale,
  showPlaceholderNote = true,
  lowStockThreshold = 5,
}: {
  products: ProductWithVariants[];
  tabs: CategoryTabItem[];
  selectedCategory: string;
  locale: Locale;
  showPlaceholderNote?: boolean;
  lowStockThreshold?: number;
}) {
  const dict = getDictionary(locale);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortMode>("featured");
  const [selectedColor, setSelectedColor] = useState<string>("all");

  // Derive distinct real colorways from currently visible category products (excluding generic "Standard")
  const colorOptions = useMemo(() => {
    const map = new Map<
      string,
      { name: string; colorHex: string; accentHex: string | null; pattern: "solid" | "leaf"; inStock: boolean }
    >();
    for (const p of products) {
      for (const v of p.variants) {
        if (!v.active || v.name.toLowerCase() === "standard") continue;
        const existing = map.get(v.name);
        if (!existing) {
          map.set(v.name, {
            name: v.name,
            colorHex: v.colorHex,
            accentHex: v.accentHex,
            pattern: v.pattern,
            inStock: v.stock > 0,
          });
        } else if (v.stock > 0 && !existing.inStock) {
          existing.inStock = true;
        }
      }
    }
    return Array.from(map.values());
  }, [products]);

  // Constrain selectedColor to colors actually present in the current category so switching
  // category tabs never leaves a ghost colorway filter hiding all products.
  const effectiveColor =
    selectedColor !== "all" && colorOptions.some((c) => c.name === selectedColor)
      ? selectedColor
      : "all";

  const filtered = useMemo(() => {
    const q = SHOW_SHOP_SEARCH_BAR ? query.trim().toLowerCase() : "";
    const list = products.filter((p) => {
      if (effectiveColor !== "all") {
        const hasColor = p.variants.some((v) => v.active && v.name === effectiveColor);
        if (!hasColor) return false;
      }
      if (q) {
        const hay = `${p.name} ${p.taglineEn} ${p.taglineAr} ${p.descriptionEn} ${p.descriptionAr} ${p.category} ${p.variants
          .map((v) => v.name)
          .join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sort === "price_asc") {
      return [...list].sort((a, b) => a.price - b.price || a.sortOrder - b.sortOrder);
    }
    if (sort === "price_desc") {
      return [...list].sort((a, b) => b.price - a.price || a.sortOrder - b.sortOrder);
    }
    return list;
  }, [products, query, sort, effectiveColor]);

  const hasActiveFilters =
    (SHOW_SHOP_SEARCH_BAR && query.trim().length > 0) ||
    effectiveColor !== "all" ||
    sort !== "featured";

  return (
    <div className="space-y-6">
      {/* Category Pills */}
      <GooeyCategoryTabs
        tabs={tabs}
        activeId={selectedCategory}
        ariaLabel={locale === "ar" ? "الأقسام" : "Categories"}
      />

      {/* Sort & Colorway Filter Bar (search bar temporarily hidden) */}
      <div className="surface-card rounded-3xl p-3.5 sm:p-4 space-y-3">
        {SHOW_SHOP_SEARCH_BAR ? (
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3.5 text-ink-muted"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={dict.shop.searchPlaceholder}
                aria-label={dict.shop.searchPlaceholder}
                className="w-full min-h-[44px] rounded-2xl border border-line bg-canvas ps-10 pe-4 py-2.5 text-base sm:text-sm text-ink placeholder:text-ink-muted/70 focus:border-pine focus:bg-surface focus:outline-none focus:ring-2 focus:ring-pine/20 transition-all"
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor="shopSort">
                {dict.shop.sortLabel}
              </label>
              <select
                id="shopSort"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortMode)}
                className="flex-1 sm:flex-none min-h-[44px] rounded-2xl border border-line bg-canvas px-3.5 py-2 text-base sm:text-sm font-semibold text-ink focus:border-pine focus:bg-surface focus:outline-none"
              >
                <option value="featured">{dict.shop.sortFeatured}</option>
                <option value="price_asc">{dict.shop.sortPriceAsc}</option>
                <option value="price_desc">{dict.shop.sortPriceDesc}</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setSelectedColor("all");
                    setSort("featured");
                  }}
                  className="min-h-[44px] rounded-2xl border border-line bg-canvas px-3.5 text-xs font-bold text-ink-muted hover:border-ochre hover:text-ink transition-colors shrink-0"
                >
                  {dict.shop.clearFilters}
                </button>
              )}
            </div>
          </div>
        ) : null}

        {/* Colorway Filter Pills (+ inline Sort controls when search bar is hidden) */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {colorOptions.length > 0 ? (
            <div className="min-w-0 flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted shrink-0">
                {dict.shop.colorFilter}:
              </span>
              <button
                type="button"
                onClick={() => setSelectedColor("all")}
                className={`shrink-0 min-h-[44px] rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                  effectiveColor === "all"
                    ? "border-pine bg-pine text-white shadow-xs"
                    : "border-line bg-canvas text-ink-muted hover:text-ink"
                }`}
              >
                {dict.shop.allColors}
              </button>
              {colorOptions.map((c) => {
                const active = effectiveColor === c.name;
                const isOos = !c.inStock;
                const bg = isOos
                  ? "#8E959C"
                  : c.pattern === "leaf"
                    ? `conic-gradient(from 40deg, ${c.colorHex} 0 25%, ${c.accentHex || "#2F5A3B"} 25% 55%, #F59E0B 55% 78%, #9E4B32 78% 100%)`
                    : c.colorHex;
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setSelectedColor(active ? "all" : c.name)}
                    className={`shrink-0 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                      active
                        ? isOos
                          ? "border-neutral-400 bg-neutral-500/15 text-ink-muted ring-1 ring-neutral-400"
                          : "border-ochre bg-ochre/15 text-ink ring-1 ring-ochre"
                        : isOos
                          ? "border-line/70 bg-canvas/50 text-ink-muted opacity-70 hover:opacity-95"
                          : "border-line bg-canvas text-ink hover:border-pine/50"
                    }`}
                  >
                    <span
                      className={`relative h-3.5 w-3.5 rounded-full ring-1 ring-black/20 dark:ring-white/25 shrink-0 ${
                        isOos ? "grayscale" : ""
                      }`}
                      style={{ background: bg }}
                    >
                      {isOos && (
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <span className="h-[1.5px] w-full -rotate-45 bg-white/85 dark:bg-black/75" />
                        </span>
                      )}
                    </span>
                    <span dir="ltr" className={isOos ? "line-through" : ""}>
                      {c.name}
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
          ) : (
            <div />
          )}

          {!SHOW_SHOP_SEARCH_BAR && (
            <div className="flex items-center gap-2 shrink-0">
              <label className="sr-only" htmlFor="shopSort">
                {dict.shop.sortLabel}
              </label>
              <select
                id="shopSort"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortMode)}
                className="flex-1 sm:flex-none min-h-[44px] rounded-2xl border border-line bg-canvas px-3.5 py-2 text-base sm:text-sm font-semibold text-ink focus:border-pine focus:bg-surface focus:outline-none"
              >
                <option value="featured">{dict.shop.sortFeatured}</option>
                <option value="price_asc">{dict.shop.sortPriceAsc}</option>
                <option value="price_desc">{dict.shop.sortPriceDesc}</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setSelectedColor("all");
                    setSort("featured");
                  }}
                  className="min-h-[44px] rounded-2xl border border-line bg-canvas px-3.5 text-xs font-bold text-ink-muted hover:border-ochre hover:text-ink transition-colors shrink-0"
                >
                  {dict.shop.clearFilters}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Count indicator */}
      <div className="flex items-center justify-between text-xs font-semibold text-ink-muted px-1">
        <span>
          {locale === "ar"
            ? filtered.length === 1
              ? "منتج واحد"
              : filtered.length === 2
                ? "منتجين"
                : filtered.length >= 3 && filtered.length <= 10
                  ? `${filtered.length} منتجات`
                  : `${filtered.length} منتج`
            : filtered.length === 1
              ? "1 product"
              : fmt(dict.shop.resultsCount, { n: filtered.length })}
        </span>
      </div>

      {/* Products Grid */}
      {filtered.length === 0 ? (
        <div className="surface-card rounded-3xl p-10 sm:p-12 text-center space-y-4">
          <p className="text-ink-muted font-medium">{dict.shop.empty}</p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedColor("all");
                setSort("featured");
              }}
              className="glare-btn rounded-full bg-pine px-6 py-2.5 text-xs font-bold text-white"
            >
              {dict.shop.clearFilters}
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
            <div key={product.id} className="h-full">
              <ProductCard
                product={product}
                locale={locale}
                showPlaceholderNote={showPlaceholderNote}
                lowStockThreshold={lowStockThreshold}
                preferredColorName={effectiveColor !== "all" ? effectiveColor : undefined}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
