"use client";

import { useRef, useState } from "react";
import type { Season } from "@/db/schema";
import type { Locale } from "@/i18n/config";

type HotspotId = "trunk" | "chair" | "table" | "pro";

/**
 * Interactive seasonal lifestyle hero scene.
 * - Season-aware artwork (hoodie blanket only draped in winter; sunset/dunes in summer; night sky in winter/core).
 * - Desktop hover hotspots + mobile tappable gear pills so phone shoppers can inspect the kit cleanly.
 */
export function HeroScene({
  season,
  locale = "en",
  freeGameEnabled = true,
  trunkOrganizerEnabled = true,
}: {
  season: Season;
  locale?: Locale;
  freeGameEnabled?: boolean;
  trunkOrganizerEnabled?: boolean;
}) {
  const isWinter = season === "winter";
  const isSummer = season === "summer";
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [activeSpot, setActiveSpot] = useState<HotspotId | null>(null);

  const hotspots: Array<{
    id: HotspotId;
    left: string;
    top: string;
    align: "left" | "center" | "right";
    title: string;
    subtitle: string;
  }> = [
    {
      id: "trunk",
      left: "27%",
      top: "56%",
      align: "left",
      title: "Trunk Organizer Box",
      subtitle: trunkOrganizerEnabled
        ? locale === "ar"
          ? "هدية مع Squad Trunk Kit"
          : "Free with Squad Trunk Kit"
        : locale === "ar"
          ? "ترتيب كامل في شنطة العربية"
          : "Keeps your trunk organized",
    },
    {
      id: "chair",
      left: "49%",
      top: "62%",
      align: "center",
      title: isWinter ? "Everyday Chair + Hoodie" : "Everyday Trunk Chair",
      subtitle: isWinter
        ? locale === "ar"
          ? "تطبيقة سريعة وبطانية دافية"
          : "Fast fold + winter warmth"
        : isSummer
          ? locale === "ar"
            ? "خفيف وسريع لقعدات الساحل"
            : "Light, sand-ready fold in seconds"
          : locale === "ar"
            ? "تطبيقة سريعة في شنطة العربية"
            : "Fast fold, lives in your trunk",
    },
    {
      id: "table",
      left: "67%",
      top: "64%",
      align: "center",
      title: "Fold-Flat Table & Games",
      subtitle: freeGameEnabled
        ? locale === "ar"
          ? "لعبة جماعية هدية مع أي باندل"
          : "Free party game on bundles"
        : locale === "ar"
          ? "ترابيزة فلات وألعاب للشلة"
          : "Flat-fold table & squad games",
    },
    {
      id: "pro",
      left: "84%",
      top: "58%",
      align: "right",
      title: "Pro Trunk Chair",
      subtitle: locale === "ar" ? "راحة زيادة للسهرات الطويلة" : "Upgraded late-night comfort",
    },
  ];

  const activeHotspotObj = hotspots.find((h) => h.id === activeSpot) ?? null;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty("--hero-rx", `${(-ny * 5.5).toFixed(2)}deg`);
    el.style.setProperty("--hero-ry", `${(nx * 5.5).toFixed(2)}deg`);
    el.style.setProperty("--hero-px", `${(nx * 12).toFixed(2)}px`);
    el.style.setProperty("--hero-py", `${(ny * 8).toFixed(2)}px`);
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (el) {
      el.style.setProperty("--hero-rx", "0deg");
      el.style.setProperty("--hero-ry", "0deg");
      el.style.setProperty("--hero-px", "0px");
      el.style.setProperty("--hero-py", "0px");
    }
    setActiveSpot(null);
  };

  return (
    <div className="space-y-2.5">
      <div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={
          {
            "--hero-rx": "0deg",
            "--hero-ry": "0deg",
            "--hero-px": "0px",
            "--hero-py": "0px",
            transform: "perspective(1000px) rotateX(var(--hero-rx)) rotateY(var(--hero-ry))",
          } as React.CSSProperties
        }
        className="group relative w-full overflow-hidden rounded-[1.75rem] sm:rounded-[2rem] border border-line-strong/80 dark:border-white/15 bg-[#0e1713] shadow-[0_24px_70px_-20px_rgba(2,66,31,0.35)] dark:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
        />

        <svg
          viewBox="0 0 640 420"
          className="w-full h-auto block select-none"
          role="img"
          aria-label="spotaya trunk hangout scene"
        >
          <defs>
            <linearGradient id="heroSky" x1="0" y1="0" x2="0" y2="1">
              {isWinter ? (
                <>
                  <stop offset="0%" stopColor="#09111D" />
                  <stop offset="55%" stopColor="#162436" />
                  <stop offset="100%" stopColor="#23374B" />
                </>
              ) : isSummer ? (
                <>
                  <stop offset="0%" stopColor="#1B283C" />
                  <stop offset="52%" stopColor="#B86B38" />
                  <stop offset="100%" stopColor="#F0BC70" />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor="#081A12" />
                  <stop offset="60%" stopColor="#123224" />
                  <stop offset="100%" stopColor="#244B39" />
                </>
              )}
            </linearGradient>

            <radialGradient id="lanternGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FCAC09" stopOpacity="0.72" />
              <stop offset="45%" stopColor="#E69516" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#C88A36" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="tailGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FF5F40" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#FF5F40" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Sky */}
          <rect width="640" height="420" fill="url(#heroSky)" />

          {/* Parallax sky layer */}
          <g
            style={{
              transform: "translate(calc(var(--hero-px) * -0.45), calc(var(--hero-py) * -0.45))",
              transition: "transform 280ms ease-out",
            }}
          >
            {!isSummer ? (
              <g fill="#F4F4F1">
                <circle cx="72" cy="54" r="1.6" className="animate-twinkle" style={{ animationDelay: "0s" }} />
                <circle cx="134" cy="36" r="1.3" className="animate-twinkle" style={{ animationDelay: "0.7s" }} />
                <circle cx="198" cy="72" r="2" className="animate-twinkle" style={{ animationDelay: "1.4s" }} />
                <circle cx="290" cy="42" r="1.4" className="animate-twinkle" style={{ animationDelay: "0.4s" }} />
                <circle cx="388" cy="58" r="1.8" className="animate-twinkle" style={{ animationDelay: "1.1s" }} />
                <circle cx="470" cy="38" r="1.4" className="animate-twinkle" style={{ animationDelay: "1.9s" }} />
                <circle cx="566" cy="80" r="1.9" className="animate-twinkle" style={{ animationDelay: "0.9s" }} />
                <circle cx="342" cy="94" r="1.2" className="animate-twinkle" style={{ animationDelay: "1.6s" }} />
                <path
                  d="M530 48 A22 22 0 1 0 554 74 A17 17 0 1 1 530 48 Z"
                  fill="#FDE8B7"
                  opacity="0.95"
                />
              </g>
            ) : (
              <circle cx="500" cy="182" r="48" fill="#FCE2A6" opacity="0.92" />
            )}
          </g>

          {/* Horizon */}
          <g
            style={{
              transform: "translate(calc(var(--hero-px) * -0.25), 0px)",
              transition: "transform 280ms ease-out",
            }}
          >
            <path
              d="M-20 264 Q140 230 290 258 T660 246 L660 420 L-20 420 Z"
              fill={isSummer ? "#C99F6D" : "#121C29"}
              opacity="0.9"
            />
          </g>

          {/* Ground plane */}
          <rect x="0" y="286" width="640" height="134" fill={isSummer ? "#D8B98E" : "#0D131B"} />

          {/* Warm lantern glow */}
          <ellipse cx="426" cy="296" rx="180" ry="126" fill="url(#lanternGlow)" className="animate-lantern" />

          {/* Foreground parallax group: Car + Chairs + Table */}
          <g
            style={{
              transform: "translate(calc(var(--hero-px) * 0.35), calc(var(--hero-py) * 0.2))",
              transition: "transform 280ms ease-out",
            }}
          >
            {/* Car rear silhouette with open hatchback trunk */}
            <g transform="translate(30, 128)">
              <path d="M128 38 L224 14 L232 25 L146 58 Z" fill="#2A3441" stroke="#425165" strokeWidth="2" />
              <line x1="158" y1="48" x2="182" y2="86" stroke="#7A8699" strokeWidth="2.5" />
              <path
                d="M0 72 L30 34 L132 34 L164 84 L184 94 L184 166 L0 166 Z"
                fill="#19212C"
                stroke="#334054"
                strokeWidth="2"
              />
              <path d="M36 44 L124 44 L144 76 L24 76 Z" fill="#253447" />
              <rect x="132" y="88" width="46" height="44" rx="4" fill="#2B231A" />
              <rect x="138" y="106" width="34" height="22" rx="3" fill="#02421F" />
              <rect x="138" y="106" width="34" height="3.5" fill="#FCAC09" />
              <circle cx="178" cy="108" r="22" fill="url(#tailGlow)" />
              <rect x="174" y="98" width="8" height="20" rx="3" fill="#F05A3F" />
              <circle cx="92" cy="166" r="28" fill="#0A0E12" stroke="#374151" strokeWidth="4" />
              <circle cx="92" cy="166" r="11" fill="#4B5563" />
              <line x1="216" y1="22" x2="216" y2="54" stroke="#9CA3AF" strokeWidth="1.5" />
              <rect x="208" y="54" width="16" height="22" rx="5" fill="#FCAC09" />
              <rect x="210" y="57" width="12" height="14" rx="3" fill="#FFF7D6" className="animate-lantern" />
            </g>

            {/* Left unfolded Chair (Beige) */}
            <g transform="translate(272, 206)">
              <path d="M16 56 L22 104 M84 56 L78 104 M20 56 L78 102 M80 56 L22 102" stroke="#111315" strokeWidth="3.5" strokeLinecap="round" />
              <rect x="14" y="6" width="72" height="50" rx="8" fill="#D9C8A9" />
              <path d="M8 52 L92 52 L85 68 L15 68 Z" fill="#C9B491" />
              <rect x="4" y="42" width="18" height="6" rx="3" fill="#2E3640" />
              <rect x="78" y="42" width="18" height="6" rx="3" fill="#2E3640" />
            </g>

            {/* Center Fold-Flat Table */}
            <g transform="translate(378, 250)">
              <path d="M14 20 L26 64 M102 20 L90 64 M20 20 L94 60 M96 20 L22 60" stroke="#6B7280" strokeWidth="3.5" strokeLinecap="round" />
              <polygon points="0,12 116,12 106,24 10,24" fill="#C9B08A" />
              <rect x="10" y="23" width="96" height="4.5" fill="#374151" />
              <rect x="51" y="-12" width="14" height="22" rx="4" fill="#FCAC09" />
              <rect x="54" y="-8" width="8" height="13" rx="2" fill="#FFF9E0" className="animate-lantern" />
              <rect x="22" y="-1" width="11" height="12" rx="2" fill="#0B5D32" />
              {isWinter && (
                <path
                  d="M26 -5 Q24 -12 28 -18"
                  fill="none"
                  stroke="#FFF7D6"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  className="animate-steam"
                />
              )}
              <rect x="82" y="-1" width="11" height="12" rx="2" fill="#F59E0B" />
              {isWinter && (
                <path
                  d="M88 -5 Q91 -12 87 -18"
                  fill="none"
                  stroke="#FFF7D6"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  className="animate-steam"
                  style={{ animationDelay: "1.3s" }}
                />
              )}
              <rect x="36" y="4" width="12" height="8" rx="1.5" fill="#1F2F44" />
            </g>

            {/* Right unfolded Pro Chair (Forest Green) */}
            <g transform="translate(502, 198)">
              <path d="M16 62 L22 112 M88 62 L82 112 M20 62 L82 110 M84 62 L22 110" stroke="#111315" strokeWidth="4" strokeLinecap="round" />
              <rect x="12" y="2" width="80" height="60" rx="10" fill="#234F33" />
              <rect x="22" y="8" width="60" height="13" rx="6" fill="#2F6642" />
              <rect x="42" y="13" width="20" height="3.5" rx="1.5" fill="#FCAC09" />
              <path d="M6 58 L98 58 L90 74 L14 74 Z" fill="#1B3E28" />
              <rect x="2" y="46" width="20" height="7" rx="3.5" fill="#1F2937" />
              <rect x="82" y="46" width="20" height="7" rx="3.5" fill="#1F2937" />
            </g>

            {/* Draped winter hoodie blanket — shown ONLY during winter season */}
            {isWinter && (
              <path
                d="M276 218 C288 206 312 208 320 226 L316 254 L276 254 Z"
                fill="#1D2D47"
                opacity="0.94"
              />
            )}
          </g>
        </svg>

        {/* Desktop hover hotspots */}
        {hotspots.map((spot) => {
          const open = activeSpot === spot.id;
          const alignClass =
            spot.align === "right"
              ? "right-[-10px]"
              : spot.align === "left"
                ? "left-[-10px]"
                : "left-1/2 -translate-x-1/2";
          return (
            <div
              key={spot.id}
              style={{ left: spot.left, top: spot.top }}
              onMouseEnter={() => setActiveSpot(spot.id)}
              onMouseLeave={() => setActiveSpot(null)}
              className="hidden sm:block absolute -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <button
                type="button"
                onFocus={() => setActiveSpot(spot.id)}
                onBlur={() => setActiveSpot(null)}
                onClick={() => setActiveSpot(open ? null : spot.id)}
                aria-label={spot.title}
                className="relative flex h-7 w-7 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ochre-bright"
              >
                <span className="animate-pulse-ring absolute inset-0 rounded-full bg-ochre-bright/60" />
                <span className="relative h-2.5 w-2.5 rounded-full bg-ochre-bright ring-2 ring-white/90 shadow-md transition-transform duration-200 hover:scale-125" />
              </button>

              <div
                className={`pointer-events-none absolute bottom-8 ${alignClass} w-44 rounded-2xl border border-white/15 bg-[#08120d]/92 backdrop-blur-xl px-3 py-2 text-start shadow-xl transition-all duration-200 ${
                  open ? "opacity-100 translate-y-0 scale-100" : "opacity-0 translate-y-1.5 scale-95"
                }`}
              >
                <p className="text-[11px] font-bold text-white">
                  <span dir="ltr">{spot.title}</span>
                </p>
                <p className="text-[10px] text-ochre-bright font-medium mt-0.5">{spot.subtitle}</p>
              </div>
            </div>
          );
        })}

        {/* Corner trunk stamp glass badge */}
        <div className="absolute top-3 left-3 sm:top-auto sm:left-auto sm:bottom-3.5 sm:end-3.5 z-20 inline-flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-full bg-black/60 backdrop-blur-xl px-3 sm:px-3.5 py-1.5 text-[10.5px] sm:text-[11px] font-semibold text-white/95 border border-white/15 shadow-lg">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-ochre-bright shadow-[0_0_6px_#fcac09]" />
          <span className="truncate">
            {locale === "ar"
              ? isWinter
                ? "قعدة شتا ورا الشنطة · القاهرة / الساحل / الكورنيش"
                : isSummer
                  ? "غروب الساحل · الشنطة جاهزة"
                  : "اركن · افتح الشنطة · افرد · اقعد"
              : isWinter
                ? "Winter Night Spot · Cairo / Sahel / Corniche"
                : isSummer
                  ? "Sahel Golden Hour · Trunk Ready"
                  : "Park · Pop · Unfold · Hang Out"}
          </span>
        </div>
      </div>

      {/* Mobile interactive gear explorer strip */}
      <div className="sm:hidden space-y-2">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {hotspots.map((spot) => {
            const active = activeSpot === spot.id;
            return (
              <button
                key={spot.id}
                type="button"
                onClick={() => setActiveSpot(active ? null : spot.id)}
                className={`shrink-0 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 py-2 text-[11px] font-bold transition-all active:scale-95 ${
                  active
                    ? "border-ochre bg-ochre text-[#0b130f] shadow-sm"
                    : "border-line bg-surface/90 text-ink"
                }`}
                dir="ltr"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${active ? "bg-[#0b130f]" : "bg-ochre-bright"}`}
                />
                <span>{spot.title}</span>
              </button>
            );
          })}
        </div>
        {activeHotspotObj && (
          <div className="rounded-2xl border border-line bg-surface/90 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-ink" dir="ltr">
              {activeHotspotObj.title}
            </span>
            <span className="font-semibold text-ochre-dark text-end">{activeHotspotObj.subtitle}</span>
          </div>
        )}
      </div>
    </div>
  );
}
