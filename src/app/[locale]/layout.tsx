import "@fontsource-variable/outfit";
import "@fontsource-variable/readex-pro";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AnalyticsPixels } from "@/components/AnalyticsPixels";
import { CartDrawer, type CartUpsellProduct } from "@/components/CartDrawer";
import { CartProvider } from "@/components/CartProvider";
import { ClickSparkProvider } from "@/components/motion/ClickSparkProvider";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ThemeInitScript, ThemeProvider } from "@/components/ThemeProvider";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";
import { dirFor, isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { getAllProductsWithVariants, getStoreSettings } from "@/lib/catalog";
import { getSiteUrl } from "@/lib/site";
import "../globals.css";

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#070c09" },
    { media: "(prefers-color-scheme: light)", color: "#f6f6f1" },
  ],
};

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const resolved: Locale = isLocale(locale) ? locale : "en";
  const dict = getDictionary(resolved);
  const siteUrl = getSiteUrl();

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: dict.meta.title,
      template: "%s | spotaya",
    },
    description: dict.meta.description,
    alternates: {
      canonical: `/${resolved}`,
      languages: {
        en: "/en",
        ar: "/ar",
        "x-default": "/en",
      },
    },
    openGraph: {
      type: "website",
      siteName: "spotaya",
      title: dict.meta.title,
      description: dict.meta.description,
      locale: resolved === "ar" ? "ar_EG" : "en_US",
      url: `/${resolved}`,
    },
    twitter: {
      card: "summary_large_image",
      title: dict.meta.title,
      description: dict.meta.description,
    },
  };
}

export default async function LocaleLayout(props: LayoutProps<"/[locale]">) {
  const { locale } = await props.params;
  if (!isLocale(locale)) {
    notFound();
  }

  const [settings, activeProducts, reqHeaders] = await Promise.all([
    getStoreSettings(),
    getAllProductsWithVariants({ activeOnly: true, includeGiftOnly: false }),
    headers(),
  ]);

  const nonce = reqHeaders.get("x-nonce") ?? undefined;
  const dir = dirFor(locale);

  // Lightweight in-stock add-on catalog for 1-tap CartDrawer upsells
  const upsellProducts: CartUpsellProduct[] = activeProducts
    .map((p) => {
      const v = p.variants.find((x) => x.active && x.stock > 0);
      if (!v) return null;
      return {
        productId: p.id,
        variantId: v.id,
        slug: p.slug,
        name: p.name,
        category: p.category,
        tier: p.tier,
        gameType: p.gameType,
        price: p.price,
        variantName: v.name,
        colorHex: v.colorHex,
        accentHex: v.accentHex,
        pattern: v.pattern,
        imageUrl: v.imageUrl ?? p.imageUrl ?? null,
      };
    })
    .filter((x): x is CartUpsellProduct => x !== null)
    .sort((a, b) => a.price - b.price);

  return (
    <html lang={locale} dir={dir} suppressHydrationWarning>
      <head>
        <ThemeInitScript nonce={nonce} />
      </head>
      <body className="min-h-screen flex flex-col bg-canvas text-ink selection:bg-ochre/30 selection:text-ink">
        <ThemeProvider>
          <ClickSparkProvider>
            <CartProvider>
              <SiteHeader locale={locale} settings={settings} />
              <main className="flex-1">{props.children}</main>
              <SiteFooter locale={locale} settings={settings} />
              <CartDrawer locale={locale} settings={settings} upsellProducts={upsellProducts} />
              <WhatsAppFloat locale={locale} whatsappNumber={settings.whatsappNumber} />
              <AnalyticsPixels
                metaPixelId={settings.metaPixelId}
                tiktokPixelId={settings.tiktokPixelId}
                gaMeasurementId={settings.gaMeasurementId}
                nonce={nonce}
              />
            </CartProvider>
          </ClickSparkProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
