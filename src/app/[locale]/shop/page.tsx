import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Magnetic } from "@/components/motion/Magnetic";
import { ShopClient } from "@/components/ShopClient";
import type { Category } from "@/db/schema";
import { isLocale, type Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { getAllProductsWithVariants, getBundles, getStoreSettings } from "@/lib/catalog";
import { deriveCatalogMeta } from "@/lib/catalog-relations";

const BASE_CATEGORIES: Array<"all" | Category> = [
  "all",
  "chairs",
  "tables",
  "blankets",
  "games",
];

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const resolved: Locale = isLocale(locale) ? locale : "en";
  const dict = getDictionary(resolved);
  return {
    title: dict.shop.title,
    description: dict.shop.subtitle,
    alternates: {
      canonical: `/${resolved}/shop`,
      languages: { en: "/en/shop", ar: "/ar/shop", "x-default": "/en/shop" },
    },
  };
}

export default async function ShopPage(props: PageProps<"/[locale]/shop">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();

  const dict = getDictionary(locale);
  const [allProductsWithGifts, allBundles, settings] = await Promise.all([
    getAllProductsWithVariants({ activeOnly: true, includeGiftOnly: true }),
    getBundles({ activeOnly: true }),
    getStoreSettings(),
  ]);

  const catalogMeta = deriveCatalogMeta(allProductsWithGifts, allBundles, settings);
  const allProducts = allProductsWithGifts.filter((p) => !p.giftOnly);

  const hasAccessories = allProducts.some((p) => p.category === "accessories");
  const categories: Array<"all" | Category> = hasAccessories
    ? [...BASE_CATEGORIES, "accessories"]
    : BASE_CATEGORIES;

  const sp = await props.searchParams;
  const rawCategory = typeof sp.category === "string" ? sp.category : "all";
  const selectedCategory = (categories as readonly string[]).includes(rawCategory)
    ? rawCategory
    : "all";

  const filtered =
    selectedCategory === "all"
      ? allProducts
      : allProducts.filter((p) => p.category === selectedCategory);

  const tabs = categories.map((cat) => ({
    id: cat,
    label: dict.categories[cat],
    href: cat === "all" ? `/${locale}/shop` : `/${locale}/shop?category=${cat}`,
    count: cat === "all" ? allProducts.length : allProducts.filter((p) => p.category === cat).length,
  }));

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-14 space-y-7 sm:space-y-9">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-pine-text">
            {dict.shop.eyebrow}
          </p>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-ink">
            {dict.shop.title}
          </h1>
          <p className="text-sm sm:text-base text-ink-muted">{dict.shop.subtitle}</p>
        </div>
        {settings.showChairComparison !== false && (
          <Magnetic strength={0.2}>
            <Link
              href={`/${locale}/compare`}
              className="inline-flex min-h-[44px] items-center gap-2 self-start sm:self-auto rounded-full border border-pine/40 bg-surface px-5 py-2.5 text-xs font-bold text-pine-text hover:bg-pine hover:text-white hover:border-pine transition-all shadow-xs"
            >
              <span>
                {fmt(dict.home.compareCta, {
                  everyday: catalogMeta.everydayChairShortName,
                  pro: catalogMeta.proChairShortName,
                })}
              </span>
              <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span>
            </Link>
          </Magnetic>
        )}
      </div>

      <ShopClient
        products={filtered}
        tabs={tabs}
        selectedCategory={selectedCategory}
        locale={locale}
        showPlaceholderNote={settings.showPlaceholderPhotoNote !== false}
        lowStockThreshold={settings.lowStockBadgeThreshold ?? 5}
      />
    </div>
  );
}
