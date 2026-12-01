import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HomeSectionNav, type HomeSectionAnchor } from "@/components/HomeSectionNav";
import { GlueDotsCanvas } from "@/components/motion/GlueDotsCanvas";
import { Magnetic } from "@/components/motion/Magnetic";
import { MarqueeTicker } from "@/components/motion/MarqueeTicker";
import { BlurReveal, SplitHeadline } from "@/components/motion/ScrollReveal";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { ProductCard } from "@/components/ProductCard";
import { ProductVisual } from "@/components/ProductVisual";
import type { Category } from "@/db/schema";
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
import {
  deriveBundleVisualHints,
  deriveCatalogMeta,
  summarizeBundleIncludedProducts,
} from "@/lib/catalog-relations";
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

const QUICK_CATEGORIES: Category[] = ["chairs", "tables", "blankets", "games"];

export default async function HomePage(props: PageProps<"/[locale]">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();

  const dict = getDictionary(locale);
  const [settings, allProductsWithGifts, allBundles, activeGovs] = await Promise.all([
    getStoreSettings(),
    getAllProductsWithVariants({ activeOnly: true, includeGiftOnly: true }),
    getBundles({ activeOnly: true }),
    getGovernorates({ activeOnly: true }),
  ]);

  const allProducts = allProductsWithGifts.filter((p) => !p.giftOnly);
  const catalogMeta = deriveCatalogMeta(allProductsWithGifts, allBundles, settings);

  const activeSeason = settings.activeSeason;
  const seasonCopy = dict.season[activeSeason];
  const shippingCopy = getShippingCoverageCopy(activeGovs, locale);
  const storeName = settings.storeName || "spotaya";

  // Custom Hero overrides from /admin/settings (falls back cleanly to activeSeason copy)
  const heroEyebrow =
    (locale === "ar" ? settings.heroEyebrowAr : settings.heroEyebrowEn)?.trim() ||
    seasonCopy.eyebrow;
  const heroTitle =
    (locale === "ar" ? settings.heroTitleAr : settings.heroTitleEn)?.trim() || seasonCopy.title;
  const heroSubtitle =
    (locale === "ar" ? settings.heroSubtitleAr : settings.heroSubtitleEn)?.trim() ||
    seasonCopy.body;
  const heroCta =
    (locale === "ar" ? settings.heroCtaAr : settings.heroCtaEn)?.trim() || seasonCopy.cta;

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

  const flagshipBundle =
    featuredBundles.find((b) => b.unlocksTrunkOrganizer) ?? featuredBundles[0] ?? allBundles[0] ?? null;
  const flagshipSeparate = flagshipBundle
    ? computeBundleSeparateTotal(flagshipBundle, allProductsWithGifts)
    : 0;
  const flagshipSavings = flagshipBundle ? Math.max(0, flagshipSeparate - flagshipBundle.price) : 0;
  const flagshipIncludes = flagshipBundle
    ? summarizeBundleIncludedProducts(flagshipBundle, allProductsWithGifts)
    : [];

  // Live category tiles (computed relationally from active Postgres products)
  const categoryShortcuts = QUICK_CATEGORIES.map((cat) => {
    const matching = allProducts.filter((p) => p.category === cat);
    if (matching.length === 0) return null;
    const minPrice = Math.min(...matching.map((p) => p.price));
    return {
      category: cat,
      label: dict.categories[cat],
      count: matching.length,
      minPrice,
      href: `/${locale}/shop?category=${cat}`,
    };
  }).filter((x): x is NonNullable<typeof x> => x !== null);

  const arrow = locale === "ar" ? "←" : "→";
  const showPlaceholderNote = settings.showPlaceholderPhotoNote !== false;
  const lowStockThreshold = settings.lowStockBadgeThreshold ?? 5;

  const bundlesSectionTitle =
    settings.freeGameEnabled || settings.trunkOrganizerEnabled
      ? dict.home.bundlesTitle
      : dict.home.bundlesTitleNoGifts;

  const bundlesSectionBody =
    settings.freeGameEnabled && settings.trunkOrganizerEnabled
      ? fmt(dict.home.bundlesBody, {
          bundle: catalogMeta.organizerBundleName,
          organizer: catalogMeta.organizerProductName,
        })
      : settings.freeGameEnabled
        ? dict.home.bundlesBodyGameOnly
        : settings.trunkOrganizerEnabled
          ? fmt(dict.home.bundlesBodyOrganizerOnly, {
              bundle: catalogMeta.organizerBundleName,
              organizer: catalogMeta.organizerProductName,
            })
          : dict.home.bundlesBodyNoGifts;

  const heroSurfaceClass =
    activeSeason === "summer"
      ? "bg-gradient-to-b from-[#fdf8ed] via-[#f5f2e6] to-canvas dark:from-[#08121a] dark:via-[#0d1c19] dark:to-canvas"
      : activeSeason === "winter"
        ? "bg-gradient-to-b from-[#f3f6f4] via-[#eef3f1] to-canvas dark:from-[#050c12] dark:via-[#081512] dark:to-canvas"
        : "bg-gradient-to-b from-[#f2f6f3] via-[#edf3ef] to-canvas dark:from-[#050d09] dark:via-[#091812] dark:to-canvas";

  const paymentPillText =
    settings.codEnabled && settings.instapayEnabled
      ? dict.footer.payments
      : settings.instapayEnabled
        ? dict.checkout.instapay
        : dict.checkout.cod;

  const freeShippingThresholdText =
    settings.freeShippingThreshold && settings.freeShippingThreshold > 0
      ? formatMoney(settings.freeShippingThreshold, locale)
      : null;

  // Dynamic mobile scroll-spy anchors based on currently visible sections
  const mobileSectionAnchors: HomeSectionAnchor[] = [
    ...(settings.showHowItWorks !== false
      ? [{ id: "how-it-works", label: dict.nav.sections.how }]
      : []),
    ...(chairs.length > 0 ? [{ id: "chairs", label: dict.nav.sections.chairs }] : []),
    ...(featuredBundles.length > 0 ? [{ id: "bundles", label: dict.nav.sections.bundles }] : []),
    ...(fallbackPicks.length > 0 ? [{ id: "picks", label: dict.nav.sections.picks }] : []),
  ];

  const siteUrl = getSiteUrl();
  const orgJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: storeName,
        url: siteUrl,
        logo: `${siteUrl}/images/spotaya-logo-sm.png`,
        sameAs: [settings.instagramUrl, settings.tiktokUrl, settings.facebookUrl].filter(Boolean),
      },
      {
        "@type": "WebSite",
        name: storeName,
        url: `${siteUrl}/${locale}`,
        inLanguage: locale === "ar" ? "ar-EG" : "en",
      },
    ],
  };

  return (
    <div className="space-y-12 sm:space-y-24">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(orgJsonLd).replace(/</g, "\\u003c"),
        }}
      />

      {/* Focused Editorial Hero + Relational Live Quick-Shop Panel (Zero Cartoon SVG!) */}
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

          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-7 sm:py-16 lg:py-20">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
              {/* Left: Sharp Editorial Copy + CTAs */}
              <div className="min-w-0 lg:col-span-7 space-y-4 sm:space-y-6">
                <div className="inline-flex items-center gap-2.5 rounded-full border border-line-strong/80 glass-panel px-3.5 sm:px-4 py-1.5 text-[11.5px] sm:text-xs font-bold tracking-wide text-pine-text shadow-xs">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-ochre opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-ochre" />
                  </span>
                  <span className="shiny-text">{heroEyebrow}</span>
                </div>

                <SplitHeadline
                  text={heroTitle}
                  className="text-[2rem] sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight leading-[1.08] rtl:leading-[1.24] text-ink"
                  highlightLast={2}
                />

                <p className="max-w-xl text-sm sm:text-lg text-ink-muted leading-relaxed">
                  {heroSubtitle}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Magnetic strength={0.22}>
                    <Link
                      href={`/${locale}/shop`}
                      className="glare-btn inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-ochre px-6 sm:px-7 py-3 text-sm font-extrabold text-[#0b130f] shadow-xl shadow-ochre/25 hover:bg-ochre-hover"
                    >
                      <span>{heroCta}</span>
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
                <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-semibold text-ink-muted">
                  {settings.autoDiscountPercent > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/75 px-3 py-1 backdrop-blur-sm">
                      <span className="h-1.5 w-1.5 rounded-full bg-ochre" />
                      {locale === "ar"
                        ? `خصم ${settings.autoDiscountPercent}% فوق ${formatMoney(settings.autoDiscountThreshold, locale)}`
                        : `${settings.autoDiscountPercent}% off over ${formatMoney(settings.autoDiscountThreshold, locale)}`}
                    </span>
                  )}
                  {freeShippingThresholdText && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/75 px-3 py-1 backdrop-blur-sm">
                      <span className="h-1.5 w-1.5 rounded-full bg-pine-bright" />
                      {locale === "ar"
                        ? `شحن مجاني من ${freeShippingThresholdText}`
                        : `Free shipping from ${freeShippingThresholdText}`}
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
                    {paymentPillText}
                  </span>
                </div>

                {/* Mobile Compact Live Category Shortcuts (replaces cartoon SVG with real shoppable navigation!) */}
                {categoryShortcuts.length > 0 && (
                  <div className="lg:hidden grid grid-cols-2 gap-2.5 pt-2">
                    {categoryShortcuts.map((item) => (
                      <Link
                        key={item.category}
                        href={item.href}
                        className="group flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface/85 backdrop-blur-md px-3.5 py-3 shadow-xs hover:border-pine/50 active:scale-[0.98] transition-all"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-ink truncate group-hover:text-pine-text">
                            {item.label}
                          </p>
                          <p className="text-[11px] font-semibold text-ink-muted">
                            {fmt(dict.hero.fromPrice, {
                              amount: formatMoney(item.minPrice, locale),
                            })}
                          </p>
                        </div>
                        <span
                          aria-hidden="true"
                          className="text-xs font-bold text-pine-text shrink-0"
                        >
                          {arrow}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Right (Desktop): High-Utility Live Relational Kit & Category Panel */}
              <div className="hidden lg:flex lg:col-span-5 flex-col gap-3.5">
                {flagshipBundle && (
                  <SpotlightCard
                    accent="amber"
                    className="rounded-3xl p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-ochre/15 border border-ochre/30 px-3 py-1 text-[11px] font-extrabold text-ochre-dark">
                        <span className="h-1.5 w-1.5 rounded-full bg-ochre" />
                        {dict.hero.featuredKit}
                      </span>
                      {flagshipSavings > 0 && (
                        <span className="rounded-full bg-ochre px-2.5 py-0.5 text-[11px] font-extrabold text-[#0b130f]">
                          {fmt(dict.common.save, {
                            amount: formatMoney(flagshipSavings, locale),
                          })}
                        </span>
                      )}
                    </div>

                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <h2 className="text-xl font-extrabold text-ink truncate">
                          <span dir="ltr">{flagshipBundle.name}</span>
                        </h2>
                        <p className="text-xs text-ink-muted line-clamp-2 leading-relaxed">
                          {locale === "ar" ? flagshipBundle.taglineAr : flagshipBundle.taglineEn}
                        </p>
                      </div>
                      <div className="text-end shrink-0">
                        <p className="text-xl font-extrabold text-ink">
                          {formatMoney(flagshipBundle.price, locale)}
                        </p>
                        {flagshipSeparate > flagshipBundle.price && (
                          <p className="text-xs text-ink-muted line-through">
                            {formatMoney(flagshipSeparate, locale)}
                          </p>
                        )}
                      </div>
                    </div>

                    {flagshipIncludes.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {flagshipIncludes.map((inc) => (
                          <span
                            key={inc.productId}
                            dir="ltr"
                            className="rounded-full border border-line bg-canvas px-2.5 py-1 text-[11px] font-bold text-ink"
                          >
                            {inc.count}× {inc.name}
                          </span>
                        ))}
                        {settings.freeGameEnabled && (
                          <span className="rounded-full border border-pine/25 bg-pine/10 px-2.5 py-1 text-[11px] font-bold text-pine-text">
                            + {dict.bundles.freeGame}
                          </span>
                        )}
                        {flagshipBundle.unlocksTrunkOrganizer && settings.trunkOrganizerEnabled && (
                          <span className="rounded-full border border-ochre/30 bg-ochre/15 px-2.5 py-1 text-[11px] font-bold text-ochre-dark">
                            +{" "}
                            {fmt(dict.bundles.freeOrganizer, {
                              organizer: catalogMeta.organizerProductName,
                            })}
                          </span>
                        )}
                      </div>
                    )}

                    <Link
                      href={`/${locale}/bundles/${flagshipBundle.slug}`}
                      className="glare-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-pine px-5 py-2.5 text-xs font-extrabold text-white shadow-md shadow-pine/20 hover:bg-pine-dark"
                    >
                      <span>{dict.hero.buildKit}</span>
                      <span aria-hidden="true">{arrow}</span>
                    </Link>
                  </SpotlightCard>
                )}

                {categoryShortcuts.length > 0 && (
                  <div className="grid grid-cols-2 gap-3">
                    {categoryShortcuts.map((item) => (
                      <Link
                        key={item.category}
                        href={item.href}
                        className="group surface-card rounded-2xl p-3.5 flex items-center justify-between gap-2 hover:border-pine/50"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-extrabold text-ink group-hover:text-pine-text transition-colors truncate">
                            {item.label}
                          </p>
                          <p className="text-[11px] font-semibold text-ink-muted">
                            {fmt(dict.hero.fromPrice, {
                              amount: formatMoney(item.minPrice, locale),
                            })}
                          </p>
                        </div>
                        <span
                          aria-hidden="true"
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-canvas text-xs font-bold text-pine-text group-hover:bg-pine group-hover:text-white group-hover:border-pine transition-colors"
                        >
                          {arrow}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Kinetic Infinite Marquee Strip */}
        {settings.showMarqueeTicker !== false && (
          <MarqueeTicker
            locale={locale}
            autoDiscountPercent={settings.autoDiscountPercent}
            autoDiscountThreshold={formatMoney(settings.autoDiscountThreshold, locale)}
            freeGameEnabled={settings.freeGameEnabled}
            trunkOrganizerEnabled={settings.trunkOrganizerEnabled}
            organizerBundleName={catalogMeta.organizerBundleName}
            organizerProductName={catalogMeta.organizerProductName}
            freeShippingThresholdText={freeShippingThresholdText}
            paymentText={paymentPillText}
            shippingCoverageText={shippingCopy.marqueeText}
          />
        )}
      </div>

      {/* Mobile Sticky Scroll-Spy Quick Section Jump Bar */}
      {mobileSectionAnchors.length >= 2 && (
        <HomeSectionNav
          sections={mobileSectionAnchors}
          ariaLabel={dict.nav.menu}
        />
      )}

      {/* How a spot happens — 4-step Bento Spotlight Grid */}
      {settings.showHowItWorks !== false && (
        <section id="how-it-works" className="scroll-mt-32 mx-auto max-w-6xl px-4 sm:px-6">
          <BlurReveal>
            <div className="flex items-end justify-between gap-4 mb-6 sm:mb-8">
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-pine-text">
                  {dict.home.howEyebrow}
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
                  <p className="mt-1 sm:mt-1.5 text-xs sm:text-sm text-ink-muted leading-relaxed">
                    {step.body}
                  </p>
                </SpotlightCard>
              </BlurReveal>
            ))}
          </div>
        </section>
      )}

      {/* Pick Your Chair — Relational Tier Comparison */}
      {chairs.length > 0 && (
        <section id="chairs" className="scroll-mt-32 mx-auto max-w-6xl px-4 sm:px-6">
          <BlurReveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
              <div className="space-y-1.5 max-w-xl">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-ochre-dark">
                  {dict.home.chairsEyebrow}
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                  {dict.home.chairsTitle}
                </h2>
                <p className="text-sm sm:text-base text-ink-muted">
                  {fmt(dict.home.chairsBody, {
                    everyday: catalogMeta.everydayChairShortName,
                    pro: catalogMeta.proChairShortName,
                  })}
                </p>
              </div>
              {settings.showChairComparison !== false && (
                <Magnetic strength={0.2}>
                  <Link
                    href={`/${locale}/compare`}
                    className="group inline-flex min-h-[44px] items-center justify-center gap-2 self-start sm:self-auto rounded-full border border-pine/40 bg-surface px-5 py-2.5 text-sm font-bold text-pine-text hover:bg-pine hover:text-white hover:border-pine transition-all duration-200 shadow-xs"
                  >
                    <span>
                      {fmt(dict.home.compareCta, {
                        everyday: catalogMeta.everydayChairShortName,
                        pro: catalogMeta.proChairShortName,
                      })}
                    </span>
                    <span
                      aria-hidden="true"
                      className="transition-transform duration-200 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
                    >
                      {arrow}
                    </span>
                  </Link>
                </Magnetic>
              )}
            </div>
          </BlurReveal>

          <div className="grid gap-5 sm:gap-6 md:grid-cols-2">
            {chairs.map((chair, idx) => (
              <BlurReveal key={chair.id} delay={idx * 90} className="h-full">
                <ProductCard
                  product={chair}
                  locale={locale}
                  showPlaceholderNote={showPlaceholderNote}
                  lowStockThreshold={lowStockThreshold}
                />
              </BlurReveal>
            ))}
          </div>
        </section>
      )}

      {/* Automatic >700 EGP 10% Discount Glue-Dots Banner */}
      {settings.showDiscountBanner !== false && settings.autoDiscountPercent > 0 && (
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

      {/* Bundles = Free Stuff (season-filtered & 100% relational!) */}
      {featuredBundles.length > 0 && (
        <section id="bundles" className="scroll-mt-32 mx-auto max-w-6xl px-4 sm:px-6">
          <BlurReveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
              <div className="space-y-1.5 max-w-xl">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-ochre-dark">
                  {settings.freeGameEnabled || settings.trunkOrganizerEnabled
                    ? dict.home.bundlesEyebrowGifts
                    : dict.home.bundlesEyebrowNoGifts}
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
              const separate = computeBundleSeparateTotal(bundle, allProductsWithGifts);
              const savings = Math.max(0, separate - bundle.price);
              const tagline = locale === "ar" ? bundle.taglineAr : bundle.taglineEn;
              const includes = summarizeBundleIncludedProducts(bundle, allProductsWithGifts);
              const visualHints = deriveBundleVisualHints(bundle, allProductsWithGifts);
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
                        bundleVisualKind={visualHints.visualKind}
                        bundleIsPro={visualHints.isPro}
                        bundleGameBoxName={visualHints.gameBoxName}
                        giftBadgeLabel={giftBadgeLabel}
                        placeholderLabel={showPlaceholderNote ? dict.common.placeholderNote : undefined}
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

                      {/* Live Relational Included Products Pills */}
                      {includes.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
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
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {settings.freeGameEnabled && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-pine/25 bg-pine/10 px-2.5 py-1 text-[11px] font-bold text-pine-text">
                              <span>+</span>
                              <span>{dict.bundles.freeGame}</span>
                            </span>
                          )}
                          {bundle.unlocksTrunkOrganizer && settings.trunkOrganizerEnabled && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-ochre/30 bg-ochre/15 px-2.5 py-1 text-[11px] font-bold text-ochre-dark">
                              <span>+</span>
                              <span>
                                {fmt(dict.bundles.freeOrganizer, {
                                  organizer: catalogMeta.organizerProductName,
                                })}
                              </span>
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
        <section id="picks" className="scroll-mt-32 mx-auto max-w-6xl px-4 sm:px-6">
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
                <ProductCard
                  product={product}
                  locale={locale}
                  showPlaceholderNote={showPlaceholderNote}
                  lowStockThreshold={lowStockThreshold}
                />
              </BlurReveal>
            ))}
          </div>
        </section>
      )}

      {/* Trust Strip — Dynamic Shipping Coverage & Live Payment Toggles */}
      {settings.showTrustStrip !== false && (() => {
        const trustItems = [
          ...(settings.codEnabled !== false
            ? [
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
              ]
            : []),
          ...(settings.instapayEnabled !== false
            ? [
                {
                  text: dict.home.trust.instapay,
                  icon: (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" />
                    </svg>
                  ),
                },
              ]
            : []),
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
        ];

        return (
          <section className="mx-auto max-w-6xl px-4 sm:px-6">
            <BlurReveal>
              <div
                className={`grid gap-3.5 sm:gap-4 grid-cols-2 ${
                  trustItems.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"
                }`}
              >
                {trustItems.map((item, idx) => (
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
        );
      })()}

      {/* Social Strip */}
      {settings.showSocialStrip !== false && (
        <section className="mx-auto max-w-6xl px-4 sm:px-6">
          <BlurReveal>
            <div className="relative overflow-hidden rounded-[2rem] border border-line bg-surface px-6 py-9 sm:px-12 sm:py-12 shadow-lg">
              <GlueDotsCanvas variant="subtle" />

              <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-ochre-dark" dir="ltr">
                    {settings.socialHandle || "@spotaya.eg"}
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
                  {settings.facebookUrl && (
                    <Magnetic strength={0.25}>
                      <a
                        href={settings.facebookUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="glare-btn inline-flex min-h-[46px] items-center gap-2 rounded-full border border-line-strong bg-canvas/80 backdrop-blur-md px-6 py-3 text-sm font-bold text-ink hover:border-pine hover:text-pine-text"
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.5-4 4.1v2.1H7.5v3h2.7V21h3.3Z" />
                        </svg>
                        <span>Facebook</span>
                      </a>
                    </Magnetic>
                  )}
                </div>
              </div>
            </div>
          </BlurReveal>
        </section>
      )}
    </div>
  );
}
