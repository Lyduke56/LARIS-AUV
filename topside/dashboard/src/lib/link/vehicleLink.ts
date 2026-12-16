"use client";

// One connection manager for the whole app. Lives outside React so page
// navigation never drops the link.
//
// live: /ws/telemetry (vehicle), /ws/control (vehicle, in the worker),
//       /ws/topside (topside API, PROPOSED), /api/health polling.
// mock: the in-browser simulator stands in for all of them.

import { toast } from "sonner";
import type { AnyEnvelope, ControlCommand, SetpointNudge } from "@/contracts";
import type { AppConfig } from "../config";
import { topsideWsUrl } from "../config";
import { pushDetections } from "../detectionBuffer";
import { addNudges, isZeroNudge, ZERO_NUDGE } from "../domain";
import { MockVehicle } from "../mock/mockVehicle";
import { useLaris } from "../store";
import { logUsability } from "../usability";
import type { WorkerIn, WorkerOut } from "./control.worker";
import { reconnectingSocket, type ReconnectingSocket } from "./reconnectingSocket";

class VehicleLink {
  private cfg: AppConfig | null = null;
  private worker: Worker | null = null;
  private telemetrySocket: ReconnectingSocket | null = null;
  private topsideSocket: ReconnectingSocket | null = null;
  private healthTimer: ReturnType<typeof setInterval> | null = null;
  private padNudge: SetpointNudge = ZERO_NUDGE;
  private gamepadNudge: SetpointNudge = ZERO_NUDGE;
  private wasOpen = false;
  mock: MockVehicle | null = null;

  start(cfg: AppConfig) {
    this.stop();
    this.cfg = cfg;
    const store = useLaris.getState();

    this.worker = new Worker(new URL("./control.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (e: MessageEvent<WorkerOut>) => this.onWorker(e.data);

    if (cfg.source === "mock") {
      this.mock = new MockVehicle(cfg, (env) => this.handle(env));
      this.mock.start();
      store.setLink("telemetry", "open");
      store.setLink("topside", "open");
      this.post({ type: "init", mode: "mock", url: "", rateHz: cfg.control.rateHz });
    } else {
      this.telemetrySocket = reconnectingSocket(`${cfg.vehicle.ws}/ws/telemetry`, {
        onMessage: (d) => this.handle(d as AnyEnvelope),
        onState: (s) => {
          useLaris.getState().setLink("telemetry", s);
          if (s === "open") this.wasOpen = true;
          if (s === "closed" && this.wasOpen) {
            this.wasOpen = false;
            logUsability("disconnection", "telemetry");
          }
        },
      });
      this.topsideSocket = reconnectingSocket(topsideWsUrl(cfg, "/ws/topside"), {
        onMessage: (d) => this.handle(d as AnyEnvelope),
        onState: (s) => useLaris.getState().setLink("topside", s),
      });
      this.post({ type: "init", mode: "live", url: `${cfg.vehicle.ws}/ws/control`, rateHz: cfg.control.rateHz });
      const poll = async () => {
        try {
          const res = await fetch(`${cfg.vehicle.api}/api/health`, { cache: "no-store" });
          if (res.ok) useLaris.getState().setHealth(await res.json());
        } catch {
          // Health is also shown as stale by its age.
        }
      };
      poll();
      this.healthTimer = setInterval(poll, 2000);
    }

    document.addEventListener("visibilitychange", this.onVisibility);
  }

  stop() {
    this.post({ type: "stop" });
    this.worker?.terminate();
    this.worker = null;
    this.mock?.stop();
    this.mock = null;
    this.telemetrySocket?.close();
    this.topsideSocket?.close();
    if (this.healthTimer) clearInterval(this.healthTimer);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", this.onVisibility);
  }

  send(cmd: ControlCommand) {
    this.post({ type: "command", cmd });
  }

  setPadNudge(n: SetpointNudge) {
    this.padNudge = n;
    this.pushNudge();
  }

  setGamepadNudge(n: SetpointNudge) {
    this.gamepadNudge = n;
    this.pushNudge();
  }

  /** Settings test hook: stop all control traffic to rehearse tether loss. */
  pauseControl(paused: boolean) {
    this.post({ type: "pause", paused });
  }

  async restartService(name: string) {
    if (this.mock) {
      this.mock.restartService(name);
      return true;
    }
    if (!this.cfg) return false;
    try {
      const res = await fetch(`${this.cfg.vehicle.api}/api/services/${encodeURIComponent(name)}/restart`, { method: "POST" });
      return res.ok;
    } catch {
      return false;
    }
  }

  private pushNudge() {
    const mode = useLaris.getState().telemetry?.mode;
    const n = mode === "STABILIZE" ? addNudges(this.padNudge, this.gamepadNudge) : ZERO_NUDGE;
    this.post({ type: "nudge", nudge: n });
  }

  get nudging() {
    return !isZeroNudge(addNudges(this.padNudge, this.gamepadNudge));
  }

  private onVisibility = () => {
    const hidden = document.visibilityState === "hidden";
    if (hidden) {
      // Never leave a stick value latched while nobody is watching.
      this.padNudge = ZERO_NUDGE;
      this.gamepadNudge = ZERO_NUDGE;
      this.pushNudge();
    }
    this.post({ type: "hidden", hidden });
  };

  private post(m: WorkerIn) {
    this.worker?.postMessage(m);
  }

  private onWorker(m: WorkerOut) {
    const store = useLaris.getState();
    switch (m.type) {
      case "out":
        this.mock?.handleCommand(m.cmd);
        break;
      case "message":
        this.handle(m.data as AnyEnvelope);
        break;
      case "state":
        store.setLink("control", m.state);
        break;
      case "dropped":
        if (m.cmd.type !== "heartbeat" && m.cmd.type !== "nudge") {
          toast.error("Command not sent", { description: "The control link is down. Check the tether and try again." });
        }
        break;
    }
  }

  private handle(env: AnyEnvelope) {
    if (!env || typeof env !== "object" || !("type" in env)) return;
    const store = useLaris.getState();
    switch (env.type) {
      case "telemetry":
        store.pushTelemetry(env.data);
        pushDetections(env.data.frame_id, env.data.detections);
        break;
      case "event":
        store.pushEvent(env.data);
        if (env.data.ends_dive) logUsability("unplanned_surfacing", env.data.code);
        if (env.data.code === "transect_complete") logUsability("task_done", "transect_completed");
        break;
      case "health":
        store.setHealth(env.data);
        break;
      case "ack":
        store.setAck(env.data);
        if (env.data.command === "end_dive" && env.data.ok) store.resetDive();
        break;
      case "topside":
        store.setTopside(env.data);
        break;
    }
  }
}

export const vehicleLink = new VehicleLink();
