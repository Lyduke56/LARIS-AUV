"use client";

// Motion tokens, the depth-to-light formula and the Calm switch (THEME.md 10).
// Motion either reports something about the vehicle or answers the operator.
// Every background effect is tied to live data, so it stops or changes when
// the data does.

import { useSyncExternalStore } from "react";
import { failsafeText } from "./failsafes";
import { useTelemetryAge } from "./hooks";
import { useLaris } from "./store";

export const DUR = { quick: 120, base: 200, slow: 300 } as const;
export const EASE = {
  settle: "cubic-bezier(0.2, 0.8, 0.2, 1)", // arriving and settling, like an object coming to rest in water
  drain: "cubic-bezier(0.4, 0, 1, 1)", // leaving or draining away
} as const;

/** Cubic-bezier (0.2, 0.8, 0.2, 1) for canvas animation, x in 0..1. */
export function easeSettle(x: number) {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
}

/** Background layers render at most this often. */
export const BACKDROP_FPS = 30;

/** Caustic strength: 0.09 at the surface, 0.033 at 5 m, 0.012 at 10 m. */
export function causticOpacity(depthM: number) {
  return 0.09 * Math.exp(-Math.max(0, depthM) / 5);
}

/** Drift slows with depth: tile periods are multiplied by this. */
export function driftFactor(depthM: number) {
  return 1 + Math.max(0, depthM) / 10;
}

/** Seconds for one caustic tile width, per layer, at the surface. */
export const CAUSTIC_PERIODS_S = [40, 55] as const;

// --- Calm mode ---------------------------------------------------------------
// The operator's switch is stored; battery and tab state are watched.

const CALM_KEY = "laris.calm";
type CalmState = { manual: boolean; lowBattery: boolean; hidden: boolean };
let calm: CalmState = { manual: false, lowBattery: false, hidden: false };
const listeners = new Set<() => void>();
let started = false;

function emit(next: Partial<CalmState>) {
  const merged = { ...calm, ...next };
  if (merged.manual === calm.manual && merged.lowBattery === calm.lowBattery && merged.hidden === calm.hidden) return;
  calm = merged;
  listeners.forEach((l) => l());
}

type BatteryLike = EventTarget & { level: number; charging: boolean };

function startWatchers() {
  if (started || typeof window === "undefined") return;
  started = true;
  try {
    calm = { ...calm, manual: localStorage.getItem(CALM_KEY) === "1" };
  } catch {
    // storage blocked: the switch lasts for this page only
  }
  const onVisibility = () => emit({ hidden: document.visibilityState === "hidden" });
  document.addEventListener("visibilitychange", onVisibility);
  onVisibility();
  // Battery Status API: Chrome and Edge. Elsewhere this stays off.
  const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryLike> };
  nav
    .getBattery?.()
    .then((b) => {
      const check = () => emit({ lowBattery: !b.charging && b.level < 0.2 });
      b.addEventListener("levelchange", check);
      b.addEventListener("chargingchange", check);
      check();
    })
    .catch(() => {});
}

export function setCalm(on: boolean) {
  try {
    localStorage.setItem(CALM_KEY, on ? "1" : "0");
  } catch {
    // ignore
  }
  emit({ manual: on });
}

function subscribeCalm(cb: () => void) {
  startWatchers();
  listeners.add(cb);
  return () => listeners.delete(cb);
}

const SERVER_CALM: CalmState = { manual: false, lowBattery: false, hidden: false };

export function useCalm() {
  const s = useSyncExternalStore(
    subscribeCalm,
    () => calm,
    () => SERVER_CALM,
  );
  return { ...s, calm: s.manual || s.lowBattery || s.hidden };
}

// --- Reduced motion ----------------------------------------------------------

function subscribeReduced(cb: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

/** Read once inside animation loops, outside React. */
export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// --- What the background should do right now -----------------------------------

/** True while a critical alarm is active and nobody has acknowledged it. */
export function useCriticalUnacked() {
  const flags = useLaris((s) => s.telemetry?.failsafe_flags);
  const acked = useLaris((s) => s.ackedFlags);
  return (flags ?? []).some((f) => failsafeText(f).severity === "critical" && !acked.includes(f));
}

export type BackdropState = {
  depthM: number; // surface value (0) before a dive and with no telemetry
  live: boolean; // telemetry is arriving
  frozen: boolean; // critical alarm unacknowledged: the alarm is the only thing moving
  calm: boolean;
  reduced: boolean;
};

export function useBackdropState(): BackdropState {
  const depth = useLaris((s) => s.telemetry?.depth_m ?? null);
  const diveId = useLaris((s) => s.diveId);
  const at = useLaris((s) => s.telemetryAt);
  const { stale } = useTelemetryAge();
  const live = at > 0 && !stale;
  const frozen = useCriticalUnacked();
  const { calm: isCalm } = useCalm();
  const reduced = useReducedMotion();
  return {
    depthM: live && diveId !== null && depth !== null ? Math.max(0, depth) : 0,
    live,
    frozen,
    calm: isCalm,
    reduced,
  };
}
