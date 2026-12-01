import { ImageResponse } from "next/og";
import {
  getAllProductsWithVariants,
  getBundleBySlug,
  getStoreSettings,
} from "@/lib/catalog";
import { resolveOrganizerProduct } from "@/lib/catalog-relations";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function BundleOgImage(props: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { slug } = await props.params;
  const [bundle, products, settings] = await Promise.all([
    getBundleBySlug(slug, { activeOnly: true }),
    getAllProductsWithVariants({ activeOnly: true, includeGiftOnly: true }),
    getStoreSettings(),
  ]);

  const storeName = settings.storeName || "spotaya";
  const organizer = resolveOrganizerProduct(products, settings);
  const title = bundle?.name ?? `${storeName} Squad Bundle`;
  const priceText = bundle ? `EGP ${bundle.price.toLocaleString("en-US")}` : "";
  const tagline = bundle?.taglineEn ?? "Mix your colorways and unlock free gifts.";

  const perks: string[] = [];
  if (settings.freeGameEnabled) perks.push("Free Party Game");
  if (bundle?.unlocksTrunkOrganizer && settings.trunkOrganizerEnabled) {
    perks.push(`Free ${organizer?.name ?? "Trunk Organizer"}`);
  }
  const perksLabel = perks.length > 0 ? `+ ${perks.join(" + ")}` : "Squad Value Bundle";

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
          background: "linear-gradient(135deg, #061810 0%, #0d3221 55%, #231a08 100%)",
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
            SQUAD BUNDLE
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <span style={{ fontSize: "68px", fontWeight: 800, lineHeight: 1.08, color: "#ffffff" }}>
            {title}
          </span>
          <span style={{ fontSize: "28px", color: "#d1dfd7", maxWidth: "900px" }}>{tagline}</span>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          {priceText && (
            <span style={{ fontSize: "48px", fontWeight: 800, color: "#fcac09" }}>{priceText}</span>
          )}
          <span style={{ fontSize: "22px", color: "#34d399", fontWeight: 700 }}>{perksLabel}</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
