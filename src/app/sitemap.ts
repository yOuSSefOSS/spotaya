import type { MetadataRoute } from "next";
import { getAllProductsWithVariants, getBundles } from "@/lib/catalog";
import { getSiteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const [products, bundles] = await Promise.all([
    getAllProductsWithVariants({ activeOnly: true, includeGiftOnly: false }),
    getBundles({ activeOnly: true }),
  ]);

  const staticPaths = ["", "/shop", "/bundles", "/compare", "/returns"];
  const entries: MetadataRoute.Sitemap = [];

  for (const p of staticPaths) {
    for (const locale of ["en", "ar"] as const) {
      entries.push({
        url: `${siteUrl}/${locale}${p}`,
        lastModified: new Date(),
        changeFrequency: p === "" || p === "/shop" ? "daily" : "weekly",
        priority: p === "" ? 1 : p === "/shop" || p === "/bundles" ? 0.9 : 0.7,
        alternates: {
          languages: {
            en: `${siteUrl}/en${p}`,
            ar: `${siteUrl}/ar${p}`,
          },
        },
      });
    }
  }

  for (const prod of products) {
    for (const locale of ["en", "ar"] as const) {
      entries.push({
        url: `${siteUrl}/${locale}/products/${prod.slug}`,
        lastModified: prod.updatedAt,
        changeFrequency: "weekly",
        priority: 0.85,
        alternates: {
          languages: {
            en: `${siteUrl}/en/products/${prod.slug}`,
            ar: `${siteUrl}/ar/products/${prod.slug}`,
          },
        },
      });
    }
  }

  for (const b of bundles) {
    for (const locale of ["en", "ar"] as const) {
      entries.push({
        url: `${siteUrl}/${locale}/bundles/${b.slug}`,
        lastModified: b.createdAt,
        changeFrequency: "weekly",
        priority: 0.85,
        alternates: {
          languages: {
            en: `${siteUrl}/en/bundles/${b.slug}`,
            ar: `${siteUrl}/ar/bundles/${b.slug}`,
          },
        },
      });
    }
  }

  return entries;
}
