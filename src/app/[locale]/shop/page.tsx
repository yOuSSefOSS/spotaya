import Link from "next/link";
import { notFound } from "next/navigation";
import { GooeyCategoryTabs } from "@/components/motion/GooeyCategoryTabs";
import { Magnetic } from "@/components/motion/Magnetic";
import { BlurReveal } from "@/components/motion/ScrollReveal";
import { ProductCard } from "@/components/ProductCard";
import type { Category } from "@/db/schema";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { getAllProductsWithVariants } from "@/lib/catalog";

const CATEGORIES: Array<"all" | Exclude<Category, "accessories">> = [
  "all",
  "chairs",
  "tables",
  "blankets",
  "games",
];

export default async function ShopPage(props: PageProps<"/[locale]/shop">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();

  const sp = await props.searchParams;
  const rawCategory = typeof sp.category === "string" ? sp.category : "all";
  const selectedCategory = (CATEGORIES as readonly string[]).includes(rawCategory)
    ? rawCategory
    : "all";

  const dict = getDictionary(locale);
  const allProducts = await getAllProductsWithVariants({
    activeOnly: true,
    includeGiftOnly: false,
  });

  const filtered =
    selectedCategory === "all"
      ? allProducts
      : allProducts.filter((p) => p.category === selectedCategory);

  const tabs = CATEGORIES.map((cat) => ({
    id: cat,
    label: dict.categories[cat],
    href: cat === "all" ? `/${locale}/shop` : `/${locale}/shop?category=${cat}`,
    count: cat === "all" ? allProducts.length : allProducts.filter((p) => p.category === cat).length,
  }));

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-14 space-y-9">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-pine-text">
            {locale === "ar" ? "تشكيلة الشنطة" : "TRUNK COLLECTION"}
          </p>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-ink">
            {dict.shop.title}
          </h1>
          <p className="text-sm sm:text-base text-ink-muted">{dict.shop.subtitle}</p>
        </div>
        <Magnetic strength={0.2}>
          <Link
            href={`/${locale}/compare`}
            className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full border border-pine/40 bg-surface px-5 py-2.5 text-xs font-bold text-pine-text hover:bg-pine hover:text-white hover:border-pine transition-all shadow-xs"
          >
            <span>{dict.home.compareCta}</span>
            <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span>
          </Link>
        </Magnetic>
      </div>

      {/* Sliding Pill Category Filter */}
      <GooeyCategoryTabs
        tabs={tabs}
        activeId={selectedCategory}
        ariaLabel={locale === "ar" ? "الأقسام" : "Categories"}
      />

      {/* Products Grid */}
      {filtered.length === 0 ? (
        <div className="surface-card rounded-3xl p-12 text-center text-ink-muted">
          {dict.shop.empty}
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product, idx) => (
            <BlurReveal key={product.id} delay={Math.min(idx * 55, 330)} className="h-full">
              <ProductCard product={product} locale={locale} />
            </BlurReveal>
          ))}
        </div>
      )}
    </div>
  );
}
