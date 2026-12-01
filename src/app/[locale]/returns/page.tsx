import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Magnetic } from "@/components/motion/Magnetic";
import { isLocale, type Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { getStoreSettings } from "@/lib/catalog";
import { whatsappLink } from "@/lib/format";
import { renderWhatsAppTemplate } from "@/lib/whatsapp-templates";

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const resolved: Locale = isLocale(locale) ? locale : "en";
  const dict = getDictionary(resolved);
  return {
    title: dict.returns.title,
    description: dict.returns.intro,
    alternates: {
      canonical: `/${resolved}/returns`,
      languages: { en: "/en/returns", ar: "/ar/returns", "x-default": "/en/returns" },
    },
  };
}

export default async function ReturnsPage(props: PageProps<"/[locale]/returns">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();

  const dict = getDictionary(locale);
  const settings = await getStoreSettings();
  const returnTemplate =
    (locale === "ar" ? settings.whatsappReturnAr : settings.whatsappReturnEn)?.trim() ||
    dict.returns.whatsappMessage;
  const returnMsg = renderWhatsAppTemplate(returnTemplate, {
    store_name: settings.storeName || "spotaya",
  });
  const workingHours =
    (locale === "ar" ? settings.workingHoursAr : settings.workingHoursEn)?.trim() || "";

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 sm:py-16 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-pine-text">
          {dict.returns.eyebrow}
        </p>
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-ink">
          {dict.returns.title}
        </h1>
        <p className="text-base text-ink-muted leading-relaxed">{dict.returns.intro}</p>
      </div>

      <div className="surface-card rounded-3xl p-5 sm:p-8 space-y-6">
        <ul className="space-y-3.5 sm:space-y-4">
          {dict.returns.points.map((point, i) => (
            <li
              key={i}
              className="flex items-start gap-3.5 sm:gap-4 rounded-2xl border border-line/70 bg-canvas/60 p-4 text-sm sm:text-base text-ink leading-relaxed hover:border-pine/40 transition-colors"
            >
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pine/15 text-xs font-extrabold text-pine-text">
                0{i + 1}
              </span>
              <span>{fmt(point, { days: settings.returnWindowDays })}</span>
            </li>
          ))}
        </ul>

        <div className="pt-4 border-t border-line flex flex-wrap items-center justify-between gap-4">
          <Magnetic strength={0.2}>
            <a
              href={whatsappLink(settings.whatsappNumber, returnMsg)}
              target="_blank"
              rel="noreferrer"
              className="glare-btn inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-pine px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-pine/25 hover:bg-pine-dark"
            >
              <span>{dict.returns.cta}</span>
              <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span>
            </a>
          </Magnetic>
          {workingHours && (
            <span className="text-xs font-semibold text-ink-muted">{workingHours}</span>
          )}
        </div>
      </div>
    </div>
  );
}
