"use client";

import { useEffect, useRef, useState } from "react";
import type { Label } from "@/contracts";
import { drawMark } from "@/lib/mark";
import { BLEACH_RAMP, bleachBin, CLASS_STYLE, NO_CORAL_COLOR, STATUS } from "@/lib/palette";
import { themeTokens, type ThemeTokens } from "@/lib/theme";

// The transect profile (THEME.md section 7): a side view along the tape,
// drawn the way an echosounder draws the seabed. Height is exaggerated and
// the corner says by how much.

export type ProfileSample = { along: number; depth: number | null; reef: number | null };
export type ProfileMark = { along: number; label: Label };
export type ProfileCell = { start: number; end: number; share?: number | null; passed?: number };

export type TransectProfileProps = {
  lengthM: number; // set transect length: the end bar
  segmentM: number; // tape markers and segment cells
  samples: ProfileSample[];
  vehicle?: { along: number; depth: number } | null;
  lookAheadM?: number; // reef drawn as measured ahead of the vehicle
  floorWarning?: boolean; // vehicle inside the standoff floor band
  marks: ProfileMark[];
  cells: ProfileCell[];
  mode: "live" | "report";
  height?: number;
  ariaLabel: string;
};

const FLOOR_LOW = 1.0; // standoff floor band, metres above the reef
const FLOOR_HIGH = 1.1;

export function TransectProfile(props: TransectProfileProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const height = props.height ?? 260;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, width, height, props, themeTokens());
  });

  return (
    <div ref={wrapRef} className="w-full">
      <canvas ref={canvasRef} role="img" aria-label={props.ariaLabel} style={{ width: "100%", height, display: "block" }} />
    </div>
  );
}

