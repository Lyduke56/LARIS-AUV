// Plain-language text for every failsafe flag and event code, written for
// non-technical operators (MS 2.6.4.1). Flag names follow the PROPOSED
// failsafe_bits in Handoff 8.3; levels follow MS Figure 2.25.
//
// Banners are written as: what happened. What LARIS did. What to do.

import type { TelemetryPayload } from "@/contracts";

export type Severity = "critical" | "serious" | "warning" | "info";

/** Live values a banner can quote. */
export type BannerContext = {
  t: TelemetryPayload | null;
  drivePerCell: number | null;
  logicPerCell: number | null;
  minutesLeft: number | null;
  humidityRise: number | null;
};

export type FailsafeText = {
  title: string; // short name, for lists
  what: string; // reference text on the Alerts screen
  severity: Severity;
  banner: (c: BannerContext) => string;
};

const v1 = (x: number | null | undefined) => (x == null ? "--.-" : x.toFixed(1));
const v2 = (x: number | null | undefined) => (x == null ? "--.--" : x.toFixed(2));

/** The pack closest to empty, by voltage per cell. */
function lowPack(c: BannerContext): { name: string; volts: number | null } {
  if (!c.t) return { name: "Battery", volts: null };
  const driveLower = (c.drivePerCell ?? 99) <= (c.logicPerCell ?? 99);
  return driveLower
    ? { name: "Drive battery", volts: c.t.drive_pack.voltage_v }
    : { name: "Logic battery", volts: c.t.logic_pack.voltage_v };
}

export const FAILSAFES: Record<string, FailsafeText> = {
  leak: {
    title: "Leak detected",
    what: "The leak sensor is wet. Thrusters stop and lamps go off. LARIS floats up.",
    severity: "critical",
    banner: () => "Leak detected. Thrusters stopped. LARIS is floating up. Recover it and check the hull.",
  },
  pi_heartbeat_lost: {
    title: "Onboard computer stopped",
    what: "The control board lost contact with the Raspberry Pi. Thrusters stop and LARIS floats up.",
    severity: "critical",
    banner: () => "Onboard computer stopped responding. Thrusters stopped. LARIS is floating up. Recover it and check the onboard services.",
  },
  tether_lost: {
    title: "Tether link lost",
    what: "The vehicle stopped hearing from the boat. Thrusters stop and LARIS floats up.",
    severity: "critical",
    banner: () => "Tether link lost. Thrusters stopped. LARIS is floating up. Watch for it near the buoy.",
  },
  batt_end: {
    title: "Battery empty",
    what: "A pack reached 3.3 V per cell. The dive ends and LARIS floats up.",
    severity: "critical",
    banner: (c) => {
      const p = lowPack(c);
      return `${p.name} at ${v1(p.volts)} V. Thrusters stopped. LARIS is floating up. Recover it and charge both packs.`;
    },
  },
  batt_warn: {
    title: "Battery low",
    what: "A pack is at 3.5 V per cell. The dive can continue for a short time.",
    severity: "warning",
    banner: (c) => {
      const p = lowPack(c);
      const left = c.minutesLeft != null && c.minutesLeft >= 1 ? ` About ${Math.round(c.minutesLeft)} min of transect left.` : "";
      return `${p.name} at ${v1(p.volts)} V.${left} Plan to surface.`;
    },
  },
  humidity_warn: {
    title: "Humidity rising in the hull",
    what: "Air inside the hull is getting damp. This can be an early sign of a leak.",
    severity: "warning",
    banner: (c) =>
      c.humidityRise != null && c.humidityRise >= 1
        ? `Humidity inside the hull rose ${Math.round(c.humidityRise)} points since launch. Watch the leak sensor.`
        : "Humidity inside the hull is rising. Watch the leak sensor.",
  },
  depth_limit: {
    title: "Depth limit",
    what: "LARIS reached the 10 m depth limit and will not go deeper.",
    severity: "serious",
    banner: (c) => `Depth limit reached at ${v1(c.t?.depth_m)} m. LARIS is climbing. Choose a shallower line if this repeats.`,
  },
  standoff_floor: {
    title: "Too close to the reef",
    what: "LARIS came within 1.00 m of the coral and climbs back to the set height.",
    severity: "serious",
    banner: (c) =>
      `Too close to the reef at ${v2(c.t?.standoff_m)} m. LARIS is climbing back to ${v2(c.t?.commanded_standoff_m)} m. Consider a higher standoff over rough reef.`,
  },
  stereo_invalid_climb: {
    title: "Reef distance lost",
    what: "The cameras lost the reef distance for over 1 s, so LARIS climbs slowly until it sees the reef again.",
    severity: "warning",
    banner: () => "Reef distance lost for over 1 s. LARIS is climbing slowly. Check water clarity and the lamps.",
  },
  slow_hold: {
    title: "Moving too slowly",
    what: "Speed is below 0.05 m/s or LARIS is moving backward, so it holds depth and will not descend.",
    severity: "info",
    banner: () => "Moving too slowly. LARIS is holding depth. Check for strong current.",
  },
};

export const EVENT_TEXT: Record<string, string> = {
  transect_started: "Transect started.",
  transect_complete: "Transect complete. LARIS stopped at the end point.",
  surfaced: "LARIS reached the surface.",
  dive_started: "Dive started.",
  dive_ended: "Dive ended.",
  mode_changed: "Mode changed.",
};

export function failsafeText(flag: string): FailsafeText {
  return (
    FAILSAFES[flag] ?? {
      title: flag.replaceAll("_", " "),
      what: "The vehicle reported a safety condition.",
      severity: "warning",
      banner: () => `${flag.replaceAll("_", " ")}. Check the vehicle.`,
    }
  );
}

export const SEVERITY_ORDER: Severity[] = ["critical", "serious", "warning", "info"];

export function levelToSeverity(level: "info" | "warn" | "alarm"): Severity {
  return level === "alarm" ? "critical" : level === "warn" ? "warning" : "info";
}

/** Minutes until the lower pack reaches 3.3 V per cell, from the recent slope. Null when unknown. */
export function minutesLeft(history: { t: number; drive: number; logic: number }[]): number | null {
  if (history.length < 6) return null;
  const a = history[0];
  const b = history[history.length - 1];
  const dtMin = (b.t - a.t) / 60000;
  if (dtMin < 0.5) return null;
  const low = (s: { drive: number; logic: number }) => Math.min(s.drive, s.logic);
  const slope = (low(a) - low(b)) / dtMin; // volts per cell per minute
  if (slope <= 0.0005) return null;
  return Math.max(0, (low(b) - 3.3) / slope);
}
