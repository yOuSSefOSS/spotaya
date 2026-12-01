import Link from "next/link";
import { notFound } from "next/navigation";
import { BundleBuilderClient } from "@/components/BundleBuilderClient";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import {
  computeBundleSeparateTotal,
  getAllProductsWithVariants,
  getBundleBySlug,
  getStoreSettings,
} from "@/lib/catalog";

export default async function BundleDetailPage(props: PageProps<"/[locale]/bundles/[slug]">) {
  const { locale, slug } = await props.params;
  if (!isLocale(locale)) notFound();

  const [bundle, products, settings] = await Promise.all([
    getBundleBySlug(slug, { activeOnly: true }),
    getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true }),
    getStoreSettings(),
  ]);

  if (!bundle) notFound();

  const dict = getDictionary(locale);
  const separateTotal = computeBundleSeparateTotal(bundle, products);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <Link
        href={`/${locale}/bundles`}
        className="group inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-bold text-ink-muted hover:border-pine/50 hover:text-pine-text transition-all"
      >
        <span
          aria-hidden="true"
          className="transition-transform duration-200 group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5"
        >
          {locale === "ar" ? "→" : "←"}
        </span>
        <span>{dict.bundles.title}</span>
      </Link>

      <BundleBuilderClient
        bundle={bundle}
        products={products}
        locale={locale}
        settings={settings}
        separateTotal={separateTotal}
      />
    </div>
  );
}
