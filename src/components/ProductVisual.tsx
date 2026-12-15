"use client";

import { useId } from "react";
import type { Category, ChairTier, GameType, Pattern } from "@/db/schema";
import { getUploadThumbUrl } from "@/lib/format";

export type BundleSlotColorPreview = {
  colorHex: string;
  accentHex?: string | null;
  pattern: Pattern;
};

type ProductVisualProps = {
  slug: string;
  name: string;
  category?: Category;
  tier?: ChairTier | null;
  gameType?: GameType | null;
  colorHex?: string;
  accentHex?: string | null;
  pattern?: Pattern;
  imageUrl?: string | null;
  placeholderLabel?: string;
  isBundle?: boolean;
  unlocksTrunkOrganizer?: boolean;
  /** Localized gift badge text inside bundle illustration (omit or pass null to hide). */
  giftBadgeLabel?: string | null;
  /** Optional live colorway selections from BundleBuilderClient to render dynamically. */
  bundleSlotColors?: BundleSlotColorPreview[];
  /** Relational visual kind derived from actual bundle slot products. */
  bundleVisualKind?: "chairs_table" | "cozy_kit";
  /** Relational chair tier flag derived from actual bundle slot products. */
  bundleIsPro?: boolean;
  /** Optional live game box name inside cozy bundles so artwork updates when product is renamed. */
  bundleGameBoxName?: string;
  compact?: boolean;
  className?: string;
};

/** Splits a live product name into 1–2 concise uppercase SVG lines so card/box art never drops words or overflows. */
export function formatSvgLabelLines(name: string, maxCharsPerLine = 12): string[] {
  const words = name.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["SPOTAYA"];

  const hardCap = maxCharsPerLine + 2;
  const lines: string[] = [];
  let current = "";

  for (const rawWord of words) {
    const w = rawWord.length > hardCap ? `${rawWord.slice(0, hardCap - 1)}…` : rawWord;
    if (!current) {
      current = w;
      continue;
    }

    const candidate = `${current} ${w}`;
    if (lines.length === 0) {
      if (candidate.length <= maxCharsPerLine) {
        current = candidate;
      } else {
        lines.push(current);
        current = w;
      }
    } else {
      if (candidate.length <= hardCap) {
        current = candidate;
      } else {
        const remaining = hardCap - current.length;
        if (remaining >= 4) {
          current = `${current} ${rawWord.slice(0, remaining - 2)}…`;
        } else if (!current.endsWith("…")) {
          current = `${current.slice(0, hardCap - 1)}…`;
        }
        break;
      }
    }
  }

  if (current && lines.length < 2) {
    lines.push(current.length > hardCap ? `${current.slice(0, hardCap - 1)}…` : current);
  }
  return lines.slice(0, 2);
}

/**
 * Renders the client's real photo when `imageUrl` is provided,
 * otherwise renders Modern Street-Spot vector product artwork on a dual-theme
 * studio pedestal stage tinted dynamically to the selected colorway(s) and live product name.
 */
