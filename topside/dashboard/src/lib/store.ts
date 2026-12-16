"use client";

import { create } from "zustand";
import type {
  AckMessage,
  EventMessage,
  HealthStatus,
  Mission,
  TelemetryPayload,
  TopsideStatus,
} from "@/contracts";
import type { Label } from "@/contracts";
import { defaultConfig, type AppConfig } from "./config";

export type LinkState = "idle" | "connecting" | "open" | "closed";

export type LoggedEvent = EventMessage & { id: number; receivedAt: number; acknowledged: boolean };

export type TrackPoint = { lat: number; lon: number };

/** Launch fix with the time it was taken (ms), shown on the chart. */
export type LaunchFix = TrackPoint & { at: number | null };

/** One point of the side view along the tape. */
export type ProfilePoint = { along: number; depth: number; reef: number | null };

/** A detection placed along the tape (and on the map when a position exists). */
export type SurveyMark = { along: number; label: Label; lat: number | null; lon: number | null };

/** Pack voltage per cell over time, for the minutes-left estimate. */
export type PackSample = { t: number; drive: number; logic: number };

export type DivePlan = {
  mission: Mission;
  transectLengthM: number;
  transectHeadingDeg: number;
  standoffM: number;
};

type State = {
  configLoaded: boolean;
  config: AppConfig;
  links: { telemetry: LinkState; control: LinkState; topside: LinkState; video: LinkState };
  telemetry: TelemetryPayload | null;
  telemetryAt: number; // local receive time (ms); staleness uses this, not the vehicle clock
  latencyMs: number[]; // last 100 samples of receive time minus vehicle timestamp
  health: HealthStatus | null;
  healthAt: number;
  topside: TopsideStatus | null;
  topsideAt: number;
  events: LoggedEvent[];
  lastAck: AckMessage | null;
  diveId: number | null;
  diveStartedAt: number | null; // local time the current dive id first appeared
  plan: DivePlan;
  launchFix: LaunchFix | null;
  track: TrackPoint[];
  cotsSeen: Record<number, TrackPoint & { along: number }>;
  profile: ProfilePoint[];
  marks: Record<string, SurveyMark>;
  packHistory: PackSample[];
  diveStartHumidity: number | null;
  ackedFlags: string[]; // active failsafe flags the operator has acknowledged
  // UI state kept across page navigation
  preflightChecks: Record<string, boolean>;
  setupStartedAt: number | null;
  lampOverride: number | null; // null = automatic

  setCheck: (key: string, value: boolean) => void;
  setSetupStartedAt: (t: number | null) => void;
  setLampOverride: (v: number | null) => void;
  setConfig: (c: AppConfig) => void;
  setLink: (k: keyof State["links"], s: LinkState) => void;
  pushTelemetry: (t: TelemetryPayload) => void;
  pushEvent: (e: EventMessage) => void;
  acknowledgeAll: () => void;
  setHealth: (h: HealthStatus) => void;
  setTopside: (t: TopsideStatus) => void;
  setAck: (a: AckMessage) => void;
  setPlan: (p: Partial<DivePlan>) => void;
  setLaunchFix: (p: LaunchFix | null) => void;
  acknowledgeFlags: (flags: string[]) => void;
  setDiveId: (id: number | null) => void;
  resetDive: () => void;
};

let eventSeq = 0;

