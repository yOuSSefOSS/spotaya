import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Magnetic } from "@/components/motion/Magnetic";
import { BlurReveal } from "@/components/motion/ScrollReveal";
import { ProductCard } from "@/components/ProductCard";
import { isLocale, type Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { getAllProductsWithVariants, getStoreSettings } from "@/lib/catalog";
import { deriveShortChairName } from "@/lib/catalog-relations";
import { formatMoney } from "@/lib/format";

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const resolved: Locale = isLocale(locale) ? locale : "en";
  const dict = getDictionary(resolved);
  const allProducts = await getAllProductsWithVariants({ activeOnly: true, includeGiftOnly: false });
  const everyday = allProducts.find((p) => p.category === "chairs" && p.tier === "everyday");
  const pro = allProducts.find((p) => p.category === "chairs" && p.tier === "pro");
  const title = fmt(dict.compare.title, {
    everyday: deriveShortChairName(everyday?.name ?? "", "Everyday"),
    pro: deriveShortChairName(pro?.name ?? "", "Pro"),
  });
  return {
    title,
    description: dict.compare.subtitle,
    alternates: {
      canonical: `/${resolved}/compare`,
      languages: { en: "/en/compare", ar: "/ar/compare", "x-default": "/en/compare" },
    },
  };
}

