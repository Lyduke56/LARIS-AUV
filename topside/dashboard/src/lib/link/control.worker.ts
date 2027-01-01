/// <reference lib="webworker" />
// Control loop in a Web Worker. Chrome throttles main-thread timers in hidden
// tabs, which could starve /ws/control and trip the 2 s tether-loss failsafe
// (Handoff 7). Worker timers keep the 20 Hz heartbeat running.
//
// Every message on /ws/control counts as the topside heartbeat. When the operator
// is nudging (and the tab is visible) the nudge itself is the heartbeat.

import type { ControlCommand, SetpointNudge } from "@/contracts";
import { reconnectingSocket, type ReconnectingSocket } from "./reconnectingSocket";

export type WorkerIn =
  | { type: "init"; mode: "live" | "mock"; url: string; rateHz: number }
  | { type: "nudge"; nudge: SetpointNudge }
  | { type: "command"; cmd: ControlCommand }
  | { type: "hidden"; hidden: boolean }
  | { type: "pause"; paused: boolean }
  | { type: "stop" };

export type WorkerOut =
  | { type: "out"; cmd: ControlCommand } // mock mode: deliver to the simulator
  | { type: "message"; data: unknown } // live mode: message received on /ws/control
  | { type: "state"; state: "connecting" | "open" | "closed" }
  | { type: "dropped"; cmd: ControlCommand };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

let mode: "live" | "mock" = "mock";
let socket: ReconnectingSocket | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let nudge: SetpointNudge = { surge: 0, heave_rate: 0, yaw_rate: 0 };
let hidden = false;
let paused = false; // test hook: simulates a dead tether from the topside end

const post = (m: WorkerOut) => ctx.postMessage(m);

function deliver(cmd: ControlCommand): boolean {
  if (paused) return false;
  if (mode === "mock") {
    post({ type: "out", cmd });
    return true;
  }
  return socket?.send(JSON.stringify(cmd)) ?? false;
}

function tick() {
  const moving = nudge.surge !== 0 || nudge.heave_rate !== 0 || nudge.yaw_rate !== 0;
  const cmd: ControlCommand = !hidden && moving ? { type: "nudge", nudge } : { type: "heartbeat" };
  deliver(cmd);
}

ctx.onmessage = (e: MessageEvent<WorkerIn>) => {
  const m = e.data;
  switch (m.type) {
    case "init":
      mode = m.mode;
      socket?.close();
      socket = null;
      if (mode === "live") {
        socket = reconnectingSocket(m.url, {
          onMessage: (data) => post({ type: "message", data }),
          onState: (state) => post({ type: "state", state }),
        });
      } else {
        post({ type: "state", state: "open" });
      }
      if (timer) clearInterval(timer);
      timer = setInterval(tick, 1000 / m.rateHz);
      break;
    case "nudge":
      nudge = m.nudge;
      break;
    case "hidden":
      hidden = m.hidden;
      break;
    case "pause":
      paused = m.paused;
      break;
    case "command":
      if (!deliver(m.cmd)) post({ type: "dropped", cmd: m.cmd });
      break;
    case "stop":
      if (timer) clearInterval(timer);
      socket?.close();
      socket = null;
      break;
  }
};
