import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BundleBuilderClient } from "@/components/BundleBuilderClient";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import {
  computeBundleSeparateTotal,
  getAllProductsWithVariants,
  getBundleBySlug,
  getBundles,
  getStoreSettings,
} from "@/lib/catalog";
import { deriveCatalogMeta } from "@/lib/catalog-relations";
import { formatMoney } from "@/lib/format";
import { getSiteUrl } from "@/lib/site";

export async function generateMetadata(props: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await props.params;
  const resolved: Locale = isLocale(locale) ? locale : "en";
  const bundle = await getBundleBySlug(slug, { activeOnly: true });
  if (!bundle) {
    return { title: "Bundle not found" };
  }

  const description =
    (resolved === "ar" ? bundle.taglineAr || bundle.descriptionAr : bundle.taglineEn || bundle.descriptionEn) ||
    `${bundle.name} — ${formatMoney(bundle.price, resolved)}`;
  const shareDescription =
    bundle.taglineAr ||
    bundle.descriptionAr ||
    `${bundle.name} — ${formatMoney(bundle.price, "ar")} · باكدج الشلة جاهز للشنطة بهدايا ببلاش.`;
  const shareImageUrl = bundle.imageUrl || "/images/spotaya-share-logo.png";

  return {
    title: `${bundle.name} — ${formatMoney(bundle.price, resolved)}`,
    description,
    alternates: {
      canonical: `/${resolved}/bundles/${bundle.slug}`,
      languages: {
        en: `/en/bundles/${bundle.slug}`,
        ar: `/ar/bundles/${bundle.slug}`,
        "x-default": `/en/bundles/${bundle.slug}`,
      },
    },
    openGraph: {
      title: `${bundle.name} — ${formatMoney(bundle.price, "ar")}`,
      description: shareDescription,
      url: `/${resolved}/bundles/${bundle.slug}`,
      images: [
        shareImageUrl === "/images/spotaya-share-logo.png"
          ? { url: shareImageUrl, width: 1200, height: 630, alt: bundle.name }
          : { url: shareImageUrl, alt: bundle.name },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${bundle.name} — ${formatMoney(bundle.price, "ar")}`,
      description: shareDescription,
      images: [shareImageUrl],
    },
  };
}

export default async function BundleDetailPage(props: PageProps<"/[locale]/bundles/[slug]">) {
  const { locale, slug } = await props.params;
  if (!isLocale(locale)) notFound();

  const [bundle, products, allBundles, settings] = await Promise.all([
    getBundleBySlug(slug, { activeOnly: true }),
    getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true }),
    getBundles({ activeOnly: true }),
    getStoreSettings(),
  ]);

  if (!bundle) notFound();

  const dict = getDictionary(locale);
  const catalogMeta = deriveCatalogMeta(products, allBundles, settings);
  const separateTotal = computeBundleSeparateTotal(bundle, products);
  const siteUrl = getSiteUrl();

  // Compute live bundle stock availability across slots (accounting for repeated slots)
  const productById = new Map(products.map((p) => [p.id, p]));
  const remainingVariantStock = new Map<number, number>();
  for (const p of products) {
    for (const v of p.variants) {
      if (p.active && v.active) remainingVariantStock.set(v.id, v.stock);
    }
  }
  const bundleInStock =
    bundle.slots.length > 0 &&
    bundle.slots.every((slot) => {
      for (const pid of slot.productIds) {
        const prod = productById.get(pid);
        if (!prod || !prod.active) continue;
        const candidate = prod.variants.find(
          (v) => v.active && (remainingVariantStock.get(v.id) ?? 0) > 0,
        );
        if (candidate) {
          remainingVariantStock.set(candidate.id, (remainingVariantStock.get(candidate.id) ?? 1) - 1);
          return true;
        }
      }
      return false;
    });

  const bundleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: bundle.name,
    description:
      (locale === "ar" ? bundle.descriptionAr || bundle.taglineAr : bundle.descriptionEn || bundle.taglineEn) ||
      bundle.name,
    brand: { "@type": "Brand", name: settings.storeName || "spotaya" },
    ...(bundle.imageUrl
      ? {
          image: bundle.imageUrl.startsWith("http")
            ? bundle.imageUrl
            : `${siteUrl}${bundle.imageUrl}`,
        }
      : {}),
    offers: {
      "@type": "Offer",
      url: `${siteUrl}/${locale}/bundles/${bundle.slug}`,
      priceCurrency: "EGP",
      price: bundle.price,
      availability: bundleInStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-12 space-y-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(bundleJsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <Link
        href={`/${locale}/bundles`}
        className="group inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-bold text-ink-muted hover:border-pine/50 hover:text-pine-text transition-all"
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
        catalogMeta={catalogMeta}
        separateTotal={separateTotal}
      />
    </div>
  );
}
