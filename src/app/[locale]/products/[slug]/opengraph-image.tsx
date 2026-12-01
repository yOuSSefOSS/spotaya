import { ImageResponse } from "next/og";
import { getProductBySlug, getStoreSettings } from "@/lib/catalog";
import { deriveShortChairName } from "@/lib/catalog-relations";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function ProductOgImage(props: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { slug } = await props.params;
  const [product, settings] = await Promise.all([
    getProductBySlug(slug, { activeOnly: true }),
    getStoreSettings(),
  ]);

  const storeName = settings.storeName || "spotaya";
  const title = product?.name ?? `${storeName} Gear`;
  const priceText = product ? `EGP ${product.price.toLocaleString("en-US")}` : "";
  const tagline = product?.taglineEn ?? "Park, pop the trunk, unfold, hang out.";
  const badge = product?.tier
    ? deriveShortChairName(product.name, product.tier).toUpperCase()
    : (product?.category?.toUpperCase() ?? storeName.toUpperCase());
  const paymentFooter = [
    ...(settings.codEnabled !== false ? ["Cash on Delivery"] : []),
    ...(settings.instapayEnabled !== false ? ["InstaPay"] : []),
    "Egypt",
  ].join(" · ");

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          background: "linear-gradient(135deg, #070e0a 0%, #0d2b1d 60%, #101b29 100%)",
          color: "#f3f7f4",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div style={{ width: "16px", height: "16px", borderRadius: "999px", background: "#fcac09" }} />
            <span style={{ fontSize: "30px", fontWeight: 800 }}>{storeName}</span>
          </div>
          <div
            style={{
              display: "flex",
              padding: "10px 22px",
              borderRadius: "999px",
              background: "#fcac09",
              color: "#0b130f",
              fontSize: "20px",
              fontWeight: 800,
            }}
          >
            {badge}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <span style={{ fontSize: "70px", fontWeight: 800, lineHeight: 1.08, color: "#ffffff" }}>
            {title}
          </span>
          <span style={{ fontSize: "28px", color: "#b6c7be", maxWidth: "900px" }}>{tagline}</span>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          {priceText && (
            <span style={{ fontSize: "48px", fontWeight: 800, color: "#fcac09" }}>{priceText}</span>
          )}
          <span style={{ fontSize: "22px", color: "#34d399", fontWeight: 700 }}>
            {paymentFooter}
          </span>
        </div>
      </div>
    ),
    { ...size },
  );
}
