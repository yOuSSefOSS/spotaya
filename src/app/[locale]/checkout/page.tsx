import { notFound } from "next/navigation";
import { CheckoutClient } from "@/components/CheckoutClient";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { getGovernorates, getStoreSettings } from "@/lib/catalog";

export default async function CheckoutPage(props: PageProps<"/[locale]/checkout">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();

  const dict = getDictionary(locale);
  const [governorates, settings] = await Promise.all([
    getGovernorates({ activeOnly: true }),
    getStoreSettings(),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-14 space-y-8">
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
