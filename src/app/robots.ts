import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/admin/",
          "/api/",
          "/en/checkout",
          "/ar/checkout",
          "/en/orders/",
          "/ar/orders/",
          "/en/track",
          "/ar/track",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
