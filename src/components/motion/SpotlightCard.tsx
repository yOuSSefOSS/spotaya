"use client";

import { useRef, type ReactNode } from "react";

/**
 * React Bits Pro inspired SpotlightCard with cursor-tracking radial glow,
 * luminous hairline border trace, and optional subtle 3D tilt + lift on hover.
 * Uses CSS variables directly on the DOM node for zero React re-renders.
 */
export function SpotlightCard({
  children,
  className = "",
  accent = "emerald",
  tilt = false,
  lift = true,
  as = "div",
}: {
  children: ReactNode;
  className?: string;
  accent?: "emerald" | "amber";
  tilt?: boolean;
  lift?: boolean;
  as?: "div" | "article" | "section";
}) {
  const ref = useRef<HTMLElement | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el || e.pointerType === "touch") return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    el.style.setProperty("--spot-x", `${x}px`);
    el.style.setProperty("--spot-y", `${y}px`);
    el.style.setProperty("--spot-opacity", "1");

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    if (tilt) {
      el.dataset.tilting = "true";
      const rx = ((y / rect.height) - 0.5) * -5.5;
      const ry = ((x / rect.width) - 0.5) * 5.5;
      el.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-4px)`;
    } else if (lift) {
      el.style.transform = "translateY(-4px)";
    }
  };

  const handlePointerLeave = () => {
    const el = ref.current;
    if (!el) return;
    delete el.dataset.tilting;
    el.style.setProperty("--spot-opacity", "0");
    el.style.transform = "";
  };

  const Tag = as;

  return (
    <Tag
      ref={ref as React.RefObject<HTMLDivElement>}
      data-accent={accent}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`spotlight-card ${className}`}
    >
      <span aria-hidden="true" className="spotlight-card-glow" />
      <span aria-hidden="true" className="spotlight-card-border" />
      <div className="relative z-10 h-full flex flex-col">{children}</div>
    </Tag>
  );
}
