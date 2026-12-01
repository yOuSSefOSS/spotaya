"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Scroll-triggered blur-up reveal (React Bits FadeContent / BlurText inspired).
 * Safely defaults to visible for reduced-motion or if already in viewport.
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
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const raf = window.requestAnimationFrame(() => setShown(true));
      return () => window.cancelAnimationFrame(raf);
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      const raf = window.requestAnimationFrame(() => setShown(true));
      return () => window.cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -24px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-[opacity,transform,filter] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        shown
          ? "opacity-100 translate-y-0 blur-0"
          : "opacity-0 translate-y-5 blur-[4px]"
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
}: {
  text: string;
  className?: string;
  highlightLast?: number;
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
                  ? "bg-gradient-to-r from-[#074A27] via-[#0B6636] to-[#B46204] bg-clip-text text-transparent dark:from-ochre-bright dark:via-[#FFD86F] dark:to-pine-bright"
                  : ""
              }`}
              style={{ animationDelay: `${idx * 70}ms` }}
            >
              {word}
            </span>
          </span>
        );
      })}
    </h1>
  );
}