function draw(ctx: CanvasRenderingContext2D, W: number, H: number, p: TransectProfileProps, tk: ThemeTokens) {
  ctx.clearRect(0, 0, W, H);

  // Layout, top to bottom: profile plot, detection lane, segment cells, tape.
  const left = 60;
  const right = 20;
  const top = 10;
  const tapeH = 34;
  const cellH = 26;
  const laneH = 22;
  const plotBottom = H - tapeH - cellH - laneH - 6;
  const laneY = plotBottom + 4;
  const cellY = laneY + laneH + 2;
  const tapeY = cellY + cellH + 4;

  // Horizontal: metres along the tape.
  const maxAlong = Math.max(p.lengthM, ...p.samples.map((s) => s.along), p.vehicle?.along ?? 0);
  const spanX = Math.max(5, maxAlong) * 1.02;
  const x = (m: number) => left + (m / spanX) * (W - left - right);
  const pxPerMx = (W - left - right) / spanX;

  // Vertical: depth, increasing downward. Fit the reef, the floor band and
  // the vehicle as it is now (the descent from the surface is not drawn), so
  // the reef shape gets as much height as possible.
  const depths: number[] = [];
  for (const s of p.samples) if (s.reef != null) depths.push(s.reef, s.reef - FLOOR_HIGH);
  if (p.vehicle) depths.push(p.vehicle.depth);
  let dMin = depths.length ? Math.min(...depths) : 0;
  let dMax = depths.length ? Math.max(...depths) : 8;
  const MIN_SPAN = 2;
  if (dMax - dMin < MIN_SPAN) {
    const mid = (dMax + dMin) / 2;
    dMin = mid - MIN_SPAN / 2;
    dMax = mid + MIN_SPAN / 2;
  }
  dMin = Math.max(0, Math.floor((dMin - 0.25) * 4) / 4);
  dMax = Math.ceil((dMax + 0.25) * 4) / 4;
  const y = (d: number) => top + ((d - dMin) / (dMax - dMin)) * (plotBottom - top);
  const pxPerMy = (plotBottom - top) / (dMax - dMin);

  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Depth scale on the left.
  ctx.font = `13px ${tk.sans}`;
  ctx.fillStyle = tk.ink2;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const span = dMax - dMin;
  const step = span > 6 ? 2 : span > 3 ? 1 : 0.5;
  for (let d = Math.ceil(dMin / step) * step; d <= dMax + 1e-6; d += step) {
    ctx.fillText(`${Number.isInteger(d) ? d : d.toFixed(1)} m`, left - 8, y(d));
    ctx.strokeStyle = tk.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left - 4, Math.round(y(d)) + 0.5);
    ctx.lineTo(left, Math.round(y(d)) + 0.5);
    ctx.stroke();
  }
  ctx.strokeStyle = tk.rule;
  ctx.beginPath();
  ctx.moveTo(left + 0.5, top);
  ctx.lineTo(left + 0.5, plotBottom);
  ctx.stroke();

  // Reef points, in order along the tape.
  const reef = p.samples.filter((s) => s.reef != null).sort((a, b) => a.along - b.along) as { along: number; reef: number }[];

  // Standoff floor band: hatched, 1.00 to 1.10 m above the reef.
  if (reef.length > 1) {
    const band = new Path2D();
    band.moveTo(x(reef[0].along), y(reef[0].reef - FLOOR_HIGH));
    for (const r of reef) band.lineTo(x(r.along), y(r.reef - FLOOR_HIGH));
    for (let i = reef.length - 1; i >= 0; i--) band.lineTo(x(reef[i].along), y(reef[i].reef - FLOOR_LOW));
    band.closePath();
    ctx.save();
    ctx.clip(band);
    ctx.strokeStyle = p.floorWarning ? STATUS.serious : tk.ink2;
    ctx.lineWidth = p.floorWarning ? 2 : 1;
    for (let hx = left - (plotBottom - top); hx < W; hx += 6) {
      ctx.beginPath();
      ctx.moveTo(hx, plotBottom);
      ctx.lineTo(hx + (plotBottom - top), top);
      ctx.stroke();
    }
    ctx.restore();
    if (p.floorWarning) {
      ctx.strokeStyle = STATUS.serious;
      ctx.lineWidth = 2;
      ctx.stroke(band);
    }
  }

  // Reef profile: logged behind the vehicle (solid), measured ahead (dashed).
  if (reef.length > 0) {
    ctx.strokeStyle = tk.ink;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([]);
    ctx.beginPath();
    reef.forEach((r, i) => (i === 0 ? ctx.moveTo(x(r.along), y(r.reef)) : ctx.lineTo(x(r.along), y(r.reef))));
    ctx.stroke();
    if (p.vehicle && p.lookAheadM) {
      const last = reef[reef.length - 1];
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(x(last.along), y(last.reef));
      ctx.lineTo(x(Math.min(spanX, last.along + p.lookAheadM)), y(last.reef));
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // End point: a short vertical ink bar at the set transect length.
  ctx.fillStyle = tk.ink;
  ctx.fillRect(Math.round(x(p.lengthM)) - 1.5, tapeY - 26, 3, 30);
  ctx.font = `600 13px ${tk.sans}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText("End", Math.round(x(p.lengthM)) - 6, tapeY - 14);

  // Detections in a lane under the profile.
  for (const m of p.marks) {
    const cx = x(m.along);
    const cy = laneY + laneH / 2;
    const st = CLASS_STYLE[m.label];
    const color = st.color;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    if (st.mark === "triangle") {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 7);
      ctx.lineTo(cx + 7, cy + 6);
      ctx.lineTo(cx - 7, cy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = tk.panel;
      ctx.stroke();
    } else if (st.mark === "square") {
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 5, cy - 5, 10, 10);
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Segment cells: live, outlined and filled as the vehicle passes;
  // after the dive, the bleaching heatmap with hatching for no coral.
  ctx.font = `13px ${tk.sans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  p.cells.forEach((c, i) => {
    const x0 = Math.round(x(c.start)) + 1;
    const x1 = Math.round(x(c.end)) - 1;
    const w = Math.max(1, x1 - x0);
    if (p.mode === "report") {
      const bin = bleachBin(c.share);
      if (bin === null) {
        ctx.fillStyle = tk.panel;
        ctx.fillRect(x0, cellY, w, cellH);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, cellY, w, cellH);
        ctx.clip();
        ctx.strokeStyle = NO_CORAL_COLOR;
        ctx.lineWidth = 2;
        for (let hx = x0 - cellH; hx < x1; hx += 6) {
          ctx.beginPath();
          ctx.moveTo(hx, cellY + cellH);
          ctx.lineTo(hx + cellH, cellY);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        ctx.fillStyle = BLEACH_RAMP[bin];
        ctx.fillRect(x0, cellY, w, cellH);
      }
    } else if (c.passed) {
      ctx.fillStyle = tk.rule;
      ctx.fillRect(x0, cellY, w * Math.min(1, c.passed), cellH);
    }
    ctx.strokeStyle = tk.ruleStrong;
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 0.5, cellY + 0.5, w - 1, cellH - 1);
    if (w > 34) {
      const share = p.mode === "report" ? c.share : null;
      const bin = bleachBin(share);
      ctx.fillStyle = bin !== null && bin <= 1 ? "#ffffff" : p.mode === "report" ? tk.deep : tk.ink2;
      if (p.mode === "report" && bin === null) ctx.fillStyle = tk.ink;
      ctx.fillText(w > 80 ? `seg ${i + 1}` : String(i + 1), x0 + w / 2, cellY + cellH / 2 + 1);
    }
  });

  // Tape: ink rule with a tick every metre and a numbered marker every segment.
  ctx.strokeStyle = tk.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x(0), tapeY + 0.5);
  ctx.lineTo(x(spanX / 1.02), tapeY + 0.5);
  ctx.stroke();
  ctx.font = `13px ${tk.sans}`;
  ctx.textBaseline = "top";
  ctx.fillStyle = tk.ink;
  const lastMarker = Math.floor(spanX / 1.02 / p.segmentM) * p.segmentM;
  for (let m = 0; m <= spanX / 1.02 + 1e-6; m += 1) {
    const major = Math.abs(m / p.segmentM - Math.round(m / p.segmentM)) < 1e-6;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(x(m)) + 0.5, tapeY);
    ctx.lineTo(Math.round(x(m)) + 0.5, tapeY + (major ? 9 : 4));
    ctx.stroke();
    if (major && pxPerMx * p.segmentM > 26) {
      ctx.textAlign = m === 0 ? "left" : "center";
      const isLast = m === lastMarker;
      ctx.fillText(m === 0 || isLast ? `${m} m` : String(m), x(m), tapeY + 12);
    }
  }

  // Vehicle: the bow-view mark at its along-track position and depth.
  if (p.vehicle) {
    drawMark(ctx, x(p.vehicle.along), y(p.vehicle.depth), 34);
  }

  // Vertical exaggeration, said in the corner.
  const exag = pxPerMy / pxPerMx;
  ctx.font = `13px ${tk.sans}`;
  ctx.fillStyle = tk.ink2;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText(`Vertical scale ${exag >= 10 ? Math.round(exag) : exag.toFixed(1)} x`, W - right, top);

  if (p.samples.length === 0 && p.mode === "live") {
    ctx.font = `16px ${tk.sans}`;
    ctx.fillStyle = tk.ink2;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("The profile draws here once the dive starts.", (left + W - right) / 2, (top + plotBottom) / 2);
  }
}

