import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TrackOrderClient } from "@/components/TrackOrderClient";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const resolved: Locale = isLocale(locale) ? locale : "en";
  const dict = getDictionary(resolved);
  return {
    title: dict.track.title,
    description: dict.track.subtitle,
    robots: { index: false, follow: false },
  };
}

export default async function TrackPage(props: PageProps<"/[locale]/track">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();

  const dict = getDictionary(locale);

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10 sm:py-16 space-y-7 sm:space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-pine-text">
          {locale === "ar" ? "حالة الأوردر" : "ORDER LOOKUP"}
        </p>
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-ink">
          {dict.track.title}
        </h1>
        <p className="text-base text-ink-muted leading-relaxed">{dict.track.subtitle}</p>
      </div>

      <TrackOrderClient locale={locale} />
    </div>
  );
}
