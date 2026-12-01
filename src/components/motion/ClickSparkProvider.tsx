"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useTheme } from "@/components/ThemeProvider";

type Spark = {
  x: number;
  y: number;
  angle: number;
  startTime: number;
  color: string;
};

/**
 * React Bits "ClickSpark" global interactive feedback layer.
 * Fires tiny, crisp radiating amber/emerald micro-sparks when clicking buttons or links.
 */
export function ClickSparkProvider({
  children,
  enabled = true,
}: {
  children: ReactNode;
  enabled?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { theme } = useTheme();
  const themeRef = useRef(theme);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let sparks: Spark[] = [];
    let rafId = 0;
    let running = false;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });

    const DURATION = 360;
    const RADIUS = 22;
    const SPARK_LEN = 8;

    const draw = (now: number) => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      sparks = sparks.filter((s) => {
        const elapsed = now - s.startTime;
        if (elapsed >= DURATION) return false;
        const p = elapsed / DURATION;
        const ease = 1 - (1 - p) * (1 - p);

        const dist = ease * RADIUS;
        const len = SPARK_LEN * (1 - ease);
        const x1 = s.x + Math.cos(s.angle) * dist;
        const y1 = s.y + Math.sin(s.angle) * dist;
        const x2 = s.x + Math.cos(s.angle) * (dist + len);
        const y2 = s.y + Math.sin(s.angle) * (dist + len);

        ctx.strokeStyle = s.color;
        ctx.globalAlpha = 1 - p;
        ctx.lineWidth = 1.8;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        return true;
      });
      ctx.globalAlpha = 1;

      if (sparks.length > 0) {
        rafId = window.requestAnimationFrame(draw);
      } else {
        running = false;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.closest("[data-no-spark]")) return;
      const interactive = target.closest(
        "button, a, [role='button'], label:has(input[type='radio'], input[type='checkbox'])",
      );
      if (!interactive) return;

      const now = performance.now();
      const dark = themeRef.current === "dark";
      const colors = dark ? ["#FCAC09", "#34D399"] : ["#0B5D32", "#E5930A"];
      const count = 8;
      for (let i = 0; i < count; i++) {
        sparks.push({
          x: e.clientX,
          y: e.clientY,
          angle: (Math.PI * 2 * i) / count + 0.25,
          startTime: now,
          color: colors[i % colors.length],
        });
      }

      if (!running) {
        running = true;
        rafId = window.requestAnimationFrame(draw);
      }
    };

    window.addEventListener("pointerdown", onPointerDown, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [enabled]);

  return (
    <>
      {children}
      {enabled && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[90] h-full w-full"
        />
      )}
    </>
  );
}
