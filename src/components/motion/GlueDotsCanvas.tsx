"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "@/components/ThemeProvider";

type GlueDot = {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseRadius: number;
  radius: number;
  energy: number;
  phase: number;
};

type GlueDotsVariant = "hero" | "banner" | "subtle" | "login";

type VariantConfig = {
  spacing: number;
  baseR: number;
  maxR: number;
  pullRadius: number;
  maxPull: number;
  cursorRadius: number;
};

const VARIANT_CONFIG: Record<GlueDotsVariant, VariantConfig> = {
  hero: { spacing: 36, baseR: 2.3, maxR: 7.4, pullRadius: 155, maxPull: 26, cursorRadius: 11.5 },
  banner: { spacing: 34, baseR: 2.1, maxR: 6.8, pullRadius: 138, maxPull: 22, cursorRadius: 10 },
  login: { spacing: 38, baseR: 2.3, maxR: 7.4, pullRadius: 165, maxPull: 26, cursorRadius: 11.5 },
  subtle: { spacing: 40, baseR: 2.0, maxR: 6.0, pullRadius: 128, maxPull: 19, cursorRadius: 9 },
};

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixRgb(
  c1: readonly [number, number, number],
  c2: readonly [number, number, number],
  t: number,
  alpha: number,
): string {
  const k = clamp(t, 0, 1);
  const r = Math.round(lerp(c1[0], c2[0], k));
  const g = Math.round(lerp(c1[1], c2[1], k));
  const b = Math.round(lerp(c1[2], c2[2], k));
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

function drawMetaballBridge(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  r1: number,
  x2: number,
  y2: number,
  r2: number,
  maxDist: number,
  fillStyle: string | CanvasGradient,
  v = 0.5,
  handleLenRate = 2.4,
) {
  if (r1 <= 0.4 || r2 <= 0.4) return;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.hypot(dx, dy);

  if (d <= 0.001 || d > maxDist || d <= Math.abs(r1 - r2)) return;

  let u1 = 0;
  let u2 = 0;
  if (d < r1 + r2) {
    u1 = Math.acos(clamp((r1 * r1 + d * d - r2 * r2) / (2 * r1 * d), -1, 1));
    u2 = Math.acos(clamp((r2 * r2 + d * d - r1 * r1) / (2 * r2 * d), -1, 1));
  }

  const angleBetween = Math.atan2(dy, dx);
  const maxSpread = Math.acos(clamp((r1 - r2) / d, -1, 1));

  const distRatio = clamp((d - (r1 + r2) * 0.5) / Math.max(1, maxDist - (r1 + r2) * 0.5), 0, 1);
  const effectiveV = lerp(v, 0.28, distRatio * distRatio);

  const angle1 = angleBetween + u1 + (maxSpread - u1) * effectiveV;
  const angle2 = angleBetween - u1 - (maxSpread - u1) * effectiveV;
  const angle3 = angleBetween + Math.PI - u2 - (Math.PI - u2 - maxSpread) * effectiveV;
  const angle4 = angleBetween - Math.PI + u2 + (Math.PI - u2 - maxSpread) * effectiveV;

  const p1x = x1 + Math.cos(angle1) * r1;
  const p1y = y1 + Math.sin(angle1) * r1;
  const p2x = x1 + Math.cos(angle2) * r1;
  const p2y = y1 + Math.sin(angle2) * r1;
  const p3x = x2 + Math.cos(angle3) * r2;
  const p3y = y2 + Math.sin(angle3) * r2;
  const p4x = x2 + Math.cos(angle4) * r2;
  const p4y = y2 + Math.sin(angle4) * r2;

  const totalRadius = r1 + r2;
  const chord = Math.hypot(p1x - p3x, p1y - p3y);
  const d2Base = Math.min(effectiveV * handleLenRate, chord / totalRadius);
  const d2 = d2Base * Math.min(1, (d * 2) / totalRadius);

  const h1 = r1 * d2;
  const h2 = r2 * d2;

  const c1x = p1x + Math.cos(angle1 - Math.PI * 0.5) * h1;
  const c1y = p1y + Math.sin(angle1 - Math.PI * 0.5) * h1;
  const c2x = p3x + Math.cos(angle3 + Math.PI * 0.5) * h2;
  const c2y = p3y + Math.sin(angle3 + Math.PI * 0.5) * h2;

  const c3x = p4x + Math.cos(angle4 - Math.PI * 0.5) * h2;
  const c3y = p4y + Math.sin(angle4 - Math.PI * 0.5) * h2;
  const c4x = p2x + Math.cos(angle2 + Math.PI * 0.5) * h1;
  const c4y = p2y + Math.sin(angle2 + Math.PI * 0.5) * h1;

  ctx.beginPath();
  ctx.moveTo(p1x, p1y);
  ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p3x, p3y);
  ctx.lineTo(p4x, p4y);
  ctx.bezierCurveTo(c3x, c3y, c4x, c4y, p2x, p2y);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
}

