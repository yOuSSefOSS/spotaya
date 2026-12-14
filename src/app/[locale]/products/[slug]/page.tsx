import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductDetailClient } from "@/components/ProductDetailClient";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import {
  getAllProductsWithVariants,
  getBundles,
  getProductBySlug,
  getStoreSettings,
} from "@/lib/catalog";
import { deriveCatalogMeta, formatBundleContentsSummary } from "@/lib/catalog-relations";
import { formatMoney } from "@/lib/format";
import { getSiteUrl } from "@/lib/site";

export async function generateMetadata(props: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await props.params;
  const resolved: Locale = isLocale(locale) ? locale : "en";
  const product = await getProductBySlug(slug, { activeOnly: true });
  if (!product) {
    return { title: "Product not found" };
  }

  const description =
    (resolved === "ar" ? product.taglineAr || product.descriptionAr : product.taglineEn || product.descriptionEn) ||
    `${product.name} — ${formatMoney(product.price, resolved)}`;
  const shareDescription =
    product.taglineAr ||
    product.descriptionAr ||
    `${product.name} — ${formatMoney(product.price, "ar")} · سيبك من دوشة الكافيهات، اطلبها دلوقتي كاش أو InstaPay.`;
  const shareImageUrl =
    product.imageUrl ||
    product.variants.find((v) => v.active && v.imageUrl)?.imageUrl ||
    "/images/spotaya-share-logo.png";

  return {
    title: `${product.name} — ${formatMoney(product.price, resolved)}`,
    description,
    alternates: {
      canonical: `/${resolved}/products/${product.slug}`,
      languages: {
        en: `/en/products/${product.slug}`,
        ar: `/ar/products/${product.slug}`,
        "x-default": `/en/products/${product.slug}`,
      },
    },
    openGraph: {
      title: `${product.name} — ${formatMoney(product.price, "ar")}`,
      description: shareDescription,
      url: `/${resolved}/products/${product.slug}`,
      images: [
        shareImageUrl === "/images/spotaya-share-logo.png"
          ? { url: shareImageUrl, width: 1200, height: 630, alt: product.name }
          : { url: shareImageUrl, alt: product.name },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} — ${formatMoney(product.price, "ar")}`,
      description: shareDescription,
      images: [shareImageUrl],
    },
  };
}

export default async function ProductPage(props: PageProps<"/[locale]/products/[slug]">) {
  const [{ locale, slug }, searchParams] = await Promise.all([props.params, props.searchParams]);
  if (!isLocale(locale)) notFound();

  const rawVariant = Array.isArray(searchParams.variant)
    ? searchParams.variant[0]
    : searchParams.variant;
  const parsedVariant = rawVariant ? Number(rawVariant) : NaN;
  const initialVariantId =
    Number.isInteger(parsedVariant) && parsedVariant > 0 ? parsedVariant : null;

  const [product, allProducts, settings, activeBundles] = await Promise.all([
    getProductBySlug(slug, { activeOnly: true }),
    getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true }),
    getStoreSettings(),
    getBundles({ activeOnly: true }),
  ]);

  if (!product) notFound();

  const dict = getDictionary(locale);
  const catalogMeta = deriveCatalogMeta(allProducts, activeBundles, settings);

  // Dynamic DB lookup for matching upsell bundle (zero hardcoded slugs or counts!)
  const matchingBundles = activeBundles.filter((b) =>
    b.slots.some((slot) => slot.productIds.includes(product.id)),
  );
  const upsellRow =
    matchingBundles.find((b) => b.unlocksTrunkOrganizer) ?? matchingBundles[0] ?? null;
  const organizerRow = activeBundles.find((b) => b.unlocksTrunkOrganizer) ?? activeBundles[0] ?? null;

  const upsellBundle = upsellRow
    ? {
        slug: upsellRow.slug,
        name: upsellRow.name,
        price: upsellRow.price,
        unlocksTrunkOrganizer: upsellRow.unlocksTrunkOrganizer,
        contentsSummary: formatBundleContentsSummary(upsellRow, allProducts, locale),
      }
    : null;
  const organizerBundle = organizerRow
    ? {
        slug: organizerRow.slug,
        name: organizerRow.name,
        price: organizerRow.price,
        unlocksTrunkOrganizer: organizerRow.unlocksTrunkOrganizer,
        contentsSummary: formatBundleContentsSummary(organizerRow, allProducts, locale),
      }
    : null;

  const siteUrl = getSiteUrl();
  const hasStock = product.variants.some((v) => v.active && v.stock > 0);
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description:
      (locale === "ar" ? product.descriptionAr || product.taglineAr : product.descriptionEn || product.taglineEn) ||
      product.name,
    sku: product.variants[0]?.sku ?? product.slug,
    brand: { "@type": "Brand", name: settings.storeName || "spotaya" },
    ...(product.imageUrl
      ? {
          image: product.imageUrl.startsWith("http")
            ? product.imageUrl
            : `${siteUrl}${product.imageUrl}`,
        }
      : {}),
    offers: {
      "@type": "Offer",
      url: `${siteUrl}/${locale}/products/${product.slug}`,
      priceCurrency: "EGP",
      price: product.price,
      availability: hasStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-12 space-y-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(productJsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <Link
        href={`/${locale}/shop`}
        className="group inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-bold text-ink-muted hover:border-pine/50 hover:text-pine-text transition-all"
      >
        <span
          aria-hidden="true"
          className="transition-transform duration-200 group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5"
        >
          {locale === "ar" ? "→" : "←"}
        </span>
        <span>{dict.common.backToShop}</span>
      </Link>

      <ProductDetailClient
        product={product}
        locale={locale}
        settings={settings}
        catalogMeta={catalogMeta}
        upsellBundle={upsellBundle}
        organizerBundle={organizerBundle}
        initialVariantId={initialVariantId}
      />
    </div>
  );
}
