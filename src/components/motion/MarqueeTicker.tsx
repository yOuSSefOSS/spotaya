import type { Locale } from "@/i18n/config";

export type MarqueeDefaultsInput = {
  locale: Locale;
  autoDiscountPercent: number;
  autoDiscountThreshold: string;
  freeGameEnabled?: boolean;
  trunkOrganizerEnabled?: boolean;
  organizerBundleName?: string;
  organizerProductName?: string;
  freeShippingThresholdText?: string | null;
  paymentText?: string;
  shippingCoverageText?: string;
};

/** Builds the automatic moving-strip items derived from live pricing, gifts, payments & shipping settings. */
export function buildDefaultMarqueeItems({
  locale,
  autoDiscountPercent,
  autoDiscountThreshold,
  freeGameEnabled = true,
  trunkOrganizerEnabled = true,
  organizerBundleName = "Squad Trunk Kit",
  organizerProductName = "Trunk Organizer Box",
  freeShippingThresholdText,
  paymentText,
  shippingCoverageText,
}: MarqueeDefaultsInput): string[] {
  return locale === "ar"
    ? [
        "اركن · افتح الشنطة · افرد · عيش القعدة",
        ...(autoDiscountPercent > 0
          ? [`خصم ${autoDiscountPercent}% تلقائي على أي أوردر فوق ${autoDiscountThreshold}`]
          : []),
        ...(freeShippingThresholdText
          ? [`شحن مجاني للأوردرات من أول ${freeShippingThresholdText}`]
          : []),
        ...(freeGameEnabled ? ["أي باندل معاه لعبة كروت هدية"] : []),
        ...(trunkOrganizerEnabled
          ? [`${organizerBundleName} معاه ${organizerProductName} هدية`]
          : []),
        paymentText || "الدفع عند الاستلام أو InstaPay",
        shippingCoverageText || "توصيل لمحافظات شمال مصر",
      ]
    : [
        "PARK · POP THE TRUNK · UNFOLD · HANG OUT",
        ...(autoDiscountPercent > 0
          ? [`AUTO ${autoDiscountPercent}% OFF OVER ${autoDiscountThreshold}`]
          : []),
        ...(freeShippingThresholdText
          ? [`FREE SHIPPING FROM ${freeShippingThresholdText}`]
          : []),
        ...(freeGameEnabled ? ["EVERY BUNDLE UNLOCKS A FREE PARTY GAME"] : []),
        ...(trunkOrganizerEnabled
          ? [`${organizerBundleName.toUpperCase()} UNLOCKS FREE ${organizerProductName.toUpperCase()}`]
          : []),
        (paymentText || "CASH ON DELIVERY & INSTAPAY").toUpperCase(),
        shippingCoverageText || "DELIVERING ACROSS NORTH EGYPT",
      ];
}

export function MarqueeTicker({
  customItems,
  ...defaultsInput
}: MarqueeDefaultsInput & {
  /** Optional admin-customized strip phrases; when non-empty, replaces the auto-generated items. */
  customItems?: string[];
}) {
  const cleanedCustom = Array.isArray(customItems)
    ? customItems.map((s) => s.trim()).filter(Boolean)
    : [];
  const items =
    cleanedCustom.length > 0 ? cleanedCustom : buildDefaultMarqueeItems(defaultsInput);

  if (items.length === 0) return null;

  const renderSequence = (keyPrefix: string) =>
    items.map((text, idx) => (
      <span
        key={`${keyPrefix}-${idx}`}
        className="inline-flex items-center gap-4 px-5 text-xs font-bold tracking-wider text-ink-muted whitespace-nowrap"
      >
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-ochre shrink-0" />
        <span>{text}</span>
      </span>
    ));

  return (
    <div className="marquee-wrapper relative overflow-hidden border-y border-line bg-surface/75 backdrop-blur-md py-3 select-none">
      <div className="pointer-events-none absolute inset-y-0 start-0 z-10 w-12 sm:w-16 bg-gradient-to-r rtl:bg-gradient-to-l from-canvas to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 end-0 z-10 w-12 sm:w-16 bg-gradient-to-l rtl:bg-gradient-to-r from-canvas to-transparent" />

      <div className="marquee-track">
        <div className="flex items-center">{renderSequence("a")}</div>
        <div className="flex items-center" aria-hidden="true">
          {renderSequence("b")}
        </div>
      </div>
    </div>
  );
}