/** Key for the profile strip, in HTML so it reads as text. */
export function ProfileKey({ mode }: { mode: "live" | "report" }) {
  const c = (l: Label) => CLASS_STYLE[l].color;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-ink-2" aria-label="Profile key">
      <span className="flex items-center gap-1.5">
        <svg width="20" height="12" aria-hidden>
          <circle cx="5" cy="6" r="3.5" fill={c("healthy_coral")} />
          <circle cx="15" cy="6" r="3.5" fill={c("bleached_coral")} />
        </svg>
        Coral (healthy, bleached)
      </span>
      <span className="flex items-center gap-1.5">
        <svg width="14" height="14" aria-hidden>
          <path d="M7 1 L13 12 L1 12 Z" fill={c("cots")} />
        </svg>
        COTS
      </span>
      <span className="flex items-center gap-1.5">
        <svg width="14" height="14" aria-hidden>
          <rect x="2" y="2" width="10" height="10" fill="none" stroke={c("marine_debris")} strokeWidth="2" />
        </svg>
        Debris
      </span>
      <span className="flex items-center gap-1.5">
        <span className="hatch inline-block h-3 w-6 border border-ink-2" aria-hidden />
        1.00 to 1.10 m above reef (standoff floor)
      </span>
      {mode === "live" && (
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-6 border border-white/30 bg-rule" aria-hidden />
          Segment passed
        </span>
      )}
      <span className="flex items-center gap-1.5">
        <svg width="24" height="10" aria-hidden>
          <line x1="1" x2="23" y1="5" y2="5" stroke="var(--ink)" strokeWidth="2.5" strokeDasharray="5 4" />
        </svg>
        Reef ahead, as measured
      </span>
    </div>
  );
}
