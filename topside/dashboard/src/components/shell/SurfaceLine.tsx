"use client";

import { useEffect, useRef } from "react";
import { BACKDROP_FPS, type BackdropState } from "@/lib/motion";
import { TOKENS } from "@/lib/theme";

const HEIGHT = 26; // px of canvas hanging below the header
const MID = 7; // px from the top: the resting water line
const AMP = 4; // px

/**
 * The water surface along the bottom of the header (THEME.md 10.2). The
 * header's navy flows down into the wave, so the header has no flat edge:
 * its bottom is the moving surface. A bright 2.5 px line marks the surface,
 * a fainter second line ripples just under it, and a little light enters the
 * water below. Two summed sine waves per line with different wavelengths and
 * speeds, so it never visibly repeats.
 *
 * It moves only while telemetry is arriving: with no data for 3 s it eases
 * flat over 1 s and turns dashed, alongside the amber "No data" banner. When
 * data returns it ripples back in.
 */
export function SurfaceLine({ state }: { state: BackdropState }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let dpr = 1;
    let W = 0;
    const fit = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = canvas.clientWidth;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(HEIGHT * dpr);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);

    let amp = 0;
    let phase = 0;
    let last = performance.now();
    let lastDraw = 0;
    let raf = 0;
    let drawnStill = "";

    const surface = (x: number) =>
      MID + amp * (0.6 * Math.sin((x / 190) * Math.PI * 2 - phase) + 0.4 * Math.sin((x / 67) * Math.PI * 2 + phase * 1.7));
    const ripple = (x: number) =>
      MID + 6 + amp * 0.6 * (0.55 * Math.sin((x / 131) * Math.PI * 2 + phase * 1.3 + 1) + 0.45 * Math.sin((x / 47) * Math.PI * 2 - phase * 2.1));

    const trace = (f: (x: number) => number) => {
      ctx.beginPath();
      for (let x = 0; x <= W + 4; x += 4) {
        if (x === 0) ctx.moveTo(x, f(x));
        else ctx.lineTo(x, f(x));
      }
    };

    const draw = (dashed: boolean) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, HEIGHT);

      // Light entering the water just under the surface.
      ctx.beginPath();
      for (let x = 0; x <= W + 4; x += 4) ctx.lineTo(x, surface(x));
      ctx.lineTo(W + 4, HEIGHT);
      ctx.lineTo(0, HEIGHT);
      ctx.closePath();
      const glow = ctx.createLinearGradient(0, MID, 0, HEIGHT);
      glow.addColorStop(0, "rgba(125, 211, 252, 0.16)");
      glow.addColorStop(1, "rgba(125, 211, 252, 0)");
      ctx.fillStyle = glow;
      ctx.fill();

      // The header's navy, down to the surface: no flat edge anywhere.
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let x = 0; x <= W + 4; x += 4) ctx.lineTo(x, surface(x));
      ctx.lineTo(W + 4, 0);
      ctx.closePath();
      ctx.fillStyle = TOKENS.deep;
      ctx.fill();

      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.setLineDash(dashed ? [8, 6] : []);
      // Second, fainter ripple under the surface.
      trace(ripple);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(125, 211, 252, 0.35)";
      ctx.stroke();
      // The surface line.
      trace(surface);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = TOKENS.signal;
      ctx.globalAlpha = 0.9;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - lastDraw < 1000 / BACKDROP_FPS) return;
      lastDraw = now;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const moving = s.live && !s.calm && !s.reduced;
      const dashed = !s.live;
      const target = moving ? AMP : 0;
      if (s.reduced) amp = 0;
      else amp += Math.sign(target - amp) * Math.min(Math.abs(target - amp), AMP * dt); // 1 s ease
      if (!s.frozen && amp > 0) phase += dt * 1.5;
      // Once flat and still, redraw only when the look changes.
      const key = `${amp.toFixed(3)}|${dashed}|${W}`;
      if (amp === 0 && key === drawnStill) return;
      drawnStill = amp === 0 ? key : "";
      draw(dashed);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      id="surface-line"
      data-mid={MID}
      ref={ref}
      className="pointer-events-none absolute top-full left-0 block w-full"
      style={{ height: HEIGHT }}
      aria-hidden
    />
  );
}
