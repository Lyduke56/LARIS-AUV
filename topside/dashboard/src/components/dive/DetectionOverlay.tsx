"use client";

import { useEffect, useRef } from "react";
import type { Detection } from "@/contracts";
import { detectionsAt } from "@/lib/detectionBuffer";
import { easeSettle, prefersReducedMotion } from "@/lib/motion";
import { CLASS_STYLE } from "@/lib/palette";
import { TOKENS } from "@/lib/theme";
import { useCanvasSize } from "./useCanvasSize";

type Box = [number, number, number, number]; // xc, yc, w, h (0..1)

type Track = {
  d: Detection;
  from: Box;
  to: Box;
  movedAt: number; // ms
  lostAt: number | null; // ms
};

type Ring = { box: Box; born: number };

const SLIDE_MS = 80; // a tracked box slides to its new position, linear
const FADE_MS = 300; // a lost track fades out instead of blinking off
const RING_MS = 600; // new COTS: one ring widens 12 px and fades
const RING_GROW_PX = 12;

function lerpBox(a: Box, b: Box, k: number): Box {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
}

/**
 * Detection boxes over the video (THEME.md 5 and 10.3), drawn every animation
 * frame from the detection buffer delayed by the measured video latency.
 * Every box carries a text tag (class and confidence) and debris boxes are
 * dashed, so class is never shown by color alone. New boxes appear at once:
 * latency matters more than polish.
 */
export function DetectionOverlay({ delayMs }: { delayMs: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useCanvasSize(ref);
  const delayRef = useRef(delayMs);
  useEffect(() => {
    delayRef.current = delayMs;
  }, [delayMs]);

  useEffect(() => {
    let raf = 0;
    const tracks = new Map<number, Track>();
    const seenCots = new Set<number>();
    const rings: Ring[] = [];
    let lastFrame = -1;
    let untracked: Detection[] = [];

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const canvas = ref.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      const now = performance.now();
      const reduced = prefersReducedMotion();
      const entry = detectionsAt(delayRef.current);

      // Update tracks when a new detection set arrives.
      const frameId = entry?.frameId ?? -1;
      if (frameId !== lastFrame) {
        lastFrame = frameId;
        const present = new Set<number>();
        untracked = [];
        for (const d of entry?.detections ?? []) {
          if (d.track_id == null) {
            untracked.push(d);
            continue;
          }
          present.add(d.track_id);
          const t = tracks.get(d.track_id);
          if (t && t.lostAt === null) {
            const k = reduced ? 1 : Math.min(1, (now - t.movedAt) / SLIDE_MS);
            tracks.set(d.track_id, { d, from: lerpBox(t.from, t.to, k), to: d.box, movedAt: now, lostAt: null });
          } else {
            tracks.set(d.track_id, { d, from: d.box, to: d.box, movedAt: now, lostAt: null });
          }
          if (d.label === "cots" && !seenCots.has(d.track_id)) {
            seenCots.add(d.track_id);
            if (!reduced) rings.push({ box: d.box, born: now });
          }
        }
        for (const [id, t] of tracks) if (!present.has(id) && t.lostAt === null) t.lostAt = now;
      }

      const W = canvas.width;
      const H = canvas.height;
      const k = W / 1000;
      const dpr = W / Math.max(1, canvas.clientWidth);
      ctx.clearRect(0, 0, W, H);
      ctx.font = `600 ${Math.max(13, 16 * k)}px ${TOKENS.sans}`;
      ctx.textBaseline = "middle";

      type Item = { d: Detection; box: Box; alpha: number };
      const items: Item[] = untracked.map((d) => ({ d, box: d.box, alpha: 1 }));
      for (const [id, t] of tracks) {
        let alpha = 1;
        if (t.lostAt !== null) {
          const f = (now - t.lostAt) / FADE_MS;
          if (reduced || f >= 1) {
            tracks.delete(id);
            continue;
          }
          alpha = 1 - f;
        }
        const s = reduced ? 1 : Math.min(1, (now - t.movedAt) / SLIDE_MS);
        items.push({ d: t.d, box: lerpBox(t.from, t.to, s), alpha });
      }

      // New COTS rings.
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        const p = (now - r.born) / RING_MS;
        if (p >= 1) {
          rings.splice(i, 1);
          continue;
        }
        const grow = RING_GROW_PX * dpr * easeSettle(p);
        const [xc, yc, w, h] = r.box;
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = CLASS_STYLE.cots.color;
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        ctx.roundRect((xc - w / 2) * W - grow, (yc - h / 2) * H - grow, w * W + grow * 2, h * H + grow * 2, 4 * k + grow);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Live boxes before fading ones; higher confidence first gets the best tag spots.
      items.sort((a, b) => (a.alpha === 1) === (b.alpha === 1) ? b.d.confidence - a.d.confidence : a.alpha === 1 ? -1 : 1);
      const placed: Rect[] = [];
      for (const { d, box, alpha } of items) {
        const style = CLASS_STYLE[d.label];
        const [xc, yc, w, h] = box;
        const x = (xc - w / 2) * W;
        const y = (yc - h / 2) * H;
        const bw = w * W;
        const bh = h * H;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = Math.max(style.width, style.width * 1.2 * k);
        ctx.strokeStyle = style.color;
        ctx.setLineDash(style.dashed ? [9 * k, 6 * k] : []);
        ctx.beginPath();
        ctx.roundRect(x, y, bw, bh, 4 * k);
        ctx.stroke();
        ctx.setLineDash([]);

        // Tag: dark navy, a 4 px stripe in the class color, light text.
        const text = `${style.short} ${Math.round(d.confidence * 100)}%`;
        const tw = ctx.measureText(text).width;
        const lh = Math.max(22, 26 * k);
        const stripe = Math.max(4, 4 * k);
        const lw = tw + stripe + 14 * k;
        const lx = Math.max(0, Math.min(W - lw, x));
        // Above the box, then below, then inside its top edge; at each height,
        // slide along the box past tags already placed.
        const ys = [y - lh - 3, y + bh + 3, y + 3].map((cy) => Math.max(0, Math.min(H - lh, cy)));
        const xs = [lx, ...placed.flatMap((p) => [p.x + p.w + 3, p.x - lw - 3])]
          .map((cx) => Math.max(0, Math.min(W - lw, cx)))
          .filter((cx) => cx + lw >= x && cx <= x + bw) // the tag must still sit over its box
          .sort((a, b) => Math.abs(a - lx) - Math.abs(b - lx));
        let spot: Rect | null = null;
        for (const cy of ys) {
          for (const cx of xs) {
            const r = { x: cx, y: cy, w: lw, h: lh };
            if (!placed.some((p) => overlaps(p, r))) {
              spot = r;
              break;
            }
          }
          if (spot) break;
        }
        // A fading box with no free spot leaves without its tag rather than cover a live one.
        if (!spot && alpha < 1) continue;
        spot ??= { x: lx, y: ys[0], w: lw, h: lh };
        const ly = spot.y;
        const tagX = spot.x;
        placed.push(spot);
        ctx.fillStyle = TOKENS.tagFill;
        ctx.beginPath();
        ctx.roundRect(tagX, ly, lw, lh, 4 * k);
        ctx.fill();
        ctx.fillStyle = style.color;
        ctx.fillRect(tagX, ly, stripe, lh);
        ctx.fillStyle = TOKENS.ink;
        ctx.fillText(text, tagX + stripe + 7 * k, ly + lh / 2 + 1);
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} className="pointer-events-none absolute inset-0 size-full" aria-hidden />;
}

type Rect = { x: number; y: number; w: number; h: number };

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
