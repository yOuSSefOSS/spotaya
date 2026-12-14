"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Scroll-triggered subtle reveal that NEVER renders invisible/blurred content in SSR HTML.
 * Above-the-fold sections remain immediately visible for LCP, crawlers, and slow mobile networks;
 * elements genuinely below the viewport arm a smooth reveal when scrolled into view.
 */
export function BlurReveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const rect = el.getBoundingClientRect();
    // Never hide content already inside or near the initial viewport
    if (rect.top <= window.innerHeight * 1.02) return;

    const armRaf = window.requestAnimationFrame(() => setHidden(true));
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setHidden(false);
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -16px 0px" },
    );

    observer.observe(el);
    return () => {
      window.cancelAnimationFrame(armRaf);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: hidden ? "0ms" : `${delay}ms` }}
      className={`transition-[opacity,transform] duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        hidden ? "opacity-0 translate-y-4" : "opacity-100 translate-y-0"
      } ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Word-by-word staggered kinetic display headline (works cleanly in both EN LTR & AR RTL
 * without ever breaking cursive Arabic letter connections).
 */
export function SplitHeadline({
  text,
  className = "",
  highlightLast = 2,
  onDark = false,
}: {
  text: string;
  className?: string;
  highlightLast?: number;
  onDark?: boolean;
}) {
  const words = text.trim().split(/\s+/);
  const highlightStart = Math.max(0, words.length - highlightLast);

  return (
    <h1 className={className}>
      {words.map((word, idx) => {
        const isHighlighted = idx >= highlightStart && words.length > 2;
        return (
          <span key={`${word}-${idx}`} className="inline-block me-[0.26em] last:me-0">
            <span
              className={`word-rise ${
                isHighlighted
                  ? onDark
                    ? "bg-gradient-to-r from-ochre-bright via-[#FFE28A] to-[#6EE7B7] bg-clip-text text-transparent"
                    : "bg-gradient-to-r from-[#074A27] via-[#0B6636] to-[#B46204] bg-clip-text text-transparent dark:from-ochre-bright dark:via-[#FFD86F] dark:to-pine-bright"
                  : ""
              }`}
              style={{ animationDelay: `${idx * 60}ms` }}
            >
              {word}
            </span>
          </span>
        );
      })}
    </h1>
  );
}
