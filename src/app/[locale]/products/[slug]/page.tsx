import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductDetailClient } from "@/components/ProductDetailClient";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { getProductBySlug, getStoreSettings } from "@/lib/catalog";

export default async function ProductPage(props: PageProps<"/[locale]/products/[slug]">) {
  const { locale, slug } = await props.params;
  if (!isLocale(locale)) notFound();

  const [product, settings] = await Promise.all([
    getProductBySlug(slug, { activeOnly: true }),
    getStoreSettings(),
  ]);

  if (!product) notFound();

  const dict = getDictionary(locale);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <Link
        href={`/${locale}/shop`}
        className="group inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-bold text-ink-muted hover:border-pine/50 hover:text-pine-text transition-all"
      >
        <span
          aria-hidden="true"
          className="transition-transform duration-200 group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5"
        >
          {locale === "ar" ? "→" : "←"}
        </span>
        <span>{dict.common.backToShop}</span>
      </Link>

      <ProductDetailClient product={product} locale={locale} settings={settings} />
    </div>
  );
}
