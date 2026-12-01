import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckoutClient } from "@/components/CheckoutClient";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { getGovernorates, getStoreSettings } from "@/lib/catalog";

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const resolved: Locale = isLocale(locale) ? locale : "en";
  const dict = getDictionary(resolved);
  return {
    title: dict.checkout.title,
    robots: { index: false, follow: false },
  };
}

export default async function CheckoutPage(props: PageProps<"/[locale]/checkout">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();

  const dict = getDictionary(locale);
  const [governorates, settings] = await Promise.all([
    getGovernorates({ activeOnly: true }),
    getStoreSettings(),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-14 space-y-6 sm:space-y-8">
      <div className="space-y-1.5">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-pine-text">
          {locale === "ar" ? "خطوة واحدة" : "FAST CHECKOUT"}
        </p>
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-ink">
          {dict.checkout.title}
        </h1>
      </div>
      <CheckoutClient locale={locale} governorates={governorates} settings={settings} />
    </div>
  );
}
