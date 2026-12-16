"use client";

import { useEffect, useRef } from "react";
import { BACKDROP_FPS, prefersReducedMotion } from "@/lib/motion";

type Particle = { x: number; y: number; r: number; vx: number; vy: number; a: number };

/**
 * Simulated camera for mock mode (THEME.md 6): blue-green water seen at the
 * 45 degree reef angle, with light fog, a vignette and drifting particles, so
 * the detection overlay can be tested. Labeled "Simulated camera".
 */
export function SimCamera() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let W = 0;
    let H = 0;
    let bg: HTMLCanvasElement | null = null;

    const paintBackground = () => {
      // Water, reef and fog do not move, so they are painted once per size.
      bg = document.createElement("canvas");
      bg.width = W;
      bg.height = H;
      const b = bg.getContext("2d")!;
      const water = b.createLinearGradient(0, 0, 0, H);
      water.addColorStop(0, "#1d6f86"); // brighter water toward the surface
      water.addColorStop(0.45, "#145a6a");
      water.addColorStop(0.75, "#1f4f4a"); // reef in the lower part of the frame
      water.addColorStop(1, "#2c4636");
      b.fillStyle = water;
      b.fillRect(0, 0, W, H);
      // Soft reef shapes along the bottom.
      for (let i = 0; i < 14; i++) {
        const x = ((i * 0.618) % 1) * W;
        const y = H * (0.72 + ((i * 0.37) % 1) * 0.28);
        const r = H * (0.06 + ((i * 0.29) % 1) * 0.09);
        const g = b.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, i % 3 === 0 ? "rgba(120, 110, 80, 0.45)" : "rgba(40, 80, 60, 0.5)");
        g.addColorStop(1, "rgba(40, 80, 60, 0)");
        b.fillStyle = g;
        b.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // Light fog.
      const fog = b.createRadialGradient(W * 0.5, H * 0.35, 0, W * 0.5, H * 0.35, W * 0.7);
      fog.addColorStop(0, "rgba(170, 220, 225, 0.22)");
      fog.addColorStop(1, "rgba(170, 220, 225, 0)");
      b.fillStyle = fog;
      b.fillRect(0, 0, W, H);
      // Vignette.
      const v = b.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      v.addColorStop(0, "rgba(1, 11, 22, 0)");
      v.addColorStop(1, "rgba(1, 11, 22, 0.75)");
      b.fillStyle = v;
      b.fillRect(0, 0, W, H);
    };

    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, Math.round(canvas.clientWidth * dpr));
      H = Math.max(1, Math.round(canvas.clientHeight * dpr));
      canvas.width = W;
      canvas.height = H;
      paintBackground();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);

    const particles: Particle[] = Array.from({ length: 70 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.8,
      vx: (Math.random() - 0.5) * 0.01,
      vy: 0.004 + Math.random() * 0.012, // marine snow sinks slowly
      a: 0.25 + Math.random() * 0.45,
    }));

    let last = performance.now();
    let lastDraw = 0;
    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - lastDraw < 1000 / BACKDROP_FPS) return;
      lastDraw = now;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const still = prefersReducedMotion();
      if (bg) ctx.drawImage(bg, 0, 0);
      const k = W / 640;
      for (const p of particles) {
        if (!still) {
          p.x = (p.x + p.vx * dt + 1) % 1;
          p.y = (p.y + p.vy * dt) % 1;
        }
        ctx.beginPath();
        ctx.arc(p.x * W, p.y * H, p.r * k, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(220, 240, 235, ${p.a})`;
        ctx.fill();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <>
      <canvas ref={ref} className="absolute inset-0 size-full" aria-hidden />
      <span className="absolute bottom-2 left-2 rounded-[var(--radius-tag)] bg-deep/80 px-2 py-0.5 text-[13px] font-semibold text-ink">Simulated camera</span>
    </>
  );
}
