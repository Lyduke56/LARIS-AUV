"use client";

import { setCalm, useCalm } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Calm turns off caustics, bubbles and the surface line's movement. Data
 * motion and alarms are unchanged. It also turns on by itself when the
 * laptop is on battery below 20%.
 */
export function CalmSwitch() {
  const { manual, lowBattery } = useCalm();
  const on = manual || lowBattery;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => setCalm(!manual)}
      title={lowBattery && !manual ? "On by itself: laptop battery below 20%" : "Turn background motion off or on"}
      className="flex h-11 items-center gap-2 rounded-[var(--radius-control)] px-2.5 text-[13px] text-ink-2 transition-colors hover:bg-white/5 hover:text-ink"
    >
      <span
        aria-hidden
        className={cn(
          "relative h-5 w-9 rounded-full border transition-colors",
          on ? "border-signal bg-signal" : "border-input bg-muted",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0 size-3.5 rounded-full transition-transform duration-200",
            on ? "translate-x-[18px] bg-on-signal" : "translate-x-0.5 bg-ink-2",
          )}
          style={{ transitionTimingFunction: "var(--ease-settle)" }}
        />
      </span>
      Calm{lowBattery && !manual ? " (battery)" : ""}
    </button>
  );
}