export function ProductVisual({
  slug,
  name,
  category,
  tier,
  gameType,
  colorHex = "#D9C8A9",
  accentHex = null,
  pattern = "solid",
  imageUrl,
  placeholderLabel,
  isBundle = false,
  unlocksTrunkOrganizer = false,
  giftBadgeLabel,
  bundleSlotColors,
  bundleVisualKind,
  bundleIsPro,
  bundleGameBoxName,
  compact = false,
  className = "",
}: ProductVisualProps) {
  const uid = useId().replace(/:/g, "");
  const leafPatternId = `leaf-${uid}`;

  if (imageUrl) {
    const thumbUrl = getUploadThumbUrl(imageUrl);
    return (
      <div className={`relative overflow-hidden studio-stage ${className}`}>
        {/* Dynamic admin-uploaded (/api/uploads/*), Supabase Storage, or official studio product photos */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={compact && thumbUrl ? thumbUrl : imageUrl}
          srcSet={thumbUrl ? `${thumbUrl} 480w, ${imageUrl} 1400w` : undefined}
          sizes={compact ? "96px" : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"}
          alt={name}
          className={`h-full w-full object-cover ${
            compact
              ? ""
              : "transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
          }`}
          loading="lazy"
          decoding="async"
        />
      </div>
    );
  }

  const fillRef = pattern === "leaf" ? `url(#${leafPatternId})` : colorHex;
  const isPro = bundleIsPro ?? (tier === "pro" || slug.includes("pro"));
  const isCozyBundle = bundleVisualKind ? bundleVisualKind === "cozy_kit" : slug.includes("winter");

  const slotFill = (index: number, fallback: string) => {
    const slot = bundleSlotColors?.[index];
    if (!slot) return fallback;
    if (slot.pattern === "leaf") return `url(#${leafPatternId})`;
    return slot.colorHex || fallback;
  };

  const resolvedGiftBadge =
    giftBadgeLabel !== undefined ? giftBadgeLabel : unlocksTrunkOrganizer ? "+2 GIFTS" : null;

  return (
    <div
      className={`relative overflow-hidden studio-stage flex items-center justify-center select-none ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-30 dark:opacity-25"
        style={{
          backgroundImage: "radial-gradient(currentColor 0.85px, transparent 0.85px)",
          backgroundSize: "18px 18px",
        }}
      />

      <svg
        viewBox="0 0 320 260"
        className="relative z-10 h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.045] group-hover:-translate-y-1"
        role="img"
        aria-label={name}
      >
        <defs>
          <pattern id={leafPatternId} width="44" height="44" patternUnits="userSpaceOnUse">
            <rect width="44" height="44" fill={colorHex || "#E6DCC4"} />
            <path d="M6 26 C8 14, 20 10, 26 16 C22 26, 14 29, 6 26 Z" fill={accentHex || "#2F5A3B"} />
            <path d="M22 38 C24 26, 36 22, 42 28 C38 38, 30 41, 22 38 Z" fill="#E59819" opacity="0.92" />
            <path d="M24 12 C28 3, 38 2, 42 9 C36 16, 28 16, 24 12 Z" fill="#0B5D32" />
            <path d="M0 10 C4 2, 13 2, 16 8 C11 14, 4 14, 0 10 Z" fill="#9E4B32" opacity="0.85" />
            <path d="M2 42 C6 34, 14 33, 18 39 C13 44, 6 44, 2 42 Z" fill="#467252" />
            <path d="M12 22 L21 17 M28 34 L37 29" stroke="#F4F4F1" strokeWidth="0.9" opacity="0.55" />
          </pattern>
        </defs>

        <ellipse cx="160" cy="224" rx="96" ry="13" fill="#000000" opacity="0.18" />

        {isBundle ? (
          isCozyBundle ? (
            <g>
              <g transform="translate(26, 34) scale(0.66)">
                <HoodieBlanketArtwork fill={slotFill(0, "#22304A")} />
              </g>
              <g transform="translate(114, 34) scale(0.66)">
                <HoodieBlanketArtwork fill={slotFill(1, "#2E4B36")} />
              </g>
              <g transform="translate(106, 134) scale(0.42)">
                <GameBoxArtwork primary="#233044" accent="#FCAC09" title={bundleGameBoxName || name} />
              </g>
            </g>
          ) : (
            <g>
              <g transform="translate(2, 46) scale(0.5)">
                <ChairArtwork fill={slotFill(0, "#D9C8A9")} isPro={isPro} />
              </g>
              <g transform="translate(60, 42) scale(0.5)">
                <ChairArtwork fill={slotFill(1, "#22304A")} isPro={isPro} />
              </g>
              <g transform="translate(122, 42) scale(0.5)">
                <ChairArtwork fill={slotFill(2, "#2E4B36")} isPro={isPro} />
              </g>
              <g transform="translate(182, 46) scale(0.5)">
                <ChairArtwork
                  fill={slotFill(3, isPro ? `url(#${leafPatternId})` : "#D9C8A9")}
                  isPro={isPro}
                />
              </g>
              <g transform="translate(76, 118) scale(0.54)">
                <TableArtwork />
              </g>
              {resolvedGiftBadge && (
                <g transform="translate(216, 160)">
                  <rect x="0" y="0" width="88" height="25" rx="12.5" fill="#02421F" stroke="#FCAC09" strokeWidth="1.2" />
                  <circle cx="14" cy="12.5" r="5" fill="#FCAC09" />
                  <text
                    x="53"
                    y="16"
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="700"
                    fill="#FFFFFF"
                    fontFamily="sans-serif"
                  >
                    {resolvedGiftBadge}
                  </text>
                </g>
              )}
            </g>
          )
        ) : category === "chairs" || slug.includes("chair") ? (
          <ChairArtwork fill={fillRef} isPro={isPro} />
        ) : category === "tables" || slug.includes("table") ? (
          <TableArtwork />
        ) : category === "blankets" || slug.includes("blanket") ? (
          <HoodieBlanketArtwork fill={fillRef} />
        ) : category === "accessories" || slug.includes("organizer") ? (
          <OrganizerArtwork />
        ) : gameType === "box" || slug.includes("box") ? (
          <GameBoxArtwork primary={colorHex} accent={accentHex || "#FCAC09"} title={name} />
        ) : (
          <SingleGameArtwork color={colorHex} title={name} />
        )}
      </svg>

      {!compact && placeholderLabel && (
        <span className="pointer-events-none absolute bottom-2.5 start-2.5 z-20 rounded-full glass-panel px-2.5 py-0.5 text-[10px] font-semibold text-ink-muted border border-line/80">
          {placeholderLabel}
        </span>
      )}
    </div>
  );
}

function ChairArtwork({ fill, isPro }: { fill: string; isPro: boolean }) {
  return (
    <g>
      <path
        d="M95 148 L112 216 M225 148 L208 216 M106 146 L214 214 M214 146 L106 214"
        stroke="#273038"
        strokeWidth={isPro ? 6.5 : 5}
        strokeLinecap="round"
      />
      <circle cx="106" cy="215" r="4.5" fill="#111315" />
      <circle cx="214" cy="215" r="4.5" fill="#111315" />
      <circle cx="112" cy="216" r="4" fill="#111315" />
      <circle cx="208" cy="216" r="4" fill="#111315" />

      <path
        d="M94 62 L94 150 M226 62 L226 150"
        stroke="#1C242B"
        strokeWidth={isPro ? 6.5 : 5}
        strokeLinecap="round"
      />

      <rect
        x="96"
        y={isPro ? 44 : 56}
        width="128"
        height={isPro ? 96 : 82}
        rx={isPro ? 16 : 11}
        fill={fill}
        stroke="#0B130F"
        strokeOpacity="0.22"
        strokeWidth="2"
      />

      {isPro ? (
        <g>
          <rect
            x="110"
            y="50"
            width="100"
            height="20"
            rx="9"
            fill="#FFFFFF"
            fillOpacity="0.2"
            stroke="#111315"
            strokeOpacity="0.16"
            strokeWidth="1.5"
          />
          <line x1="104" y1="86" x2="216" y2="86" stroke="#111315" strokeOpacity="0.16" strokeWidth="1.5" />
          <line x1="104" y1="108" x2="216" y2="108" stroke="#111315" strokeOpacity="0.16" strokeWidth="1.5" />
          <rect x="143" y="57" width="34" height="6" rx="3" fill="#FCAC09" />
        </g>
      ) : (
        <rect x="146" y="68" width="28" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.45" />
      )}

      <path
        d="M84 138 L236 138 L224 164 C222 169 216 172 210 172 L110 172 C104 172 98 169 96 164 Z"
        fill={fill}
        stroke="#0B130F"
        strokeOpacity="0.24"
        strokeWidth="2"
      />
      <path d="M96 142 L224 142" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="2.5" />

      <path
        d="M78 122 L104 122 M216 122 L242 122"
        stroke="#273038"
        strokeWidth={isPro ? 9 : 7}
        strokeLinecap="round"
      />
      <rect x="74" y="117" width="32" height="10" rx="5" fill={fill} stroke="#111315" strokeOpacity="0.2" strokeWidth="1.5" />
      <rect x="214" y="117" width="32" height="10" rx="5" fill={fill} stroke="#111315" strokeOpacity="0.2" strokeWidth="1.5" />

      <path
        d="M235 127 L251 127 L248 148 C247 151 239 151 238 148 Z"
        fill="#1E2429"
        opacity="0.9"
      />
      <line x1="239" y1="133" x2="247" y2="133" stroke="#FFFFFF" strokeOpacity="0.25" strokeWidth="1" />
      <line x1="239" y1="140" x2="247" y2="140" stroke="#FFFFFF" strokeOpacity="0.25" strokeWidth="1" />
    </g>
  );
}

function TableArtwork() {
  return (
    <g>
      <path
        d="M84 126 L108 214 M236 126 L212 214 M94 126 L220 210 M226 126 L100 210"
        stroke="#6B7280"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <circle cx="108" cy="214" r="4.5" fill="#111315" />
      <circle cx="212" cy="214" r="4.5" fill="#111315" />
      <polygon
        points="54,104 266,104 248,132 72,132"
        fill="#D2BA94"
        stroke="#6B5A42"
        strokeWidth="2"
      />
      <line x1="78" y1="104" x2="92" y2="132" stroke="#6B5A42" strokeOpacity="0.35" strokeWidth="1.5" />
      <line x1="108" y1="104" x2="118" y2="132" stroke="#6B5A42" strokeOpacity="0.35" strokeWidth="1.5" />
      <line x1="138" y1="104" x2="144" y2="132" stroke="#6B5A42" strokeOpacity="0.35" strokeWidth="1.5" />
      <line x1="168" y1="104" x2="170" y2="132" stroke="#6B5A42" strokeOpacity="0.35" strokeWidth="1.5" />
      <line x1="198" y1="104" x2="196" y2="132" stroke="#6B5A42" strokeOpacity="0.35" strokeWidth="1.5" />
      <line x1="228" y1="104" x2="222" y2="132" stroke="#6B5A42" strokeOpacity="0.35" strokeWidth="1.5" />
      <rect x="72" y="131" width="176" height="8" rx="3" fill="#374151" />
      <rect x="148" y="84" width="22" height="24" rx="4" fill="#0B5D32" />
      <path d="M170 89 C178 89 178 102 170 102" fill="none" stroke="#0B5D32" strokeWidth="3" />
      <circle cx="159" cy="96" r="3.5" fill="#FCAC09" />
    </g>
  );
}

function HoodieBlanketArtwork({ fill }: { fill: string }) {
  return (
    <g>
      <path
        d="M126 70 C126 42 194 42 194 70 L188 86 L132 86 Z"
        fill={fill}
        stroke="#111315"
        strokeOpacity="0.22"
        strokeWidth="2"
      />
      <path
        d="M136 74 C138 54 182 54 184 74 C174 84 146 84 136 74 Z"
        fill="#F3EFE6"
        stroke="#D8D2C5"
        strokeWidth="1.5"
      />
      <path
        d="M126 76 L72 96 L52 154 L76 164 L94 128 L88 210 C88 215 92 218 98 218 L222 218 C228 218 232 215 232 210 L226 128 L244 164 L268 154 L248 96 L194 76 Z"
        fill={fill}
        stroke="#111315"
        strokeOpacity="0.22"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M51 151 L75 161" stroke="#111315" strokeOpacity="0.22" strokeWidth="5" strokeLinecap="round" />
      <path d="M269 151 L245 161" stroke="#111315" strokeOpacity="0.22" strokeWidth="5" strokeLinecap="round" />
      <path
        d="M120 156 L200 156 L208 194 C208 198 205 200 200 200 L120 200 C115 200 112 198 112 194 Z"
        fill="#111315"
        fillOpacity="0.12"
        stroke="#111315"
        strokeOpacity="0.2"
        strokeWidth="1.5"
      />
      <circle cx="186" cy="112" r="7" fill="#02421F" />
      <circle cx="186" cy="112" r="3" fill="#FCAC09" />
    </g>
  );
}

function GameBoxArtwork({ primary, accent, title }: { primary: string; accent: string; title: string }) {
  const lines = formatSvgLabelLines(title, 14);
  return (
    <g>
      <rect x="165" y="42" width="54" height="76" rx="7" fill="#F4F4F1" stroke="#111315" strokeOpacity="0.2" strokeWidth="2" transform="rotate(-14 190 80)" />
      <rect x="182" y="44" width="54" height="76" rx="7" fill={accent} stroke="#111315" strokeOpacity="0.2" strokeWidth="2" transform="rotate(8 210 82)" />
      <rect x="74" y="76" width="172" height="132" rx="14" fill={primary || "#233044"} stroke="#111315" strokeOpacity="0.25" strokeWidth="2" />
      <rect x="86" y="88" width="148" height="108" rx="9" fill="none" stroke="#F4F4F1" strokeOpacity="0.35" strokeWidth="2" />
      <path
        d="M160 100 C149 100 140 109 140 120 C140 133 156 146 160 149 C164 146 180 133 180 120 C180 109 171 100 160 100 Z"
        fill={accent || "#FCAC09"}
      />
      <circle cx="160" cy="119" r="8.5" fill={primary || "#233044"} />
      {lines.length === 1 ? (
        <text x="160" y="177" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#F4F4F1" letterSpacing="1.4" fontFamily="sans-serif">
          {lines[0]}
        </text>
      ) : (
        <>
          <text x="160" y="170" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#F4F4F1" letterSpacing="1.2" fontFamily="sans-serif">
            {lines[0]}
          </text>
          <text x="160" y="184" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={accent || "#FCAC09"} letterSpacing="1.2" fontFamily="sans-serif">
            {lines[1]}
          </text>
        </>
      )}
    </g>
  );
}

function SingleGameArtwork({ color, title }: { color: string; title: string }) {
  const lines = formatSvgLabelLines(title, 10);
  return (
    <g>
      <rect x="132" y="54" width="88" height="130" rx="11" fill="#FFFFFF" stroke="#111315" strokeOpacity="0.16" strokeWidth="2" transform="rotate(11 176 119)" />
      <rect x="98" y="60" width="96" height="142" rx="12" fill={color || "#E59819"} stroke="#111315" strokeOpacity="0.2" strokeWidth="2" />
      <rect x="108" y="70" width="76" height="122" rx="7" fill="none" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.5" />
      <circle cx="146" cy="112" r="18" fill="#FFFFFF" fillOpacity="0.18" />
      <path
        d="M146 99 C140 99 135 104 135 110 C135 117 144 124 146 126 C148 124 157 117 157 110 C157 104 152 99 146 99 Z"
        fill="#FCAC09"
      />
      <circle cx="146" cy="110" r="4" fill={color || "#E59819"} />
      {lines.length === 1 ? (
        <text x="146" y="160" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#FFFFFF" letterSpacing="0.45" fontFamily="sans-serif">
          {lines[0]}
        </text>
      ) : (
        <>
          <text x="146" y="155" textAnchor="middle" fontSize="8" fontWeight="800" fill="#FFFFFF" letterSpacing="0.45" fontFamily="sans-serif">
            {lines[0]}
          </text>
          <text x="146" y="169" textAnchor="middle" fontSize="7.6" fontWeight="700" fill="#FFF7D6" letterSpacing="0.45" fontFamily="sans-serif">
            {lines[1]}
          </text>
        </>
      )}
    </g>
  );
}

function OrganizerArtwork() {
  return (
    <g>
      <polygon points="74,94 246,94 260,126 60,126" fill="#2A2D31" />
      <line x1="130" y1="94" x2="124" y2="126" stroke="#4B5056" strokeWidth="3" />
      <line x1="190" y1="94" x2="196" y2="126" stroke="#4B5056" strokeWidth="3" />
      <rect x="60" y="124" width="200" height="84" rx="9" fill="#1C1F22" stroke="#111315" strokeWidth="2" />
      <rect x="60" y="124" width="200" height="6" rx="2" fill="#FCAC09" />
      <rect x="76" y="144" width="52" height="44" rx="5" fill="#2B3036" stroke="#3D444C" strokeWidth="1.5" />
      <rect x="136" y="144" width="52" height="44" rx="5" fill="#2B3036" stroke="#3D444C" strokeWidth="1.5" />
      <rect x="196" y="144" width="48" height="44" rx="5" fill="#2B3036" stroke="#3D444C" strokeWidth="1.5" />
      <path d="M52 146 L60 146 L60 176 L52 176 C48 176 48 146 52 146 Z" fill="#02421F" />
      <path d="M268 146 L260 146 L260 176 L268 176 C272 176 272 146 268 146 Z" fill="#02421F" />
      <rect x="142" y="158" width="40" height="14" rx="7" fill="#02421F" />
      <circle cx="162" cy="165" r="3.5" fill="#FCAC09" />
    </g>
  );
}

/** Accessible colorway swatch with 44px touch target hit area and crisp visual indicator. */
export function ColorSwatch({
  name,
  colorHex,
  accentHex,
  pattern,
  selected,
  disabled,
  outOfStock,
  outOfStockLabel = "Out of stock",
  onClick,
  size = "md",
}: {
  name: string;
  colorHex: string;
  accentHex?: string | null;
  pattern: Pattern;
  selected?: boolean;
  disabled?: boolean;
  outOfStock?: boolean;
  outOfStockLabel?: string;
  onClick?: () => void;
  size?: "sm" | "md";
}) {
  const isOos = Boolean(outOfStock || disabled);
  const visualDim = size === "sm" ? "h-6 w-6" : "h-8 w-8";
  const hitDim = size === "sm" ? "h-11 w-11 -mx-1" : "h-11 w-11 -m-1.5";
  const normalBg =
    pattern === "leaf"
      ? `conic-gradient(from 40deg, ${colorHex} 0 25%, ${accentHex || "#2F5A3B"} 25% 55%, #F59E0B 55% 78%, #9E4B32 78% 100%)`
      : colorHex;
  const background = isOos ? "#8E959C" : normalBg;
  const label = isOos ? `${name} — ${outOfStockLabel}` : name;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={selected}
      className={`group/swatch relative inline-flex ${hitDim} items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre ${
        disabled ? "cursor-not-allowed" : "cursor-pointer"
      }`}
    >
      <span
        className={`relative ${visualDim} rounded-full transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          selected
            ? isOos
              ? "ring-2 ring-neutral-400 ring-offset-2 ring-offset-surface scale-105"
              : "ring-2 ring-ochre ring-offset-2 ring-offset-surface scale-110 shadow-md"
            : "ring-1 ring-black/20 dark:ring-white/25 group-hover/swatch:scale-110 group-active/swatch:scale-95"
        } ${isOos ? "grayscale opacity-65" : ""}`}
        style={{ background }}
      >
        {isOos && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="h-[1.5px] w-full -rotate-45 bg-white/85 dark:bg-black/75" />
          </span>
        )}
      </span>
    </button>
  );
}