/**
 * Viscous metaball Glue Dots background canvas.
 * - Uses deltaTime scaling so physics run identically on 60Hz, 120Hz, and 144Hz displays.
 * - Truly cancels rAF when offscreen or when the browser tab is hidden.
 * - Caches bounding rect instead of forcing layout reflow on pointermove.
 * - Uses a lightweight battery-friendly ambient mode on coarse/touch mobile screens.
 */
export function GlueDotsCanvas({
  variant = "hero",
  forceDark = false,
  className = "",
}: {
  variant?: GlueDotsVariant;
  forceDark?: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { theme } = useTheme();
  const isDark = forceDark || theme === "dark";
  const isDarkRef = useRef(isDark);
  const drawStaticRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    isDarkRef.current = isDark;
    if (drawStaticRef.current) {
      drawStaticRef.current();
    }
  }, [isDark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const config = VARIANT_CONFIG[variant];
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isTouchDevice =
      window.matchMedia("(pointer: coarse)").matches ||
      window.matchMedia("(hover: none)").matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let cols = 0;
    let rows = 0;
    let dots: GlueDot[] = [];
    let rafId = 0;
    let running = false;
    let visible = true;
    let cachedRect: DOMRect | null = null;
    let lastTime = 0;
    let lastDrawTime = 0;

    const pointer = {
      x: -9999,
      y: -9999,
      active: false,
      smoothX: -9999,
      smoothY: -9999,
      strength: 0,
    };

    const refreshRect = () => {
      if (!visible || document.hidden) return;
      cachedRect = canvas.getBoundingClientRect();
    };

    const buildGrid = () => {
      const rect = canvas.getBoundingClientRect();
      cachedRect = rect;
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.5 : 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const spacing = isTouchDevice || width < 640 ? config.spacing + 12 : config.spacing;
      cols = Math.max(2, Math.floor(width / spacing) + 1);
      rows = Math.max(2, Math.floor(height / spacing) + 1);
      const offsetX = (width - (cols - 1) * spacing) * 0.5;
      const offsetY = (height - (rows - 1) * spacing) * 0.5;

      const next: GlueDot[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const hx = offsetX + c * spacing;
          const hy = offsetY + r * spacing;
          next.push({
            homeX: hx,
            homeY: hy,
            x: hx,
            y: hy,
            vx: 0,
            vy: 0,
            baseRadius: config.baseR,
            radius: config.baseR,
            energy: 0,
            phase: c * 0.32 + r * 0.48,
          });
        }
      }
      dots = next;
    };

    const drawStatic = () => {
      if (width <= 1 || height <= 1) return;
      ctx.clearRect(0, 0, width, height);
      const dark = isDarkRef.current;
      ctx.fillStyle = dark ? "rgba(52, 211, 153, 0.22)" : "rgba(11, 93, 50, 0.17)";
      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        ctx.beginPath();
        ctx.arc(d.homeX, d.homeY, d.baseRadius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    drawStaticRef.current = reducedMotion ? drawStatic : null;

    buildGrid();
    if (reducedMotion) {
      drawStatic();
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" || !visible || document.hidden) return;
      const rect = cachedRect ?? canvas.getBoundingClientRect();
      cachedRect = rect;
      const pad = 64;
      const inside =
        e.clientX >= rect.left - pad &&
        e.clientX <= rect.right + pad &&
        e.clientY >= rect.top - pad &&
        e.clientY <= rect.bottom + pad;
      if (inside) {
        pointer.x = e.clientX - rect.left;
        pointer.y = e.clientY - rect.top;
        if (!pointer.active) {
          pointer.smoothX = pointer.x;
          pointer.smoothY = pointer.y;
        }
        pointer.active = true;
      } else {
        pointer.active = false;
      }
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    let t = 0;

    const frame = (now: number) => {
      if (!visible || document.hidden) {
        running = false;
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(frame);

      if (width <= 1 || height <= 1) return;

      // Throttle mobile ambient shimmer to ~25fps for smooth battery-friendly scrolling
      if (isTouchDevice && now - lastDrawTime < 40) return;

      const rawDt = lastTime ? (now - lastTime) / 1000 : 1 / 60;
      lastTime = now;
      lastDrawTime = now;
      const dt = clamp(rawDt, 0.001, 0.05);
      const step = dt * 60; // normalized to 60Hz reference

      t += dt;
      const dark = isDarkRef.current;

      const restCol: readonly [number, number, number] = dark ? [44, 134, 96] : [14, 96, 56];
      const midCol: readonly [number, number, number] = dark ? [52, 211, 153] : [13, 140, 86];
      const hotCol: readonly [number, number, number] = dark ? [252, 172, 9] : [220, 128, 6];

      // Lightweight mobile touch rendering path: gentle diagonal wave only, zero metaball bridges
      if (isTouchDevice) {
        ctx.clearRect(0, 0, width, height);
        const baseAlpha = dark ? 0.2 : 0.16;
        const maxAlpha = dark ? 0.45 : 0.34;
        for (let i = 0; i < dots.length; i++) {
          const d = dots[i];
          const wave = 0.5 + 0.5 * Math.sin(t * 1.05 - d.homeX * 0.0065 - d.homeY * 0.0055);
          const e = wave * wave * wave;
          const r = d.baseRadius + e * 1.15;
          const col = mixRgb(restCol, midCol, e, lerp(baseAlpha, maxAlpha, e));
          ctx.beginPath();
          ctx.arc(d.homeX, d.homeY, r, 0, Math.PI * 2);
          ctx.fillStyle = col;
          ctx.fill();
        }
        return;
      }

      const targetStrength = pointer.active ? 1 : 0;
      const strengthLerp = 1 - Math.pow(1 - (pointer.active ? 0.16 : 0.09), step);
      pointer.strength += (targetStrength - pointer.strength) * strengthLerp;

      if (pointer.active) {
        const smoothLerp = 1 - Math.pow(1 - 0.24, step);
        pointer.smoothX += (pointer.x - pointer.smoothX) * smoothLerp;
        pointer.smoothY += (pointer.y - pointer.smoothY) * smoothLerp;
      }

      const ax = pointer.smoothX;
      const ay = pointer.smoothY;
      const pullRadius = config.pullRadius;
      const pullRadiusSq = pullRadius * pullRadius;
      const damping = Math.pow(0.72, step);
      const energyLerp = 1 - Math.pow(1 - 0.2, step);

      // 1. Update elastic spring-damper physics (frame-rate independent)
      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        const wave = 0.5 + 0.5 * Math.sin(t * 1.15 - d.homeX * 0.0065 - d.homeY * 0.0055);
        const waveBoost = wave * wave * wave;
        const ambientX = Math.cos(t * 0.9 + d.phase) * 1.1;
        const ambientY = Math.sin(t * 0.8 + d.phase * 1.1) * 1.1;

        let targetX = d.homeX + ambientX;
        let targetY = d.homeY + ambientY;
        let targetEnergy = waveBoost * 0.16;

        if (pointer.strength > 0.01) {
          const dx = ax - d.homeX;
          const dy = ay - d.homeY;
          const distSq = dx * dx + dy * dy;

          if (distSq < pullRadiusSq) {
            const dist = Math.sqrt(distSq);
            const norm = 1 - dist / pullRadius;
            const ease = norm * norm * (3 - 2 * norm);
            const pull = Math.min(config.maxPull, dist * 0.54) * ease * pointer.strength;
            const invD = dist > 0.001 ? 1 / dist : 0;
            targetX += dx * invD * pull;
            targetY += dy * invD * pull;
            targetEnergy = Math.max(targetEnergy, ease * pointer.strength);
          }
        }

        d.vx = (d.vx + (targetX - d.x) * 0.16 * step) * damping;
        d.vy = (d.vy + (targetY - d.y) * 0.16 * step) * damping;
        d.x += d.vx * step;
        d.y += d.vy * step;
        d.energy += (targetEnergy - d.energy) * energyLerp;
        d.radius = lerp(d.baseRadius, config.maxR, d.energy);
      }

      ctx.clearRect(0, 0, width, height);

      if (pointer.strength > 0.02) {
        const haloR = pullRadius * 0.95;
        const haloGrad = ctx.createRadialGradient(ax, ay, 4, ax, ay, haloR);
        if (dark) {
          haloGrad.addColorStop(0, `rgba(252, 172, 9, ${(0.11 * pointer.strength).toFixed(3)})`);
          haloGrad.addColorStop(0.5, `rgba(52, 211, 153, ${(0.06 * pointer.strength).toFixed(3)})`);
          haloGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        } else {
          haloGrad.addColorStop(0, `rgba(224, 132, 6, ${(0.08 * pointer.strength).toFixed(3)})`);
          haloGrad.addColorStop(0.5, `rgba(11, 93, 50, ${(0.045 * pointer.strength).toFixed(3)})`);
          haloGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
        }
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(ax, ay, haloR, 0, Math.PI * 2);
        ctx.fill();
      }

      const cursorR = lerp(4, config.cursorRadius, pointer.strength);

      if (pointer.strength > 0.02) {
        for (let i = 0; i < dots.length; i++) {
          const d = dots[i];
          if (d.energy < 0.22) continue;
          const stretch = Math.hypot(d.x - d.homeX, d.y - d.homeY);
          if (stretch < 2.2) continue;

          const anchorR = d.baseRadius * lerp(1.0, 0.55, clamp(stretch / config.maxPull, 0, 1));
          const maxBridge = (d.radius + anchorR) * 3.15;
          if (stretch < maxBridge) {
            const alpha = (dark ? 0.62 : 0.44) * clamp(d.energy * 1.15, 0, 1);
            const col =
              d.energy > 0.5
                ? mixRgb(midCol, hotCol, (d.energy - 0.5) / 0.5, alpha)
                : mixRgb(restCol, midCol, d.energy / 0.5, alpha);

            ctx.beginPath();
            ctx.arc(d.homeX, d.homeY, anchorR, 0, Math.PI * 2);
            ctx.fillStyle = col;
            ctx.fill();

            drawMetaballBridge(
              ctx,
              d.homeX,
              d.homeY,
              anchorR,
              d.x,
              d.y,
              d.radius,
              maxBridge,
              col,
              0.46,
              2.2,
            );
          }
        }
      }

      if (pointer.strength > 0.05) {
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const idx = r * cols + c;
            const a = dots[idx];
            if (a.energy < 0.48) continue;

            const neighbors: number[] = [];
            if (c + 1 < cols) neighbors.push(idx + 1);
            if (r + 1 < rows) neighbors.push(idx + cols);
            if (c + 1 < cols && r + 1 < rows) neighbors.push(idx + cols + 1);
            if (c > 0 && r + 1 < rows) neighbors.push(idx + cols - 1);

            for (let n = 0; n < neighbors.length; n++) {
              const b = dots[neighbors[n]];
              const pairE = Math.min(a.energy, b.energy);
              if (pairE < 0.48) continue;
              const maxBridge = (a.radius + b.radius) * 2.35;
              const dist = Math.hypot(b.x - a.x, b.y - a.y);
              if (dist < maxBridge) {
                const heat = clamp((a.energy + b.energy) * 0.55, 0, 1);
                const alpha = (dark ? 0.66 : 0.46) * pairE;
                const col =
                  heat > 0.48
                    ? mixRgb(midCol, hotCol, (heat - 0.48) / 0.52, alpha)
                    : mixRgb(restCol, midCol, heat / 0.48, alpha);
                drawMetaballBridge(ctx, a.x, a.y, a.radius, b.x, b.y, b.radius, maxBridge, col, 0.5, 2.4);
              }
            }
          }
        }
      }

      if (pointer.strength > 0.05) {
        for (let i = 0; i < dots.length; i++) {
          const d = dots[i];
          if (d.energy < 0.42) continue;
          const maxBridge = (d.radius + cursorR) * 2.55;
          const dist = Math.hypot(ax - d.x, ay - d.y);
          if (dist < maxBridge) {
            const grad = ctx.createLinearGradient(d.x, d.y, ax, ay);
            const alpha = (dark ? 0.72 : 0.48) * d.energy * pointer.strength;
            grad.addColorStop(0, mixRgb(midCol, hotCol, d.energy, alpha));
            grad.addColorStop(1, mixRgb(hotCol, hotCol, 1, alpha));
            drawMetaballBridge(ctx, d.x, d.y, d.radius, ax, ay, cursorR * 0.85, maxBridge, grad, 0.52, 2.4);
          }
        }
      }

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        const e = d.energy;
        const baseAlpha = dark ? 0.22 : 0.17;
        const maxAlpha = dark ? 0.88 : 0.66;
        const alpha = lerp(baseAlpha, maxAlpha, e);
        const col =
          e > 0.48
            ? mixRgb(midCol, hotCol, (e - 0.48) / 0.52, alpha)
            : mixRgb(restCol, midCol, e / 0.48, alpha);

        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();

        if (e > 0.52 && d.radius > 4.2) {
          ctx.beginPath();
          ctx.arc(d.x - d.radius * 0.26, d.y - d.radius * 0.26, d.radius * 0.26, 0, Math.PI * 2);
          ctx.fillStyle = dark ? "rgba(255, 251, 232, 0.55)" : "rgba(255, 255, 255, 0.72)";
          ctx.fill();
        }
      }

      if (pointer.strength > 0.05) {
        ctx.beginPath();
        ctx.arc(ax, ay, cursorR * 0.78, 0, Math.PI * 2);
        ctx.fillStyle = dark
          ? `rgba(252, 172, 9, ${(0.58 * pointer.strength).toFixed(3)})`
          : `rgba(220, 128, 6, ${(0.42 * pointer.strength).toFixed(3)})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(ax - cursorR * 0.22, ay - cursorR * 0.22, cursorR * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 252, 235, ${(0.6 * pointer.strength).toFixed(3)})`;
        ctx.fill();
      }
    };

    const startLoop = () => {
      if (reducedMotion || running || !visible || document.hidden) return;
      running = true;
      lastTime = 0;
      rafId = window.requestAnimationFrame(frame);
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      running = false;
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        refreshRect();
        startLoop();
      }
    };

    const ro = new ResizeObserver(() => {
      buildGrid();
      if (reducedMotion) drawStatic();
    });
    ro.observe(canvas);

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible) {
          refreshRect();
          startLoop();
        } else {
          pointer.active = false;
          stopLoop();
        }
      },
      { threshold: 0.01 },
    );
    io.observe(canvas);

    if (!reducedMotion) {
      document.addEventListener("visibilitychange", onVisibilityChange);
      if (!isTouchDevice) {
        window.addEventListener("pointermove", onPointerMove, { passive: true });
        window.addEventListener("pointerleave", onPointerLeave, { passive: true });
        window.addEventListener("scroll", refreshRect, { passive: true });
      }
      startLoop();
    }

    return () => {
      drawStaticRef.current = null;
      stopLoop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("scroll", refreshRect);
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
}
