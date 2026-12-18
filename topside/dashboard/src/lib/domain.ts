// Pure helpers. No browser APIs here so they can be unit tested.

import type { SetpointNudge } from "@/contracts";

export const ZERO_NUDGE: SetpointNudge = { surge: 0, heave_rate: 0, yaw_rate: 0 };

export function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

/** COTS per hectare (MS 6.6 step 7). */
export function densityPerHa(count: number, areaM2: number): number | null {
  if (areaM2 <= 0) return null;
  return (count * 10000) / areaM2;
}

export type OutbreakView = {
  status: "insufficient_area" | "below_threshold" | "flag";
  density: number | null;
  areaProgress: number; // 0 to 1 toward the minimum area
  aboveUpper: boolean;
};

/** Outbreak decision table (Handoff 6.6 step 8). */
export function outbreakStatus(
  count: number,
  areaM2: number,
  minAreaM2: number,
  thresholdPerHa: number,
  upperPerHa: number,
): OutbreakView {
  const density = densityPerHa(count, areaM2);
  const areaProgress = minAreaM2 > 0 ? clamp(areaM2 / minAreaM2, 0, 1) : 1;
  if (areaM2 < minAreaM2) return { status: "insufficient_area", density, areaProgress, aboveUpper: false };
  const d = density ?? 0;
  return {
    status: d >= thresholdPerHa ? "flag" : "below_threshold",
    density,
    areaProgress,
    aboveUpper: d >= upperPerHa,
  };
}

const EARTH_R = 6371008.8;

/** Point at distance (m) along a compass heading (deg) from a start point. */
export function destinationPoint(lat: number, lon: number, headingDeg: number, distM: number) {
  const d = distM / EARTH_R;
  const th = (headingDeg * Math.PI) / 180;
  const p1 = (lat * Math.PI) / 180;
  const l1 = (lon * Math.PI) / 180;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(th));
  const l2 = l1 + Math.atan2(Math.sin(th) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return { lat: (p2 * 180) / Math.PI, lon: (((l2 * 180) / Math.PI + 540) % 360) - 180 };
}

export function wrapHeading(deg: number) {
  return ((deg % 360) + 360) % 360;
}

/** Format a number or show "--" when there is no valid value. */
/** Fixed decimals, or dashes in the same shape when there is no valid value ("--.--"). */
export function fmt(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return digits > 0 ? `--.${"-".repeat(digits)}` : "--";
  return v.toFixed(digits);
}

export function perCell(voltage: number, cells: number) {
  return voltage / cells;
}

export function compassPoint(deg: number) {
  const pts = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return pts[Math.round(wrapHeading(deg) / 45) % 8];
}

export function formatDuration(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min ${s % 60} s` : `${s} s`;
}

/** Mode names are written as words, not shouted: Stabilize, Transect, Surface, Safe. */
export function modeName(mode: string | null | undefined): string {
  if (!mode) return "--";
  return mode.charAt(0) + mode.slice(1).toLowerCase();
}
