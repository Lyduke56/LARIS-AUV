"use client";

import { useEffect, useState } from "react";
import { Gamepad2 } from "lucide-react";
import { axesToNudge, isZeroNudge, ZERO_NUDGE } from "@/lib/domain";
import { vehicleLink } from "@/lib/link/vehicleLink";
import { useLaris } from "@/lib/store";
import { startTransect } from "./ModeControls";

// Standard-mapping buttons (PROPOSED, Handoff 10.3: "buttons: mode changes, lamp override").
export const GAMEPAD_BUTTONS = [
  { index: 0, name: "A", action: "STABILIZE" },
  { index: 2, name: "X", action: "Start transect with the current plan" },
  { index: 1, name: "B", action: "SURFACE (hold 1 s)" },
  { index: 3, name: "Y", action: "Lamps: automatic, 30%, 60%, 100%" },
];
const LAMP_STEPS: (number | null)[] = [null, 30, 60, 100];
const SURFACE_HOLD_MS = 1000;

/**
 * Reads the first connected gamepad every animation frame (dive screen only).
 * Sticks nudge STABILIZE setpoints; buttons change modes. The heartbeat is
 * independent of this loop (it runs in the control worker).
 */
export function GamepadBridge() {
  const [status, setStatus] = useState<{ name: string | null; surfaceHold: number }>({ name: null, surfaceHold: 0 });

  useEffect(() => {
    let raf = 0;
    let prevButtons: boolean[] = [];
    let bDownAt: number | null = null;
    let bFired = false;
    let lastNudge = ZERO_NUDGE;
    let lastReport = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const gp = Array.from(pads).find((p) => p && p.connected) ?? null;
      const deadzone = useLaris.getState().config.control.deadzone;

      if (!gp) {
        if (!isZeroNudge(lastNudge)) vehicleLink.setGamepadNudge(ZERO_NUDGE);
        lastNudge = ZERO_NUDGE;
        if (now - lastReport > 500) {
          lastReport = now;
          setStatus((s) => (s.name === null && s.surfaceHold === 0 ? s : { name: null, surfaceHold: 0 }));
        }
        return;
      }

      const nudge = axesToNudge(gp.axes, deadzone);
      if (nudge.surge !== lastNudge.surge || nudge.heave_rate !== lastNudge.heave_rate || nudge.yaw_rate !== lastNudge.yaw_rate) {
        vehicleLink.setGamepadNudge(nudge);
        lastNudge = nudge;
      }

      const pressed = gp.buttons.map((b) => b.pressed);
      const edge = (i: number) => pressed[i] && !prevButtons[i];
      const hasDive = useLaris.getState().diveId !== null;

      if (hasDive && edge(0)) vehicleLink.send({ type: "set_mode", mode: "STABILIZE" });
      if (hasDive && edge(2)) startTransect();
      if (edge(3)) {
        const st = useLaris.getState();
        const idx = LAMP_STEPS.indexOf(st.lampOverride);
        const next = LAMP_STEPS[(idx + 1) % LAMP_STEPS.length];
        st.setLampOverride(next);
        vehicleLink.send({ type: "lamp_override", lamp_pct: next });
      }
      let hold = 0;
      if (pressed[1]) {
        bDownAt ??= now;
        hold = Math.min(1, (now - bDownAt) / SURFACE_HOLD_MS);
        if (hold >= 1 && !bFired && hasDive) {
          bFired = true;
          vehicleLink.send({ type: "set_mode", mode: "SURFACE" });
        }
      } else {
        bDownAt = null;
        bFired = false;
      }
      prevButtons = pressed;

      if (now - lastReport > 100) {
        lastReport = now;
        setStatus({ name: gp.id, surfaceHold: hold });
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      vehicleLink.setGamepadNudge(ZERO_NUDGE);
    };
  }, []);

  return (
    <span className="flex items-center gap-1.5 text-sm text-ink-2" title={status.name ?? "Connect a gamepad and press any button"}>
      <Gamepad2 className="size-4" />
      {status.name ? (
        <span className="text-ink">
          Gamepad connected
          {status.surfaceHold > 0 && (
            <span className="ml-2 font-semibold">Surfacing in {Math.ceil((1 - status.surfaceHold) * 10) / 10} s</span>
          )}
        </span>
      ) : (
        <span>No gamepad. It is optional</span>
      )}
    </span>
  );
}
