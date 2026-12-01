import "@fontsource-variable/outfit";
import "@fontsource-variable/readex-pro";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CartDrawer } from "@/components/CartDrawer";
import { CartProvider } from "@/components/CartProvider";
import { ClickSparkProvider } from "@/components/motion/ClickSparkProvider";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ThemeInitScript, ThemeProvider } from "@/components/ThemeProvider";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";
import { dirFor, isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { getStoreSettings } from "@/lib/catalog";
import "../globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const resolved: Locale = isLocale(locale) ? locale : "en";
  const dict = getDictionary(resolved);
  return {
    title: dict.meta.title,
    description: dict.meta.description,
  };
}

export default async function LocaleLayout(props: LayoutProps<"/[locale]">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) {
    notFound();
  }

  const settings = await getStoreSettings();
  const dir = dirFor(locale);

  return (
    <html lang={locale} dir={dir} suppressHydrationWarning>
      <head>
        <ThemeInitScript />
      </head>
      <body className="min-h-screen flex flex-col bg-canvas text-ink selection:bg-ochre/30 selection:text-ink">
        <ThemeProvider>
          <ClickSparkProvider>
            <CartProvider>
              <SiteHeader locale={locale} settings={settings} />
              <main className="flex-1">{props.children}</main>
              <SiteFooter locale={locale} settings={settings} />
              <CartDrawer locale={locale} settings={settings} />
              <WhatsAppFloat locale={locale} whatsappNumber={settings.whatsappNumber} />
            </CartProvider>
          </ClickSparkProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
