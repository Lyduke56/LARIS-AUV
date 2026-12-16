"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronsDown, ChevronsUp, RotateCcw, RotateCw } from "lucide-react";
import type { SetpointNudge } from "@/contracts";
import { vehicleLink } from "@/lib/link/vehicleLink";
import { useLaris } from "@/lib/store";
import { cn } from "@/lib/utils";

type Axis = keyof SetpointNudge;

const ZERO: SetpointNudge = { surge: 0, heave_rate: 0, yaw_rate: 0 };

/**
 * On-screen setpoint nudges for STABILIZE (the main input for non-technical
 * operators; the gamepad is optional). Press and hold to move, release to stop.
 */
export function NudgePad({ gamepad }: { gamepad: React.ReactNode }) {
  const mode = useLaris((s) => s.telemetry?.mode);
  const enabled = mode === "STABILIZE";
  const [held, setHeld] = useState<SetpointNudge>(ZERO);

  const setAxis = (axis: Axis, value: number) =>
    setHeld((prev) => {
      const next = { ...prev, [axis]: value };
      vehicleLink.setPadNudge(next);
      return next;
    });

  // Release everything when leaving STABILIZE or unmounting.
  useEffect(() => {
    if (!enabled) vehicleLink.setPadNudge(ZERO);
  }, [enabled]);
  useEffect(() => () => vehicleLink.setPadNudge(ZERO), []);

  const bind = (axis: Axis, value: number) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (!enabled) return;
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      setAxis(axis, value);
    },
    onPointerUp: () => setAxis(axis, 0),
    onPointerCancel: () => setAxis(axis, 0),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const btn = (axis: Axis, value: number) =>
    cn(
      "flex h-16 flex-col items-center justify-center rounded-[var(--radius-control)] border text-sm font-semibold select-none touch-none transition-colors",
      enabled && held[axis] === value && value !== 0 ? "border-signal bg-signal text-on-signal" : "border-white/20 bg-white/[0.04] text-ink hover:bg-white/[0.08]",
      !enabled && "pointer-events-none opacity-45",
    );

  return (
    <section className="panel" aria-labelledby="move-title">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-2">
        <h2 id="move-title" className="panel-title">
          Move <span className="text-base font-normal text-ink-2">in Stabilize only</span>
        </h2>
        {gamepad}
      </header>
      <div className="grid grid-cols-[1fr_1fr_1fr_0.2fr_1fr] gap-2 p-4 pb-0">
        <span />
        <button type="button" className={btn("surge", 0.6)} {...bind("surge", 0.6)} aria-label="Forward">
          <ArrowUp className="size-5" />
          Forward
        </button>
        <span />
        <span />
        <button type="button" className={btn("heave_rate", 1)} {...bind("heave_rate", 1)} aria-label="Rise">
          <ChevronsUp className="size-5" />
          Rise
        </button>

        <button type="button" className={btn("yaw_rate", -0.6)} {...bind("yaw_rate", -0.6)} aria-label="Turn left">
          <RotateCcw className="size-5" />
          Turn left
        </button>
        <button type="button" className={btn("surge", -0.4)} {...bind("surge", -0.4)} aria-label="Back">
          <ArrowDown className="size-5" />
          Back
        </button>
        <button type="button" className={btn("yaw_rate", 0.6)} {...bind("yaw_rate", 0.6)} aria-label="Turn right">
          <RotateCw className="size-5" />
          Turn right
        </button>
        <span />
        <button type="button" className={btn("heave_rate", -1)} {...bind("heave_rate", -1)} aria-label="Lower">
          <ChevronsDown className="size-5" />
          Lower
        </button>
      </div>
      <p className="caption px-4 pt-2 pb-4">Rise and Lower change the height above the reef. LARIS never goes below 1.00 m from the coral.</p>
    </section>
  );
}
