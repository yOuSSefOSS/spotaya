"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type CategoryTabItem = {
  id: string;
  label: string;
  href: string;
  count: number;
};

/**
 * Sliding active-pill category bar.
 * Smooth horizontal swipe strip on mobile phones; wrapping-safe pill highlight on desktop.
 */
export function GooeyCategoryTabs({
  tabs,
  activeId,
  ariaLabel = "Categories",
}: {
  tabs: CategoryTabItem[];
  activeId: string;
  ariaLabel?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [pillStyle, setPillStyle] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    opacity: number;
  }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    opacity: 0,
  });

  const targetId = hoverId ?? activeId;

  useEffect(() => {
    const measure = () => {
      const container = containerRef.current;
      const el = itemRefs.current[targetId];
      if (!container || !el) return;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      setPillStyle({
        left: eRect.left - cRect.left + container.scrollLeft - container.clientLeft,
        top: eRect.top - cRect.top + container.scrollTop - container.clientTop,
        width: eRect.width,
        height: eRect.height,
        opacity: 1,
      });
    };
    measure();

    const ro = new ResizeObserver(measure);
    if (containerRef.current) ro.observe(containerRef.current);
    window.addEventListener("resize", measure, { passive: true });
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) measure();
    });

    return () => {
      cancelled = true;
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [targetId, tabs]);

  return (
    <div className="overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
      <nav
        ref={containerRef}
        onMouseLeave={() => setHoverId(null)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setHoverId(null);
          }
        }}
        aria-label={ariaLabel}
        className="relative inline-flex flex-nowrap sm:flex-wrap items-center gap-1 rounded-full border border-line bg-surface p-1.5 shadow-xs whitespace-nowrap"
      >
        {/* Sliding glowing active pill */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full bg-pine shadow-md shadow-pine/30 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            left: `${pillStyle.left}px`,
            top: `${pillStyle.top}px`,
            width: `${pillStyle.width}px`,
            height: `${pillStyle.height}px`,
            opacity: pillStyle.opacity,
          }}
        />

        {tabs.map((tab) => {
          const isSelected = tab.id === activeId;
          const isHighlighted = tab.id === targetId;

          return (
            <Link
              key={tab.id}
              ref={(node) => {
                itemRefs.current[tab.id] = node;
              }}
              href={tab.href}
              aria-current={isSelected ? "page" : undefined}
              onMouseEnter={() => setHoverId(tab.id)}
              onFocus={() => setHoverId(tab.id)}
              className={`relative z-10 inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre ${
                isHighlighted ? "text-white" : "text-ink-muted hover:text-ink"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                  isHighlighted
                    ? "bg-white/20 text-white"
                    : "bg-canvas-deep text-ink-muted"
                }`}
              >
                {tab.count}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
