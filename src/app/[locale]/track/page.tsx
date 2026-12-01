import { notFound } from "next/navigation";
import { TrackOrderClient } from "@/components/TrackOrderClient";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n";

export default async function TrackPage(props: PageProps<"/[locale]/track">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();

  const dict = getDictionary(locale);

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-12 sm:py-16 space-y-8">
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
