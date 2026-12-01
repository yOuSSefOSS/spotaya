import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BlurReveal } from "@/components/motion/ScrollReveal";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { ProductVisual } from "@/components/ProductVisual";
import { isLocale, type Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import {
  computeBundleSeparateTotal,
  getAllProductsWithVariants,
  getBundles,
  getStoreSettings,
} from "@/lib/catalog";
import {
  deriveBundleVisualHints,
  deriveCatalogMeta,
  summarizeBundleIncludedProducts,
} from "@/lib/catalog-relations";
import { formatMoney } from "@/lib/format";

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const resolved: Locale = isLocale(locale) ? locale : "en";
  const dict = getDictionary(resolved);
  return {
    title: dict.bundles.title,
    description: dict.bundles.subtitle,
    alternates: {
      canonical: `/${resolved}/bundles`,
      languages: { en: "/en/bundles", ar: "/ar/bundles", "x-default": "/en/bundles" },
    },
  };
}

export default async function BundlesPage(props: PageProps<"/[locale]/bundles">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();

  const dict = getDictionary(locale);
  const [allBundles, allProducts, settings] = await Promise.all([
    getBundles({ activeOnly: true }),
    getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true }),
    getStoreSettings(),
  ]);

  const catalogMeta = deriveCatalogMeta(allProducts, allBundles, settings);
  const arrow = locale === "ar" ? "←" : "→";
  const showGiftCallouts = settings.freeGameEnabled || settings.trunkOrganizerEnabled;
  const showPlaceholderNote = settings.showPlaceholderPhotoNote !== false;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-14 space-y-8 sm:space-y-10">
      <div className="space-y-2 max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-ochre-dark">
          {dict.bundles.eyebrow}
        </p>
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-ink">
          {dict.bundles.title}
        </h1>
        <p className="text-base text-ink-muted leading-relaxed">
          {settings.freeGameEnabled ? dict.bundles.subtitle : dict.bundles.subtitleNoGifts}
        </p>
      </div>

      {/* Free Gift Rules Callout — gated strictly on live toggles & relational names */}
      {showGiftCallouts && (
        <div
          className={`grid gap-4 ${
            settings.freeGameEnabled && settings.trunkOrganizerEnabled ? "sm:grid-cols-2" : ""
          }`}
        >
          {settings.freeGameEnabled && (
            <SpotlightCard accent="emerald" className="rounded-3xl p-5">
              <div className="flex items-start gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-pine text-sm font-extrabold text-white shadow-md shadow-pine/25">
                  1
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-pine-text">{dict.bundles.freeGame}</p>
                  <p className="text-xs text-ink-muted leading-relaxed">{dict.gifts.gameLocked}</p>
                </div>
              </div>
            </SpotlightCard>
          )}

          {settings.trunkOrganizerEnabled && (
            <SpotlightCard accent="amber" className="rounded-3xl p-5">
              <div className="flex items-start gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-ochre text-sm font-extrabold text-[#0b130f] shadow-md shadow-ochre/25">
                  {settings.freeGameEnabled ? "2" : "1"}
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-ochre-dark">
                    {fmt(dict.bundles.freeOrganizer, {
                      organizer: catalogMeta.organizerProductName,
                    })}
                  </p>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    {fmt(dict.gifts.organizerLocked, {
                      bundle: catalogMeta.organizerBundleName,
                      organizer: catalogMeta.organizerProductName,
                    })}
                  </p>
                </div>
              </div>
            </SpotlightCard>
          )}
        </div>
      )}

      {/* Bundle Cards */}
      <div className="grid gap-5 sm:gap-6 md:grid-cols-2 lg:grid-cols-3">
        {allBundles.map((bundle, idx) => {
          const separateTotal = computeBundleSeparateTotal(bundle, allProducts);
          const savings = Math.max(0, separateTotal - bundle.price);
          const tagline = locale === "ar" ? bundle.taglineAr : bundle.taglineEn;
          const description = locale === "ar" ? bundle.descriptionAr : bundle.descriptionEn;
          const includes = summarizeBundleIncludedProducts(bundle, allProducts);
          const visualHints = deriveBundleVisualHints(bundle, allProducts);
          const giftCount =
            (settings.freeGameEnabled ? 1 : 0) +
            (bundle.unlocksTrunkOrganizer && settings.trunkOrganizerEnabled ? 1 : 0);
          const giftBadgeLabel =
            giftCount > 0
              ? locale === "ar"
                ? giftCount === 1
                  ? "+هدية"
                  : giftCount === 2
                    ? "+هديتين"
                    : `+${giftCount} هدايا`
                : `+${giftCount} ${giftCount === 1 ? "GIFT" : "GIFTS"}`
              : null;

          return (
            <BlurReveal key={bundle.id} delay={idx * 75} className="h-full">
              <SpotlightCard
                as="article"
                accent={bundle.unlocksTrunkOrganizer ? "amber" : "emerald"}
                className="group overflow-hidden rounded-3xl h-full"
              >
                <Link
                  href={`/${locale}/bundles/${bundle.slug}`}
                  className="relative block aspect-[4/3] overflow-hidden"
                >
                  <ProductVisual
                    slug={bundle.slug}
                    name={bundle.name}
                    imageUrl={bundle.imageUrl}
                    isBundle
                    unlocksTrunkOrganizer={bundle.unlocksTrunkOrganizer}
                    bundleVisualKind={visualHints.visualKind}
                    bundleIsPro={visualHints.isPro}
                    bundleGameBoxName={visualHints.gameBoxName}
                    giftBadgeLabel={giftBadgeLabel}
                    placeholderLabel={showPlaceholderNote ? dict.common.placeholderNote : undefined}
                    className="h-full w-full"
                  />
                  {savings > 0 && (
                    <span className="absolute top-3 start-3 z-20 rounded-full bg-ochre px-3 py-1 text-xs font-extrabold text-[#0b130f] shadow-md">
                      {fmt(dict.common.save, { amount: formatMoney(savings, locale) })}
                    </span>
                  )}
                </Link>

                <div className="flex flex-1 flex-col p-5 sm:p-6 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-xl font-extrabold text-ink group-hover:text-pine-text transition-colors">
                      <span dir="ltr" className="inline-block">
                        {bundle.name}
                      </span>
                    </h2>
                    <div className="text-end shrink-0">
                      <p className="text-xl font-extrabold text-ink">
                        {formatMoney(bundle.price, locale)}
                      </p>
                      {separateTotal > bundle.price && (
                        <p className="text-xs text-ink-muted line-through">
                          {formatMoney(separateTotal, locale)}
                        </p>
                      )}
                    </div>
                  </div>

                  <p className="text-sm text-ink-muted">{tagline}</p>
                  {description && (
                    <p className="text-xs text-ink-muted/90 leading-relaxed">{description}</p>
                  )}

                  {/* Relational Included Products Pills */}
                  {includes.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {includes.map((inc) => (
                        <span
                          key={inc.productId}
                          dir="ltr"
                          className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted"
                        >
                          {inc.count}× {inc.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {(settings.freeGameEnabled ||
                    (bundle.unlocksTrunkOrganizer && settings.trunkOrganizerEnabled)) && (
                    <div className="flex flex-wrap gap-1.5">
                      {settings.freeGameEnabled && (
                        <span className="rounded-full border border-pine/25 bg-pine/10 px-3 py-1 text-xs font-bold text-pine-text">
                          + {dict.bundles.freeGame}
                        </span>
                      )}
                      {bundle.unlocksTrunkOrganizer && settings.trunkOrganizerEnabled && (
                        <span className="rounded-full border border-ochre/30 bg-ochre/15 px-3 py-1 text-xs font-bold text-ochre-dark">
                          +{" "}
                          {fmt(dict.bundles.freeOrganizer, {
                            organizer: catalogMeta.organizerProductName,
                          })}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-auto pt-2">
                    <Link
                      href={`/${locale}/bundles/${bundle.slug}`}
                      className="glare-btn group/btn flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-pine px-5 py-3 text-sm font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark"
                    >
                      <span>{dict.bundles.build}</span>
                      <span
                        aria-hidden="true"
                        className="transition-transform duration-200 group-hover/btn:translate-x-1 rtl:group-hover/btn:-translate-x-1"
                      >
                        {arrow}
                      </span>
                    </Link>
                  </div>
                </div>
              </SpotlightCard>
            </BlurReveal>
          );
        })}
      </div>
    </div>
  );
}
