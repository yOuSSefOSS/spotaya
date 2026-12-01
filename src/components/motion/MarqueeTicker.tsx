import type { Locale } from "@/i18n/config";

export function MarqueeTicker({
  locale,
  autoDiscountPercent,
  autoDiscountThreshold,
}: {
  locale: Locale;
  autoDiscountPercent: number;
  autoDiscountThreshold: string;
}) {
  const items =
    locale === "ar"
      ? [
          "اركن · افتح الشنطة · افرد · اقعد",
          `خصم ${autoDiscountPercent}% تلقائي فوق ${autoDiscountThreshold}`,
          "كل باندل معاه لعبة جماعية هدية",
          "باندل Squad Trunk Kit معاه منظم شنطة هدية",
          "الدفع عند الاستلام أو InstaPay",
          "توصيل لمحافظات شمال مصر",
        ]
      : [
          "PARK · POP THE TRUNK · UNFOLD · HANG OUT",
          `AUTO ${autoDiscountPercent}% OFF OVER ${autoDiscountThreshold}`,
          "EVERY BUNDLE UNLOCKS A FREE PARTY GAME",
          "SQUAD TRUNK KIT UNLOCKS FREE TRUNK ORGANIZER",
          "CASH ON DELIVERY & INSTAPAY",
          "DELIVERING ACROSS NORTH EGYPT",
        ];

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
    <div className="marquee-wrapper relative overflow-hidden border-y border-line bg-surface/75 backdrop-blur-md py-3.5 select-none">
      {/* Edge fades */}
      <div className="pointer-events-none absolute inset-y-0 start-0 z-10 w-16 bg-gradient-to-r rtl:bg-gradient-to-l from-canvas to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 end-0 z-10 w-16 bg-gradient-to-l rtl:bg-gradient-to-r from-canvas to-transparent" />

      <div className="marquee-track">
        <div className="flex items-center">{renderSequence("a")}</div>
        <div className="flex items-center" aria-hidden="true">
          {renderSequence("b")}
        </div>
      </div>
    </div>
  );
}
