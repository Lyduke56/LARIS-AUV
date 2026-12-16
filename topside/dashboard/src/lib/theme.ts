// Theme values for canvas drawing and Leaflet path styles, which cannot read
// CSS variables. They mirror the :root block in src/app/globals.css. The
// theme is dark only (THEME.md), so these are constants.

export const TOKENS = {
  abyss: "#010b16",
  deep: "#03182b",
  page: "#03182b",
  panel: "#0b2540",
  raised: "#10304f",
  popover: "#0d2a47",
  well: "#061d33",
  mapBg: "#062440",
  rule: "rgba(125, 211, 252, 0.18)",
  ruleStrong: "rgba(125, 211, 252, 0.32)",
  ink: "#e6f6ff",
  ink2: "#9cc0d6",
  signal: "#22d3ee",
  onSignal: "#032033",
  caustic: "#7dd3fc",
  tagFill: "rgba(3, 24, 43, 0.85)",
  sans: `"Geist Variable", "Geist", system-ui, sans-serif`,
  mono: `"Geist Mono Variable", "Geist Mono", ui-monospace, monospace`,
} as const;

export type ThemeTokens = typeof TOKENS;

/** Kept as a function so canvas code reads the same either way. */
export function themeTokens(): ThemeTokens {
  return TOKENS;
}
