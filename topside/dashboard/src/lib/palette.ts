import type { Label } from "@/contracts";

// Detection class colors (THEME.md section 5). Checked with a palette
// validator against the panel color #0b2540, color vision deficiency
// included. COTS and debris are the hardest pair for colorblind viewers, so
// every box carries a text label and debris boxes are dashed. Never drop
// the labels.
export const CLASS_STYLE: Record<
  Label,
  { color: string; name: string; short: string; dashed: boolean; width: number; mark: "dot" | "triangle" | "square" }
> = {
  healthy_coral: { color: "#00a888", name: "Healthy coral", short: "Healthy", dashed: false, width: 2, mark: "dot" },
  bleached_coral: { color: "#9887ef", name: "Bleached coral", short: "Bleached", dashed: false, width: 2, mark: "dot" },
  cots: { color: "#e5484d", name: "COTS", short: "COTS", dashed: false, width: 2, mark: "triangle" },
  marine_debris: { color: "#b89900", name: "Marine debris", short: "Debris", dashed: true, width: 2, mark: "square" },
};

export function classColor(label: Label): string {
  return CLASS_STYLE[label].color;
}

// Bleaching heatmap: one sandy hue that gets lighter as bleaching rises, so
// more bleached reads brighter on the dark map, the way bleached coral stands
// out pale on a reef.
export const BLEACH_RAMP = ["#794819", "#aa641f", "#d5863e", "#f5b076", "#ffdfc0"];
export const BLEACH_BINS = ["0 to 20%", "20 to 40%", "40 to 60%", "60 to 80%", "80 to 100%"];
export const NO_CORAL_COLOR = "#5b6b7d"; // always drawn with diagonal stripes

export function bleachBin(share: number | null | undefined): number | null {
  if (share === null || share === undefined || Number.isNaN(share)) return null;
  return Math.min(4, Math.max(0, Math.floor(share * 5)));
}

/** Ramp color for a bleached share, or null when no coral was seen (draw hatching). */
export function bleachColor(share: number | null | undefined): string | null {
  const bin = bleachBin(share);
  return bin === null ? null : BLEACH_RAMP[bin];
}

/** CSS background for a heatmap cell, hatching included. */
export function bleachBackground(share: number | null | undefined, base = "var(--panel)"): string {
  const c = bleachColor(share);
  return c ?? `repeating-linear-gradient(45deg, ${NO_CORAL_COLOR} 0 2px, ${base} 2px 6px)`;
}

// Status colors: reserved meaning, always shown with an icon and a word.
export const STATUS = {
  good: "#0aac23",
  warning: "#fbb315",
  serious: "#f18a59",
  critical: "#dc3c3d",
} as const;

export type StatusLevel = keyof typeof STATUS;

/** Text color that reads on a status fill. */
export const ON_STATUS: Record<StatusLevel, string> = {
  good: "#03182b",
  warning: "#03182b",
  serious: "#03182b",
  critical: "#ffffff",
};
