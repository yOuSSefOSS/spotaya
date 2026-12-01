import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HeroScene } from "@/components/HeroScene";
import { GlueDotsCanvas } from "@/components/motion/GlueDotsCanvas";
import { Magnetic } from "@/components/motion/Magnetic";
import { MarqueeTicker } from "@/components/motion/MarqueeTicker";
import { BlurReveal, SplitHeadline } from "@/components/motion/ScrollReveal";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { ProductCard } from "@/components/ProductCard";
import { ProductVisual } from "@/components/ProductVisual";
import { isLocale, type Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import {
  computeBundleSeparateTotal,
  getAllProductsWithVariants,
  getBundles,
  getGovernorates,
  getShippingCoverageCopy,
  getStoreSettings,
} from "@/lib/catalog";
import { formatMoney } from "@/lib/format";
import { getSiteUrl } from "@/lib/site";

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const resolved: Locale = isLocale(locale) ? locale : "en";
  const dict = getDictionary(resolved);
  return {
    title: dict.meta.title,
    description: dict.meta.description,
    alternates: {
      canonical: `/${resolved}`,
      languages: { en: "/en", ar: "/ar", "x-default": "/en" },
    },
  };
}

const STEP_ICONS = [
  <svg key="park" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" />
    <circle cx="12" cy="10" r="2.5" />
  </svg>,
  <svg key="trunk" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 10.5 12 5l9 5.5v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8Z" />
    <path d="M12 5v15.5M3 10.5l9 5 9-5" />
  </svg>,
  <svg key="unfold" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" />
  </svg>,
  <svg key="hangout" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2v3M7 7h10l1 10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L7 7Z" />
    <path d="M9 22h6M10 12h4" />
  </svg>,
];

