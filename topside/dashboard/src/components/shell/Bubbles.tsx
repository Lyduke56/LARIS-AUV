"use client";

import { useEffect, useRef } from "react";
import { BACKDROP_FPS, type BackdropState } from "@/lib/motion";

// Bubbles (THEME.md 10.2). They leave three fixed seeps along the bottom of
// the page in short trains, behave by size as they do in water, grow as the
// pressure drops, and pop at the header's surface line. Panels are solid, so
// bubbles only show in the gutters.

const SEEPS = [0.11, 0.48, 0.87]; // fractions of the page width
const MAX_BUBBLES = 10;

type Bubble = {
  x0: number;
  born: number; // ms
  r0: number; // px
  riseS: number; // seconds to cross the screen
  wobbleAmp: number; // px
  wobblePeriodS: number;
  phase: number;
};

type Pop = { x: number; y: number; r: number; born: number };

type Seep = { nextTrainAt: number; queue: number[] }; // queue: launch times

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function makeBubble(x: number, born: number): Bubble {
  const large = Math.random() < 0.35;
  return large
    ? // Large bubbles rise faster and swing side to side in a wider zigzag.
      { x0: x + rand(-4, 4), born, r0: rand(7, 10), riseS: 16, wobbleAmp: rand(8, 12), wobblePeriodS: rand(1.4, 1.9), phase: rand(0, 6.28) }
    : // Small bubbles rise slowly, almost straight.
      { x0: x + rand(-4, 4), born, r0: rand(3, 5), riseS: 25, wobbleAmp: rand(0.8, 1.8), wobblePeriodS: rand(3, 4.5), phase: rand(0, 6.28) };
}

/** Zigzag rather than a pure sine: large bubbles tack from side to side. */
function zigzag(t: number) {
  const s = Math.sin(t);
  return Math.sign(s) * Math.pow(Math.abs(s), 0.6);
}

export function Bubbles({ state }: { state: BackdropState }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const on = !state.calm && !state.reduced;

  useEffect(() => {
    if (!on) return;
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let W = 0;
    let H = 0;
    let dpr = 1;
    const fit = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    };
    fit();
    window.addEventListener("resize", fit);

    const bubbles: Bubble[] = [];
    const pops: Pop[] = [];
    const start = performance.now();
    const seeps: Seep[] = SEEPS.map(() => ({ nextTrainAt: start + rand(800, 6000), queue: [] }));
    let lastDraw = 0;
    let raf = 0;

    const surfaceY = () => {
      const el = document.getElementById("surface-line");
      return el ? el.getBoundingClientRect().top + Number(el.dataset.mid ?? el.clientHeight / 2) : 0;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - lastDraw < 1000 / BACKDROP_FPS) return;
      lastDraw = now;
      const s = stateRef.current;

      // New trains: 2 to 4 bubbles a few hundred ms apart, then a 4 to 9 s pause.
      // No new bubbles while a critical alarm is unacknowledged.
      seeps.forEach((seep, i) => {
        if (!s.frozen && now >= seep.nextTrainAt) {
          const n = 2 + Math.floor(Math.random() * 3);
          let t = now;
          for (let k = 0; k < n; k++) {
            seep.queue.push(t);
            t += rand(220, 420);
          }
          seep.nextTrainAt = t + rand(4000, 9000);
        }
        while (seep.queue.length && seep.queue[0] <= now) {
          seep.queue.shift();
          if (!s.frozen && bubbles.length < MAX_BUBBLES) bubbles.push(makeBubble(SEEPS[i] * W, now));
        }
      });

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const top = surfaceY();

      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        const age = (now - b.born) / 1000;
        const p = age / b.riseS; // fraction of the screen climbed
        const r = b.r0 * (1 + 0.15 * Math.min(1, p)); // grows about 15% on the way up
        const y = H + b.r0 - p * (H + b.r0);
        const x = b.x0 + b.wobbleAmp * zigzag((age / b.wobblePeriodS) * Math.PI * 2 + b.phase);
        if (y - r <= top) {
          pops.push({ x, y: top, r, born: now });
          bubbles.splice(i, 1);
          continue;
        }
        // Thin ring with a small highlight at its upper left.
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(125, 211, 252, 0.5)";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x - r * 0.38, y - r * 0.38, Math.max(0.8, r * 0.22), 0, Math.PI * 2);
        ctx.fillStyle = "rgba(230, 246, 255, 0.55)";
        ctx.fill();
      }

      // Pop: a ring that widens and fades in 150 ms.
      for (let i = pops.length - 1; i >= 0; i--) {
        const pop = pops[i];
        const k = (now - pop.born) / 150;
        if (k >= 1) {
          pops.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(pop.x, pop.y, pop.r * (1 + 1.2 * k), 0, Math.PI * 2);
        ctx.lineWidth = 1;
        ctx.strokeStyle = `rgba(125, 211, 252, ${0.6 * (1 - k)})`;
        ctx.stroke();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [on]);

  if (!on) return null;
  return <canvas ref={ref} className="backdrop-layer size-full" aria-hidden />;
}
