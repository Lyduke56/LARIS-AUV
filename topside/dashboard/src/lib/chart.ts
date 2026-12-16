// Geometry for the nautical-chart map: local metres around a point, the
// widening error band of the dead-reckoned track (MS 1.5.5), and tick marks
// along the planned transect.

import { markSvg } from "./mark";

export type LatLon = [number, number];

export function localFrame(lat0: number, lon0: number) {
  const mLat = 111320;
  const mLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
  return {
    toM: ([lat, lon]: LatLon): [number, number] => [(lon - lon0) * mLon, (lat - lat0) * mLat],
    toLL: ([x, y]: [number, number]): LatLon => [lat0 + y / mLat, lon0 + x / mLon],
  };
}

/**
 * Band around the estimated track whose half-width grows with distance
 * travelled: base + perM x distance. Returns a closed polygon (left side out,
 * right side back).
 */
export function errorBand(track: LatLon[], baseM: number, perM: number): LatLon[] {
  if (track.length < 2) return [];
  const f = localFrame(track[0][0], track[0][1]);
  const pts = track.map(f.toM);
  const leftSide: LatLon[] = [];
  const rightSide: LatLon[] = [];
  let dist = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) dist += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const w = baseM + perM * dist;
    leftSide.push(f.toLL([pts[i][0] + nx * w, pts[i][1] + ny * w]));
    rightSide.push(f.toLL([pts[i][0] - nx * w, pts[i][1] - ny * w]));
  }
  return [...leftSide, ...rightSide.reverse()];
}

/** Short ticks across a straight line, every `every` metres. */
export function ticksAlong(start: LatLon, headingDeg: number, lengthM: number, every: number, halfM = 0.6): LatLon[][] {
  const f = localFrame(start[0], start[1]);
  const h = (headingDeg * Math.PI) / 180;
  const ux = Math.sin(h);
  const uy = Math.cos(h);
  const out: LatLon[][] = [];
  for (let m = 0; m <= lengthM + 1e-6; m += every) {
    const cx = ux * m;
    const cy = uy * m;
    out.push([f.toLL([cx - uy * halfM, cy + ux * halfM]), f.toLL([cx + uy * halfM, cy - ux * halfM])]);
  }
  return out;
}

/** Point `dist` metres from `p` along `headingDeg`. */
export function offset(p: LatLon, headingDeg: number, dist: number): LatLon {
  const f = localFrame(p[0], p[1]);
  const h = (headingDeg * Math.PI) / 180;
  return f.toLL([Math.sin(h) * dist, Math.cos(h) * dist]);
}

// Chart symbols as HTML for Leaflet divIcons, on the dark map. Symbols get a
// dark edge in the page color so they separate from the track lines.

/** Chart position symbol: a small circle with a center dot. */
export const POSITION_SYMBOL = `<svg width="22" height="22" viewBox="0 0 22 22" style="display:block"><circle cx="11" cy="11" r="8" style="fill:var(--panel);stroke:var(--foreground)" stroke-width="2"/><circle cx="11" cy="11" r="2.5" style="fill:var(--foreground)"/></svg>`;

/** Boat: a simple hull outline. */
export const BOAT_SYMBOL = `<svg width="26" height="16" viewBox="0 0 26 16" style="display:block"><path d="M1 4 H25 L20 14 H6 Z" style="fill:var(--panel);stroke:var(--foreground)" stroke-width="2" stroke-linejoin="round"/></svg>`;

/** LARIS: the badge. */
export function vehicleSymbol() {
  return markSvg(34);
}

/** COTS: filled triangle in the class color. Found by the SAHI recheck: a light dashed edge. */
export function cotsSymbol(color: string, dashed = false) {
  return `<svg width="18" height="16" viewBox="0 0 18 16" style="display:block"><path d="M9 1 L17 15 H1 Z" fill="${color}" style="stroke:${dashed ? "var(--foreground)" : "var(--deep)"}" stroke-width="1.5" ${dashed ? 'stroke-dasharray="2 2"' : ""}/></svg>`;
}

/** Debris: hollow square in the class color. */
export function debrisSymbol(color: string) {
  return `<svg width="14" height="14" viewBox="0 0 14 14" style="display:block"><rect x="2" y="2" width="10" height="10" fill="none" stroke="${color}" stroke-width="2.5"/></svg>`;
}
