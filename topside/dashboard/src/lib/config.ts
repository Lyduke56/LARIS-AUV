// Runtime configuration. Loaded from /config.json (served next to the static
// export by the topside API) so addresses change without a rebuild.

export type DataSource = "mock" | "live";

export type AppConfig = {
  source: DataSource;
  vehicle: { api: string; ws: string };
  topside: { api: string; ws: string };
  video: { whep: string; overlayDelayMs: number };
  map: {
    tiles: string;
    defaultLat: number;
    defaultLon: number;
    defaultZoom: number;
    // Dead-reckoned position error grows with distance from the launch fix
    // (MS 1.5.5). OPEN: tune from field tests 2.6.2.3 and 2.6.3.2.
    positionErrorBaseM: number;
    positionErrorPerM: number;
  };
  survey: {
    commandedStandoffM: number;
    standoffOptionsM: number[];
    maxTransectLengthM: number;
    segmentLengthM: number;
    swathWidthM: number;
    minAreaM2: number;
    cotsThresholdPerHa: number;
    cotsUpperPerHa: number;
    drivePackCells: number;
    logicPackCells: number;
    preDiveCellV: number;
  };
  control: { rateHz: number; deadzone: number };
  ui: { staleAfterMs: number };
};

export const defaultConfig: AppConfig = {
  source: "mock",
  vehicle: { api: "http://192.168.2.2:8000", ws: "ws://192.168.2.2:8000" },
  topside: { api: "", ws: "" }, // empty = same origin as the dashboard
  video: { whep: "http://192.168.2.2:8889/cam0/whep", overlayDelayMs: 150 },
  // Kontiki Beach Resort test site, Maribago, Mactan (approximate).
  map: { tiles: "/tiles/{z}/{x}/{y}.png", defaultLat: 10.2906, defaultLon: 124.0012, defaultZoom: 19, positionErrorBaseM: 1, positionErrorPerM: 0.1 },
  survey: {
    commandedStandoffM: 1.1,
    standoffOptionsM: [1.1, 1.3, 1.5, 2.0],
    maxTransectLengthM: 30, // CHECK: capped by usable tether
    segmentLengthM: 5,
    swathWidthM: 2.5, // CHECK: measured in test 2.6.2.2
    minAreaM2: 1000,
    cotsThresholdPerHa: 10,
    cotsUpperPerHa: 15,
    drivePackCells: 4,
    logicPackCells: 2,
    preDiveCellV: 4.0,
  },
  control: { rateHz: 20, deadzone: 0.08 },
  ui: { staleAfterMs: 3000 },
};

const SOURCE_OVERRIDE_KEY = "laris.source";

function deepMerge<T>(base: T, patch: unknown): T {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    const cur = out[k];
    out[k] = cur && typeof cur === "object" && !Array.isArray(cur) ? deepMerge(cur, v) : v;
  }
  return out as T;
}

export async function loadConfig(): Promise<AppConfig> {
  let cfg = defaultConfig;
  try {
    const res = await fetch("/config.json", { cache: "no-store" });
    if (res.ok) cfg = deepMerge(defaultConfig, await res.json());
  } catch {
    // Keep defaults when config.json is missing.
  }
  const override = localStorage.getItem(SOURCE_OVERRIDE_KEY);
  if (override === "mock" || override === "live") cfg = { ...cfg, source: override };
  return cfg;
}

export function setSourceOverride(source: DataSource) {
  localStorage.setItem(SOURCE_OVERRIDE_KEY, source);
}

/** Resolve a topside API path; empty base means same origin. */
export function topsideUrl(cfg: AppConfig, path: string) {
  return `${cfg.topside.api}${path}`;
}

export function topsideWsUrl(cfg: AppConfig, path: string) {
  if (cfg.topside.ws) return `${cfg.topside.ws}${path}`;
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${location.host}${path}`;
}