export default async function HomePage(props: PageProps<"/[locale]">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();

  const dict = getDictionary(locale);
  const [settings, allProducts, allBundles, activeGovs] = await Promise.all([
    getStoreSettings(),
    getAllProductsWithVariants({ activeOnly: true, includeGiftOnly: false }),
    getBundles({ activeOnly: true }),
    getGovernorates({ activeOnly: true }),
  ]);

  const activeSeason = settings.activeSeason;
  const seasonCopy = dict.season[activeSeason];
  const shippingCopy = getShippingCoverageCopy(activeGovs, locale);

  const chairs = allProducts.filter((p) => p.category === "chairs");
  const seasonalPicks = allProducts
    .filter((p) => p.category !== "chairs" && p.seasons.includes(activeSeason))
    .slice(0, 4);
  const fallbackPicks =
    seasonalPicks.length >= 3
      ? seasonalPicks
      : allProducts.filter((p) => p.category !== "chairs").slice(0, 4);

  // Filter featured bundles by activeSeason (hides winter-only kits in summer/core)
  const seasonalFeaturedBundles = allBundles.filter(
    (b) => b.featured && b.seasons.includes(activeSeason),
  );
  const featuredBundles = (
    seasonalFeaturedBundles.length > 0
      ? seasonalFeaturedBundles
      : allBundles.filter((b) => b.featured)
  ).slice(0, 3);

  const arrow = locale === "ar" ? "←" : "→";

  const bundlesSectionTitle =
    settings.freeGameEnabled || settings.trunkOrganizerEnabled
      ? dict.home.bundlesTitle
      : dict.home.bundlesTitleNoGifts;

  const bundlesSectionBody =
    settings.freeGameEnabled && settings.trunkOrganizerEnabled
      ? dict.home.bundlesBody
      : settings.freeGameEnabled
        ? dict.home.bundlesBodyGameOnly
        : settings.trunkOrganizerEnabled
          ? dict.home.bundlesBodyOrganizerOnly
          : dict.home.bundlesBodyNoGifts;

  const heroSurfaceClass =
    activeSeason === "summer"
      ? "bg-gradient-to-b from-[#fdf8ed] via-[#f5f2e6] to-canvas dark:from-[#08121a] dark:via-[#0d1c19] dark:to-canvas"
      : activeSeason === "winter"
        ? "bg-gradient-to-b from-[#f3f6f4] via-[#eef3f1] to-canvas dark:from-[#050c12] dark:via-[#081512] dark:to-canvas"
        : "bg-gradient-to-b from-[#f2f6f3] via-[#edf3ef] to-canvas dark:from-[#050d09] dark:via-[#091812] dark:to-canvas";

  const siteUrl = getSiteUrl();
  const orgJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "spotaya",
        url: siteUrl,
        logo: `${siteUrl}/images/spotaya-logo-sm.png`,
        sameAs: [settings.instagramUrl, settings.tiktokUrl].filter(Boolean),
      },
      {
        "@type": "WebSite",
        name: "spotaya",
        url: `${siteUrl}/${locale}`,
        inLanguage: locale === "ar" ? "ar-EG" : "en",
      },
    ],
  };

  return (
    <div className="space-y-14 sm:space-y-24">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(orgJsonLd).replace(/</g, "\\u003c"),
        }}
      />

      {/* Interactive Glue-Dots Seasonal Hero */}
      <div>
        <section className={`relative overflow-hidden ${heroSurfaceClass}`}>
          <GlueDotsCanvas variant="hero" />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 start-[-8%] h-80 w-80 rounded-full bg-pine-bright/15 dark:bg-pine-bright/12 blur-[100px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 end-[5%] h-80 w-96 rounded-full bg-ochre/18 dark:bg-ochre/12 blur-[110px]"
          />

          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-20 lg:py-24">
            <div className="grid gap-8 sm:gap-12 lg:grid-cols-12 lg:items-center">
              <div className="min-w-0 lg:col-span-6 space-y-4 sm:space-y-6">
                <div className="inline-flex items-center gap-2.5 rounded-full border border-line-strong/80 glass-panel px-3.5 sm:px-4 py-1.5 text-[11.5px] sm:text-xs font-bold tracking-wide text-pine-text shadow-xs">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-ochre opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-ochre" />
                  </span>
                  <span className="shiny-text">{seasonCopy.eyebrow}</span>
                </div>

                <SplitHeadline
                  text={seasonCopy.title}
                  className="text-[2.1rem] sm:text-5xl lg:text-[3.6rem] font-extrabold tracking-tight leading-[1.08] rtl:leading-[1.22] text-ink"
                  highlightLast={2}
                />

                <p className="max-w-lg text-sm sm:text-lg text-ink-muted leading-relaxed">
                  {seasonCopy.body}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Magnetic strength={0.22}>
                    <Link
                      href={`/${locale}/shop`}
                      className="glare-btn inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-ochre px-6 sm:px-7 py-3 text-sm font-extrabold text-[#0b130f] shadow-xl shadow-ochre/25 hover:bg-ochre-hover"
                    >
                      <span>{seasonCopy.cta}</span>
                      <span aria-hidden="true">{arrow}</span>
                    </Link>
                  </Magnetic>

                  <Magnetic strength={0.22}>
                    <Link
                      href={`/${locale}/bundles`}
                      className="glare-btn inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-line-strong glass-panel px-5 sm:px-6 py-3 text-sm font-bold text-ink hover:border-pine/60 hover:text-pine-text shadow-sm"
                    >
                      <span>{dict.home.bundlesCta}</span>
                    </Link>
                  </Magnetic>
                </div>

                {/* Live micro-perk pills — strictly synced with settings */}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-semibold text-ink-muted">
                  {settings.autoDiscountPercent > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/75 px-3 py-1 backdrop-blur-sm">
                      <span className="h-1.5 w-1.5 rounded-full bg-ochre" />
                      {locale === "ar"
                        ? `خصم ${settings.autoDiscountPercent}% فوق ${formatMoney(settings.autoDiscountThreshold, locale)}`
                        : `${settings.autoDiscountPercent}% off over ${formatMoney(settings.autoDiscountThreshold, locale)}`}
                    </span>
                  )}
                  {settings.freeGameEnabled && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/75 px-3 py-1 backdrop-blur-sm">
                      <span className="h-1.5 w-1.5 rounded-full bg-pine-bright" />
                      {dict.bundles.freeGame}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/75 px-3 py-1 backdrop-blur-sm">
                    <span className="h-1.5 w-1.5 rounded-full bg-pine-bright" />
                    {dict.footer.payments}
                  </span>
                </div>
              </div>

              <div className="min-w-0 lg:col-span-6">
                <HeroScene
                  season={activeSeason}
                  locale={locale}
                  freeGameEnabled={settings.freeGameEnabled}
                  trunkOrganizerEnabled={settings.trunkOrganizerEnabled}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Kinetic Infinite Marquee Strip */}
        <MarqueeTicker
          locale={locale}
          autoDiscountPercent={settings.autoDiscountPercent}
          autoDiscountThreshold={formatMoney(settings.autoDiscountThreshold, locale)}
          freeGameEnabled={settings.freeGameEnabled}
          trunkOrganizerEnabled={settings.trunkOrganizerEnabled}
          shippingCoverageText={shippingCopy.marqueeText}
        />
      </div>

      {/* How a spot happens — 4-step Bento Spotlight Grid */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <BlurReveal>
          <div className="flex items-end justify-between gap-4 mb-6 sm:mb-8">
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-pine-text">
                {locale === "ar" ? "في أقل من دقيقة" : "UNDER A MINUTE"}
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                {dict.home.howTitle}
              </h2>
            </div>
          </div>
        </BlurReveal>

        <div className="grid gap-3.5 sm:gap-4 grid-cols-2 lg:grid-cols-4">
          {dict.home.steps.map((step, index) => (
            <BlurReveal key={step.title} delay={index * 70}>
              <SpotlightCard
                tilt
                accent={index % 2 === 1 ? "amber" : "emerald"}
                className="group rounded-3xl p-4 sm:p-6 h-full"
              >
                <div className="flex items-center justify-between mb-3.5 sm:mb-5">
                  <span className="inline-flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-2xl border border-line bg-canvas text-pine-text group-hover:bg-pine group-hover:text-white group-hover:border-pine group-hover:scale-105 group-hover:-rotate-3 transition-all duration-300 shadow-xs">
                    {STEP_ICONS[index]}
                  </span>
                  <span className="text-2xl sm:text-3xl font-black tracking-tighter text-line-strong/80 group-hover:text-ochre/80 transition-colors select-none">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-ink">{step.title}</h3>
                <p className="mt-1 sm:mt-1.5 text-xs sm:text-sm text-ink-muted leading-relaxed">{step.body}</p>
              </SpotlightCard>
            </BlurReveal>
          ))}
        </div>
      </section>

      {/* Pick Your Chair — Everyday vs Pro */}
      {chairs.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 sm:px-6">
          <BlurReveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
              <div className="space-y-1.5 max-w-xl">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-ochre-dark">
                  {locale === "ar" ? "المنتج الأساسي" : "HERO GEAR"}
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                  {dict.home.chairsTitle}
                </h2>
                <p className="text-sm sm:text-base text-ink-muted">{dict.home.chairsBody}</p>
              </div>
              <Magnetic strength={0.2}>
                <Link
                  href={`/${locale}/compare`}
                  className="group inline-flex min-h-[44px] items-center justify-center gap-2 self-start sm:self-auto rounded-full border border-pine/40 bg-surface px-5 py-2.5 text-sm font-bold text-pine-text hover:bg-pine hover:text-white hover:border-pine transition-all duration-200 shadow-xs"
                >
                  <span>{dict.home.compareCta}</span>
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-200 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
                  >
                    {arrow}
                  </span>
                </Link>
              </Magnetic>
            </div>
          </BlurReveal>

          <div className="grid gap-5 sm:gap-6 md:grid-cols-2">
            {chairs.map((chair, idx) => (
              <BlurReveal key={chair.id} delay={idx * 90} className="h-full">
                <ProductCard product={chair} locale={locale} />
              </BlurReveal>
            ))}
          </div>
        </section>
      )}

      {/* Automatic >700 EGP 10% Discount Glue-Dots Banner */}
      {settings.autoDiscountPercent > 0 && (
        <section className="mx-auto max-w-6xl px-4 sm:px-6">
          <BlurReveal>
            <div className="relative overflow-hidden rounded-[2rem] border border-pine-bright/25 bg-[#062415] dark:bg-[#081a12] px-6 py-9 sm:px-12 sm:py-12 text-white shadow-2xl shadow-pine/15">
              <GlueDotsCanvas variant="banner" forceDark />

              <div
                aria-hidden="true"
                className="pointer-events-none absolute -end-20 -top-20 h-72 w-72 rounded-full bg-ochre/20 blur-3xl"
              />

              <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="space-y-2.5 max-w-xl">
                  <span className="inline-flex items-center gap-2 rounded-full bg-ochre-bright px-3.5 py-1 text-xs font-extrabold text-[#0b130f] shadow-md shadow-ochre/30">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#0b130f]" />
                    {fmt(dict.home.discountBadge, { percent: settings.autoDiscountPercent })}
                  </span>
                  <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                    {fmt(dict.home.discountTitle, {
                      threshold: formatMoney(settings.autoDiscountThreshold, locale),
                      percent: settings.autoDiscountPercent,
                    })}
                  </h2>
                  <p className="text-sm sm:text-base text-white/80 leading-relaxed">
                    {dict.home.discountBody}
                  </p>
                </div>

                <Magnetic strength={0.25}>
                  <Link
                    href={`/${locale}/shop`}
                    className="glare-btn shrink-0 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-ochre-bright px-7 py-3.5 text-sm font-extrabold text-[#0b130f] shadow-xl shadow-black/30 hover:bg-[#ffbe2e]"
                  >
                    <span>{dict.nav.shop}</span>
                    <span aria-hidden="true">{arrow}</span>
                  </Link>
                </Magnetic>
              </div>
            </div>
          </BlurReveal>
        </section>
      )}

      {/* Bundles = Free Stuff (season-filtered!) */}
      {featuredBundles.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 sm:px-6">
          <BlurReveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
              <div className="space-y-1.5 max-w-xl">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-ochre-dark">
                  {settings.freeGameEnabled || settings.trunkOrganizerEnabled
                    ? locale === "ar"
                      ? "أوفر بكتير + هدايا"
                      : "SQUAD VALUE + FREE GIFTS"
                    : locale === "ar"
                      ? "أوفر للشلة"
                      : "SQUAD VALUE"}
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                  {bundlesSectionTitle}
                </h2>
                <p className="text-sm sm:text-base text-ink-muted">{bundlesSectionBody}</p>
              </div>
              <Link
                href={`/${locale}/bundles`}
                className="group inline-flex min-h-[44px] items-center gap-1.5 self-start sm:self-auto rounded-full border border-line bg-surface px-5 py-2.5 text-sm font-bold text-ink hover:border-pine/50 hover:text-pine-text transition-all"
              >
                <span>{dict.common.seeAll}</span>
                <span
                  aria-hidden="true"
                  className="transition-transform duration-200 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
                >
                  {arrow}
                </span>
              </Link>
            </div>
          </BlurReveal>

          <div
            className={`grid gap-5 sm:gap-6 ${
              featuredBundles.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3"
            }`}
          >
            {featuredBundles.map((bundle, idx) => {
              const separate = computeBundleSeparateTotal(bundle, allProducts);
              const savings = Math.max(0, separate - bundle.price);
              const tagline = locale === "ar" ? bundle.taglineAr : bundle.taglineEn;
              const giftCount =
                (settings.freeGameEnabled ? 1 : 0) +
                (bundle.unlocksTrunkOrganizer && settings.trunkOrganizerEnabled ? 1 : 0);
              const giftBadgeLabel =
                giftCount > 0
                  ? locale === "ar"
                    ? `+${giftCount} هدية`
                    : `+${giftCount} ${giftCount === 1 ? "GIFT" : "GIFTS"}`
                  : null;

              return (
                <BlurReveal key={bundle.id} delay={idx * 80} className="h-full">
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
                        giftBadgeLabel={giftBadgeLabel}
                        placeholderLabel={dict.common.placeholderNote}
                        className="h-full w-full"
                      />
                      {savings > 0 && (
                        <span className="absolute top-3 start-3 z-20 rounded-full bg-ochre px-3 py-1 text-xs font-extrabold text-[#0b130f] shadow-md shadow-ochre/25">
                          {fmt(dict.common.save, { amount: formatMoney(savings, locale) })}
                        </span>
                      )}
                    </Link>

                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-lg font-extrabold text-ink group-hover:text-pine-text transition-colors">
                          <span dir="ltr" className="inline-block">
                            {bundle.name}
                          </span>
                        </h3>
                        <div className="text-end shrink-0">
                          <p className="text-lg font-extrabold text-ink">
                            {formatMoney(bundle.price, locale)}
                          </p>
                          {separate > bundle.price && (
                            <p className="text-xs text-ink-muted line-through">
                              {formatMoney(separate, locale)}
                            </p>
                          )}
                        </div>
                      </div>

                      <p className="mt-1.5 text-sm text-ink-muted leading-relaxed">{tagline}</p>

                      {(settings.freeGameEnabled ||
                        (bundle.unlocksTrunkOrganizer && settings.trunkOrganizerEnabled)) && (
                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {settings.freeGameEnabled && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-pine/25 bg-pine/10 px-2.5 py-1 text-[11px] font-bold text-pine-text">
                              <span>+</span>
                              <span>{dict.bundles.freeGame}</span>
                            </span>
                          )}
                          {bundle.unlocksTrunkOrganizer && settings.trunkOrganizerEnabled && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-ochre/30 bg-ochre/15 px-2.5 py-1 text-[11px] font-bold text-ochre-dark">
                              <span>+</span>
                              <span>{dict.bundles.freeOrganizer}</span>
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-auto pt-5">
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
        </section>
      )}

      {/* Active Season Picks */}
      {fallbackPicks.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 sm:px-6">
          <BlurReveal>
            <div className="flex items-end justify-between gap-4 mb-6 sm:mb-8">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-pine-text">
                  {seasonCopy.eyebrow}
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                  {seasonCopy.sectionTitle}
                </h2>
              </div>
              <Link
                href={`/${locale}/shop`}
                className="group inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-pine-text hover:text-ochre-dark transition-colors"
              >
                <span>{dict.common.seeAll}</span>
                <span
                  aria-hidden="true"
                  className="transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
                >
                  {arrow}
                </span>
              </Link>
            </div>
          </BlurReveal>

          <div
            className={`grid gap-5 sm:gap-6 sm:grid-cols-2 ${
              fallbackPicks.length <= 2
                ? "lg:grid-cols-2"
                : fallbackPicks.length === 3
                  ? "lg:grid-cols-3"
                  : "lg:grid-cols-4"
            }`}
          >
            {fallbackPicks.map((product, idx) => (
              <BlurReveal key={product.id} delay={idx * 65} className="h-full">
                <ProductCard product={product} locale={locale} />
              </BlurReveal>
            ))}
          </div>
        </section>
      )}

      {/* Trust Strip — Dynamic Shipping Coverage */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <BlurReveal>
          <div className="grid gap-3.5 sm:gap-4 grid-cols-2 lg:grid-cols-4">
            {[
              {
                text: dict.home.trust.cod,
                icon: (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="6" width="20" height="12" rx="2" />
                    <circle cx="12" cy="12" r="2.5" />
                    <path d="M6 12h.01M18 12h.01" />
                  </svg>
                ),
              },
              {
                text: dict.home.trust.instapay,
                icon: (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" />
                  </svg>
                ),
              },
              {
                text: shippingCopy.trustText,
                icon: (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
                    <path d="M15 18H9" />
                    <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
                    <circle cx="17" cy="18" r="2" />
                    <circle cx="7" cy="18" r="2" />
                  </svg>
                ),
              },
              {
                text: dict.home.trust.returns,
                icon: (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 7v6h6" />
                    <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
                  </svg>
                ),
              },
            ].map((item, idx) => (
              <SpotlightCard
                key={item.text}
                accent={idx % 2 === 1 ? "amber" : "emerald"}
                className="group rounded-3xl p-4 sm:p-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3.5">
                  <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-canvas text-pine-text group-hover:bg-pine group-hover:text-white group-hover:border-pine group-hover:scale-105 transition-all duration-300">
                    {item.icon}
                  </span>
                  <p className="text-xs sm:text-sm font-bold text-ink leading-snug">{item.text}</p>
                </div>
              </SpotlightCard>
            ))}
          </div>
        </BlurReveal>
      </section>

      {/* Social Strip */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <BlurReveal>
          <div className="relative overflow-hidden rounded-[2rem] border border-line bg-surface px-6 py-9 sm:px-12 sm:py-12 shadow-lg">
            <GlueDotsCanvas variant="subtle" />

            <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-ochre-dark">
                  @spotaya.eg
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                  {dict.home.socialTitle}
                </h2>
                <p className="text-sm sm:text-base text-ink-muted">{dict.home.socialBody}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                {settings.instagramUrl && (
                  <Magnetic strength={0.25}>
                    <a
                      href={settings.instagramUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="glare-btn inline-flex min-h-[46px] items-center gap-2 rounded-full bg-ochre px-6 py-3 text-sm font-extrabold text-[#0b130f] shadow-lg shadow-ochre/20 hover:bg-ochre-hover"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                        <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
                        <circle cx="12" cy="12" r="4.5" />
                        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                      </svg>
                      <span>Instagram</span>
                    </a>
                  </Magnetic>
                )}
                {settings.tiktokUrl && (
                  <Magnetic strength={0.25}>
                    <a
                      href={settings.tiktokUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="glare-btn inline-flex min-h-[46px] items-center gap-2 rounded-full border border-line-strong bg-canvas/80 backdrop-blur-md px-6 py-3 text-sm font-bold text-ink hover:border-pine hover:text-pine-text"
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
                      </svg>
                      <span>TikTok</span>
                    </a>
                  </Magnetic>
                )}
              </div>
            </div>
          </div>
        </BlurReveal>
      </section>
    </div>
  );
}