export const useLaris = create<State>((set, get) => ({
  configLoaded: false,
  config: defaultConfig,
  links: { telemetry: "idle", control: "idle", topside: "idle", video: "idle" },
  telemetry: null,
  telemetryAt: 0,
  latencyMs: [],
  health: null,
  healthAt: 0,
  topside: null,
  topsideAt: 0,
  events: [],
  lastAck: null,
  diveId: null,
  diveStartedAt: null,
  plan: { mission: "REEF_ASSESSMENT", transectLengthM: 25, transectHeadingDeg: 90, standoffM: 1.1 },
  launchFix: null,
  track: [],
  cotsSeen: {},
  profile: [],
  marks: {},
  packHistory: [],
  diveStartHumidity: null,
  ackedFlags: [],
  preflightChecks: {},
  setupStartedAt: null,
  lampOverride: null,

  setCheck: (key, value) => set((st) => ({ preflightChecks: { ...st.preflightChecks, [key]: value } })),
  setSetupStartedAt: (t) => set({ setupStartedAt: t }),
  setLampOverride: (v) => set({ lampOverride: v }),
  setConfig: (c) =>
    set({ config: c, configLoaded: true, plan: { ...get().plan, standoffM: c.survey.commandedStandoffM } }),
  setLink: (k, s) => set((st) => (st.links[k] === s ? st : { links: { ...st.links, [k]: s } })),

  pushTelemetry: (t) => {
    const now = Date.now();
    const st = get();
    const latency = now - t.timestamp * 1000;
    const latencyMs = [...st.latencyMs.slice(-99), latency];

    const newDive = t.dive_id !== st.diveId && t.dive_id !== null;
    let track = newDive ? [] : st.track;
    if (t.est_lat != null && t.est_lon != null && t.dive_id != null) {
      const last = track[track.length - 1];
      // Keep a point roughly every 0.25 m to bound memory.
      if (!last || Math.abs(last.lat - t.est_lat) + Math.abs(last.lon - t.est_lon) > 2e-6) {
        track = [...track, { lat: t.est_lat, lon: t.est_lon }];
      }
    }

    let cotsSeen = newDive ? {} : st.cotsSeen;
    for (const d of t.detections) {
      if (d.label === "cots" && d.track_id != null && !(d.track_id in cotsSeen) && t.est_lat != null && t.est_lon != null) {
        cotsSeen = { ...cotsSeen, [d.track_id]: { lat: t.est_lat, lon: t.est_lon, along: t.along_track_m } };
      }
    }

    // Side view along the tape: a point every 0.1 m of travel or 0.05 m of depth change.
    let profile = newDive ? [] : st.profile;
    if (t.dive_id != null) {
      const lastP = profile[profile.length - 1];
      if (!lastP || Math.abs(t.along_track_m - lastP.along) >= 0.1 || Math.abs(t.depth_m - lastP.depth) >= 0.05) {
        profile = [...profile, { along: t.along_track_m, depth: t.depth_m, reef: t.reef_depth_m ?? null }].slice(-4000);
      }
    }

    // Detections along the tape, once per track. The camera looks 45 degrees
    // ahead, so a detection sits roughly range x cos(45) ahead of the vehicle.
    let marks = newDive ? {} : st.marks;
    if (t.dive_id != null) {
      for (const d of t.detections) {
        const key = d.track_id != null ? `t${d.track_id}` : null;
        if (key === null || key in marks) continue;
        marks = {
          ...marks,
          [key]: { along: t.along_track_m + (d.range_m ?? 0) * Math.SQRT1_2, label: d.label, lat: t.est_lat ?? null, lon: t.est_lon ?? null },
        };
      }
    }

    // Pack history every 5 s for the last 5 minutes.
    let packHistory = newDive ? [] : st.packHistory;
    const lastPack = packHistory[packHistory.length - 1];
    if (!lastPack || now - lastPack.t >= 5000) {
      const cells = st.config.survey;
      packHistory = [
        ...packHistory,
        { t: now, drive: t.drive_pack.voltage_v / cells.drivePackCells, logic: t.logic_pack.voltage_v / cells.logicPackCells },
      ].slice(-60);
    }

    // Forget acknowledgements for flags that have cleared, so a repeat flashes again.
    const ackedFlags = st.ackedFlags.filter((f) => t.failsafe_flags.includes(f));

    set({
      telemetry: t,
      telemetryAt: now,
      latencyMs,
      track,
      cotsSeen,
      profile,
      marks,
      packHistory,
      ackedFlags: ackedFlags.length === st.ackedFlags.length ? st.ackedFlags : ackedFlags,
      diveStartHumidity: newDive ? (t.internal_humidity_pct ?? null) : st.diveStartHumidity,
      diveId: t.dive_id, // telemetry is the authority on the active dive
      diveStartedAt: t.dive_id === null ? null : newDive ? now : (st.diveStartedAt ?? now),
    });
  },

  pushEvent: (e) =>
    set((st) => ({
      events: [{ ...e, id: ++eventSeq, receivedAt: Date.now(), acknowledged: false }, ...st.events].slice(0, 500),
    })),
  acknowledgeAll: () => set((st) => ({ events: st.events.map((e) => ({ ...e, acknowledged: true })) })),
  setHealth: (h) => set({ health: h, healthAt: Date.now() }),
  setTopside: (t) => set({ topside: t, topsideAt: Date.now() }),
  setAck: (a) =>
    set((st) => {
      if (a.command === "start_dive" && a.ok && a.dive_id != null && a.dive_id !== st.diveId) {
        return {
          lastAck: a,
          diveId: a.dive_id,
          diveStartedAt: Date.now(),
          track: [],
          cotsSeen: {},
          profile: [],
          marks: {},
          diveStartHumidity: st.telemetry?.internal_humidity_pct ?? null,
        };
      }
      return { lastAck: a };
    }),
  setPlan: (p) => set((st) => ({ plan: { ...st.plan, ...p } })),
  setLaunchFix: (p) => set({ launchFix: p }),
  acknowledgeFlags: (flags) =>
    set((st) => ({
      ackedFlags: Array.from(new Set([...st.ackedFlags, ...flags])),
      events: st.events.map((e) => (flags.includes(e.code) ? { ...e, acknowledged: true } : e)),
    })),
  setDiveId: (id) => set({ diveId: id }),
  resetDive: () => set({ diveId: null, diveStartedAt: null, track: [], cotsSeen: {}, profile: [], marks: {} }),
}));
