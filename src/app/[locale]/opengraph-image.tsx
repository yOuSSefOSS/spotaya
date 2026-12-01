import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "spotaya — park, pop the trunk, hang out";

export default async function OgImage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  const isAr = locale === "ar";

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
          background: "linear-gradient(135deg, #061810 0%, #0b2c1c 55%, #07100c 100%)",
          color: "#f3f7f4",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "18px",
              height: "18px",
              borderRadius: "999px",
              background: "#fcac09",
            }}
          />
          <span style={{ fontSize: "34px", fontWeight: 800, letterSpacing: "-0.02em", color: "#ffffff" }}>
            spotaya
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "920px" }}>
          <span
            style={{
              fontSize: "22px",
              fontWeight: 700,
              color: "#34d399",
              textTransform: "uppercase",
              letterSpacing: "0.14em",
            }}
          >
            {isAr ? "TRUNK-TO-SPOT · EGYPT" : "TRUNK-TO-SPOT HANGOUT GEAR"}
          </span>
          <span style={{ fontSize: "68px", fontWeight: 800, lineHeight: 1.06, color: "#ffffff" }}>
            Park. Pop the trunk. Unfold. Hang out.
          </span>
          <span style={{ fontSize: "28px", color: "#b6c7be" }}>
            Foldable trunk chairs, tables, hoodie blankets & party games across Egypt.
          </span>
        </div>

        <div style={{ display: "flex", gap: "18px" }}>
          {["Cash on Delivery", "InstaPay", "10% Off > EGP 700", "Bundle Free Gifts"].map((pill) => (
            <div
              key={pill}
              style={{
                display: "flex",
                padding: "12px 24px",
                borderRadius: "999px",
                background: "rgba(255,255,255,0.08)",
                border: "1px solid rgba(252,172,9,0.45)",
                color: "#fcd34d",
                fontSize: "20px",
                fontWeight: 700,
              }}
            >
              {pill}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
