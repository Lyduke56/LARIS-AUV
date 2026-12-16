"use client";

import { useEffect, useState } from "react";
import { useLaris } from "./store";

/** Current time, refreshed on an interval. Starts at 0 so server and first client render match. */
export function useNow(intervalMs = 250) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [intervalMs]);
  return now;
}

/** Telemetry age in ms (Infinity when none yet) and whether it is stale. */
export function useTelemetryAge() {
  const now = useNow(250);
  const at = useLaris((s) => s.telemetryAt);
  const staleAfter = useLaris((s) => s.config.ui.staleAfterMs);
  const age = at === 0 || now === 0 ? Infinity : now - at;
  return { age, stale: age > staleAfter };
}

/** Active failsafe flags that need operator attention (info flags excluded). */
export function useActiveFlags() {
  return useLaris((s) => s.telemetry?.failsafe_flags ?? EMPTY);
}

const EMPTY: string[] = [];
