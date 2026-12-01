import Link from "next/link";
import { notFound } from "next/navigation";
import { BlurReveal } from "@/components/motion/ScrollReveal";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { ProductVisual } from "@/components/ProductVisual";
import { isLocale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import {
  computeBundleSeparateTotal,
  getAllProductsWithVariants,
  getBundles,
  getStoreSettings,
} from "@/lib/catalog";
import { formatMoney } from "@/lib/format";

export default async function BundlesPage(props: PageProps<"/[locale]/bundles">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();

  const dict = getDictionary(locale);
  const [allBundles, allProducts, settings] = await Promise.all([
    getBundles({ activeOnly: true }),
    getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true }),
    getStoreSettings(),
  ]);

  const arrow = locale === "ar" ? "←" : "→";

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <div className="space-y-2 max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-ochre-dark">
          {locale === "ar" ? "باكدجات الشلة" : "SQUAD BUNDLES"}
        </p>
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-ink">
          {dict.bundles.title}
        </h1>
        <p className="text-base text-ink-muted leading-relaxed">{dict.bundles.subtitle}</p>
      </div>

      {/* Free Gift Rules Callout */}
      <div className="grid gap-4 sm:grid-cols-2">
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

        <SpotlightCard accent="amber" className="rounded-3xl p-5">
          <div className="flex items-start gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-ochre text-sm font-extrabold text-[#0b130f] shadow-md shadow-ochre/25">
              2
            </span>
            <div className="space-y-1">
              <p className="text-sm font-bold text-ochre-dark">{dict.bundles.freeOrganizer}</p>
              <p className="text-xs text-ink-muted leading-relaxed">{dict.gifts.organizerLocked}</p>
            </div>
          </div>
        </SpotlightCard>
      </div>

      {/* Bundle Cards */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {allBundles.map((bundle, idx) => {
          const separateTotal = computeBundleSeparateTotal(bundle, allProducts);
          const savings = Math.max(0, separateTotal - bundle.price);
          const tagline = locale === "ar" ? bundle.taglineAr : bundle.taglineEn;
          const description = locale === "ar" ? bundle.descriptionAr : bundle.descriptionEn;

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
                    placeholderLabel={dict.common.placeholderNote}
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
                    <h2 className="text-xl font-extrabold text-ink group-hover:text-pine-text transition-colors" dir="ltr">
                      {bundle.name}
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

                  <div className="flex flex-wrap gap-1.5">
                    {settings.freeGameEnabled && (
                      <span className="rounded-full border border-pine/25 bg-pine/10 px-3 py-1 text-xs font-bold text-pine-text">
                        + {dict.bundles.freeGame}
                      </span>
                    )}
                    {bundle.unlocksTrunkOrganizer && settings.trunkOrganizerEnabled && (
                      <span className="rounded-full border border-ochre/30 bg-ochre/15 px-3 py-1 text-xs font-bold text-ochre-dark">
                        + {dict.bundles.freeOrganizer}
                      </span>
                    )}
                  </div>

                  <div className="mt-auto pt-2">
                    <Link
                      href={`/${locale}/bundles/${bundle.slug}`}
                      className="glare-btn group/btn flex w-full items-center justify-center gap-2 rounded-full bg-pine px-5 py-3 text-sm font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark"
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
