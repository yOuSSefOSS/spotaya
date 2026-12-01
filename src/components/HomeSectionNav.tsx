"use client";

import { useEffect, useRef, useState } from "react";

export type HomeSectionAnchor = {
  id: string;
  label: string;
};

/**
 * Sticky mobile quick-jump section strip with live IntersectionObserver scroll-spy.
 * Lets phone shoppers jump effortlessly between Chairs, Bundles, Seasonal Picks, and How It Works while scrolling,
 * auto-centering the active pill horizontally and calculating the exact sticky offset on tap.
 */
export function HomeSectionNav({
  sections,
  ariaLabel,
}: {
  sections: HomeSectionAnchor[];
  ariaLabel: string;
}) {
  const [activeId, setActiveId] = useState<string>(sections[0]?.id ?? "");
  const barRef = useRef<HTMLDivElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const didMountRef = useRef(false);

  useEffect(() => {
    if (sections.length === 0) return;

    const elements = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      {
        rootMargin: "-22% 0px -60% 0px",
        threshold: 0.01,
      },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [sections]);

  // Keep the highlighted section pill horizontally visible inside the strip ONLY (never scrolls outer window)
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const strip = stripRef.current;
    const activePill = pillRefs.current[activeId];
    if (!strip || !activePill) return;
    const stripRect = strip.getBoundingClientRect();
    const pillRect = activePill.getBoundingClientRect();
    const delta = pillRect.left - stripRect.left - (stripRect.width - pillRect.width) / 2;
    strip.scrollBy({ left: delta, behavior: "smooth" });
  }, [activeId]);

  if (sections.length < 2) return null;

  const jumpTo = (id: string) => {
    setActiveId(id);
    const el = document.getElementById(id);
    if (!el) return;
    const headerHeight =
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--site-header-height")) ||
      63;
    const barHeight = barRef.current?.getBoundingClientRect().height ?? 52;
    const stickyBottom = headerHeight + barHeight;
    const targetTop = Math.max(0, el.getBoundingClientRect().top + window.scrollY - stickyBottom - 14);
    window.scrollTo({ top: targetTop, behavior: "smooth" });
  };

  return (
    <div
      ref={barRef}
      aria-label={ariaLabel}
      style={{ top: "var(--site-header-height, 63px)" }}
      className="md:hidden sticky z-30 !mt-0 bg-canvas/92 backdrop-blur-md border-b border-line/70 transition-[top] duration-200"
    >
      <div
        ref={stripRef}
        className="mx-auto max-w-6xl px-4 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
      >
        {sections.map((section) => {
          const active = activeId === section.id;
          return (
            <button
              key={section.id}
              ref={(node) => {
                pillRefs.current[section.id] = node;
              }}
              type="button"
              onClick={() => jumpTo(section.id)}
              className={`shrink-0 inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                active
                  ? "bg-pine text-white shadow-sm shadow-pine/25"
                  : "border border-line bg-surface/90 text-ink-muted hover:text-ink"
              }`}
            >
              {active && <span className="h-1.5 w-1.5 rounded-full bg-ochre-bright" />}
              <span>{section.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