export default async function ComparePage(props: PageProps<"/[locale]/compare">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();

  const dict = getDictionary(locale);
  const [allProducts, settings] = await Promise.all([
    getAllProductsWithVariants({ activeOnly: true, includeGiftOnly: false }),
    getStoreSettings(),
  ]);

  const activeChairs = allProducts.filter((p) => p.category === "chairs");
  const everyday = activeChairs.find((p) => p.tier === "everyday") ?? activeChairs[0];
  const pro =
    activeChairs.find((p) => p.tier === "pro") ??
    activeChairs.find((p) => p.id !== everyday?.id);

  const chairs = [everyday, pro].filter((c): c is NonNullable<typeof c> => Boolean(c));
  const everydayShort = deriveShortChairName(everyday?.name ?? "", "Everyday");
  const proShort = deriveShortChairName(pro?.name ?? "", "Pro");
  const showPlaceholderNote = settings.showPlaceholderPhotoNote !== false;
  const lowStockThreshold = settings.lowStockBadgeThreshold ?? 5;

  const specLabels: Array<{ key: string; labelEn: string; labelAr: string }> = [];
  const seen = new Set<string>();
  for (const chair of chairs) {
    for (const s of chair.specs) {
      if (!seen.has(s.labelEn)) {
        seen.add(s.labelEn);
        specLabels.push({ key: s.labelEn, labelEn: s.labelEn, labelAr: s.labelAr || s.labelEn });
      }
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 sm:py-14 space-y-10 sm:space-y-12">
      <div className="space-y-2 max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-ochre-dark">
          {dict.compare.eyebrow}
        </p>
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-ink">
          {fmt(dict.compare.title, { everyday: everydayShort, pro: proShort })}
        </h1>
        <p className="text-base text-ink-muted leading-relaxed">{dict.compare.subtitle}</p>
      </div>

      {/* Interactive Side-by-Side Chair Cards */}
      <div className="grid gap-5 sm:gap-6 md:grid-cols-2">
        {chairs.map((chair, idx) => (
          <BlurReveal key={chair.id} delay={idx * 90} className="h-full">
            <div className="flex flex-col h-full gap-3">
              <div className="flex-1">
                <ProductCard
                  product={chair}
                  locale={locale}
                  showPlaceholderNote={showPlaceholderNote}
                  lowStockThreshold={lowStockThreshold}
                />
              </div>
              <div className="rounded-2xl border border-line bg-surface/80 px-4 py-3 text-xs sm:text-sm text-ink-muted leading-relaxed">
                {chair.tier === "pro" ? dict.compare.proPitch : dict.compare.everydayPitch}
              </div>
            </div>
          </BlurReveal>
        ))}
      </div>

      {/* Spec Comparison Matrix */}
      {everyday && pro && (
        <BlurReveal>
          <div className="surface-card overflow-hidden rounded-3xl">
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-line bg-canvas-deep/60">
                    <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-start text-xs font-bold uppercase tracking-wider text-ink-muted">
                      {dict.compare.feature}
                    </th>
                    <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-start font-extrabold text-pine-text">
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-pine-bright" />
                        <span dir="ltr">{everyday.name}</span>
                      </span>
                    </th>
                    <th className="px-4 sm:px-6 py-3.5 sm:py-4 text-start font-extrabold text-ochre-dark">
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-ochre" />
                        <span dir="ltr">{pro.name}</span>
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  <tr className="hover:bg-canvas-deep/40 transition-colors">
                    <td className="px-4 sm:px-6 py-3.5 sm:py-4 font-semibold text-ink-muted">
                      {dict.compare.price}
                    </td>
                    <td className="px-4 sm:px-6 py-3.5 sm:py-4 font-extrabold text-ink text-sm sm:text-base">
                      {formatMoney(everyday.price, locale)}
                    </td>
                    <td className="px-4 sm:px-6 py-3.5 sm:py-4 font-extrabold text-ink text-sm sm:text-base">
                      {formatMoney(pro.price, locale)}
                    </td>
                  </tr>
                  <tr className="hover:bg-canvas-deep/40 transition-colors">
                    <td className="px-4 sm:px-6 py-3.5 sm:py-4 font-semibold text-ink-muted">
                      {dict.compare.colorways}
                    </td>
                    <td className="px-4 sm:px-6 py-3.5 sm:py-4 text-ink">
                      <span dir="ltr">
                        {everyday.variants
                          .filter((v) => v.active)
                          .map((v) => v.name)
                          .join(", ")}
                      </span>
                    </td>
                    <td className="px-4 sm:px-6 py-3.5 sm:py-4 text-ink">
                      <span dir="ltr">
                        {pro.variants
                          .filter((v) => v.active)
                          .map((v) => v.name)
                          .join(", ")}
                      </span>
                    </td>
                  </tr>
                  {specLabels.map((row) => {
                    const evSpec = everyday.specs.find((s) => s.labelEn === row.key);
                    const prSpec = pro.specs.find((s) => s.labelEn === row.key);
                    return (
                      <tr key={row.key} className="hover:bg-canvas-deep/40 transition-colors">
                        <td className="px-4 sm:px-6 py-3.5 sm:py-4 font-semibold text-ink-muted">
                          {locale === "ar" ? row.labelAr : row.labelEn}
                        </td>
                        <td className="px-4 sm:px-6 py-3.5 sm:py-4 text-ink">
                          {evSpec
                            ? locale === "ar" && evSpec.valueAr
                              ? evSpec.valueAr
                              : evSpec.valueEn
                            : "—"}
                        </td>
                        <td className="px-4 sm:px-6 py-3.5 sm:py-4 font-bold text-ink">
                          {prSpec
                            ? locale === "ar" && prSpec.valueAr
                              ? prSpec.valueAr
                              : prSpec.valueEn
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-canvas-deep/40 px-4 sm:px-6 py-4">
              <p className="text-xs text-ink-muted">{dict.compare.specsPending}</p>
              <div className="flex flex-wrap gap-2.5">
                <Magnetic strength={0.2}>
                  <Link
                    href={`/${locale}/products/${everyday.slug}`}
                    className="glare-btn inline-flex min-h-[44px] items-center rounded-full border border-pine/50 bg-surface px-5 py-2 text-xs font-bold text-pine-text hover:bg-pine hover:text-white"
                  >
                    {fmt(dict.compare.shop, { name: everyday.name })}
                  </Link>
                </Magnetic>
                <Magnetic strength={0.2}>
                  <Link
                    href={`/${locale}/products/${pro.slug}`}
                    className="glare-btn inline-flex min-h-[44px] items-center rounded-full bg-ochre px-5 py-2 text-xs font-extrabold text-[#0b130f] shadow-md shadow-ochre/20 hover:bg-ochre-hover"
                  >
                    {fmt(dict.compare.shop, { name: pro.name })}
                  </Link>
                </Magnetic>
              </div>
            </div>
          </div>
        </BlurReveal>
      )}
    </div>
  );
}
