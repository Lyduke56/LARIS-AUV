"use client";

import { InstrumentPanel, Reading } from "@/components/common/Reading";
import { fmt } from "@/lib/domain";
import type { StatusLevel } from "@/lib/palette";
import { useLaris } from "@/lib/store";

const TENSION_CEILING = 8; // N, normal ceiling (CAD)
const TENSION_OVERLOAD = 15; // N, overload (CAD)

const MODE_TEXT: Record<string, string> = {
  FOLLOW: "Following LARIS",
  PAY_OUT: "Paying out, high tension",
  TAKE_UP: "Reeling in",
  HOLD: "Holding",
  FREE_WHEEL: "Free-wheeling. Check the reel",
};

/** Boat reel state from the topside API (gap 3). */
export function ReelPanel() {
  const reel = useLaris((s) => s.topside?.reel);
  const tension = reel?.tension_n ?? null;
  const tensionStatus: StatusLevel | undefined =
    tension === null ? undefined : tension >= TENSION_OVERLOAD ? "critical" : tension > TENSION_CEILING ? "warning" : undefined;
  const reelStatus: StatusLevel | undefined = reel && (reel.mode === "FREE_WHEEL" || reel.alarm) ? "critical" : undefined;

  return (
    <InstrumentPanel
      title="Tether reel"
      columns={3}
      aside={<span className="text-sm font-semibold text-ink">{reel ? (reel.connected ? (MODE_TEXT[reel.mode] ?? reel.mode) : "Not connected") : "No data"}</span>}
    >
      <Reading label="Paid out" value={fmt(reel?.payout_m, 1)} unit="m" sub="Of 45 m" status={reelStatus} />
      <Reading label="Target" value={fmt(reel?.target_m, 1)} unit="m" />
      <Reading label="Tension" value={fmt(tension, 1)} unit="N" status={tensionStatus}>
        <div className="relative mt-2 h-3 rounded-[var(--radius-tag)] border border-rule bg-well" aria-hidden>
          <div className="h-full rounded-[var(--radius-tag)] bg-ink-2" style={{ width: `${Math.min(100, ((tension ?? 0) / TENSION_OVERLOAD) * 100)}%` }} />
          <div className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${(TENSION_CEILING / TENSION_OVERLOAD) * 100}%` }} />
        </div>
        <div className="mt-1 flex justify-between text-[13px] text-ink-2">
          <span>0</span>
          <span>8 N ceiling</span>
          <span>15</span>
        </div>
      </Reading>
    </InstrumentPanel>
  );
}
