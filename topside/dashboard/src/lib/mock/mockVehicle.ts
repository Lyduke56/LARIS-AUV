// Simulated LARIS vehicle and topside API. Speaks the same envelopes as the
// real laris-core so the dashboard cannot tell the difference. Implements the
// mode behavior (Handoff 5.1), the standoff loop in simplified form (6.1), and
// the failsafe watchdog (7) so operators can rehearse alarms on land.

import type {
  AnyEnvelope,
  ControlCommand,
  Detection,
  DiveSummary,
  EventMessage,
  Label,
  Mission,
  ServiceStatus,
  SetpointNudge,
  TelemetryMode,
  TelemetryPayload,
} from "@/contracts";
import { LABELS } from "@/contracts";
import type { AppConfig } from "../config";
import { clamp, destinationPoint, wrapHeading, ZERO_NUDGE } from "../domain";
import type { Sample, Sighting } from "../report";
import { mockDiveStore } from "./diveStore";
import { gaussian, mulberry32 } from "./rng";
import { reefDepthAt, ReefScene, viewLimits, type Projected } from "./scene";

export type MockInjection =
  | "leak"
  | "battery_low"
  | "battery_empty"
  | "humidity"
  | "stereo_loss"
  | "vision_crash"
  | "reef_rise";

const SUBMERGED_M = 0.3;
const L0 = 1.5; // reel drum-to-water run

export class MockVehicle {
  private emit: (env: AnyEnvelope) => void;
  private cfg: AppConfig;
  private timers: ReturnType<typeof setInterval>[] = [];
  private rand = mulberry32(42);
  readonly scene = new ReefScene();

  // Vehicle state
  mode: TelemetryMode = "SAFE";
  mission: Mission = "REEF_ASSESSMENT";
  diveId: number | null = null;
  depth = 0;
  heading = 90;
  speed = 0;
  along = 0;
  lat: number;
  lon: number;
  launch: { lat: number; lon: number } | null = null;
  standoffTarget = 1.1;
  standoff: number | null = null;
  transect: { length: number; heading: number; startAlong: number } | null = null;
  lampOverride: number | null = null;
  lamp = 0;
  driveV = 16.4;
  logicV = 8.3;
  driveWh = 0;
  logicWh = 0;
  humidity = 41;
  temp = 28.6;
  dox = 6.2;
  area = 0;
  frameId = 0;
  floatingUp = false;
  lastControlAt = Date.now();
  nudge: SetpointNudge = ZERO_NUDGE;
  lastTick = Date.now();
  private flags = new Set<string>();
  private injections = new Set<MockInjection>();
  private stereoLostAt: number | null = null;
  private cotsIds = new Set<number>();
  private seenIds = new Set<number>();
  private samples: Sample[] = [];
  private sightings: Sighting[] = [];
  private lastSampleAt = 0;
  private diveStartedAt = 0;
  private reefBump = 0;
  private reelPayout = L0;
  private services: ServiceStatus[] = [
    { name: "laris-core", up: true, restarts: 0, detail: null },
    { name: "laris-vision", up: true, restarts: 0, detail: null },
    { name: "laris-video", up: true, restarts: 0, detail: null },
  ];
  lastProjected: Projected[] = [];

  constructor(cfg: AppConfig, emit: (env: AnyEnvelope) => void) {
    this.cfg = cfg;
    this.emit = emit;
    this.lat = cfg.map.defaultLat;
    this.lon = cfg.map.defaultLon;
    this.standoffTarget = cfg.survey.commandedStandoffM;
    mockDiveStore.setConfig(cfg);
  }

  start() {
    this.lastTick = Date.now();
    this.timers.push(setInterval(() => this.tick(), 100));
    this.timers.push(setInterval(() => this.emitHealth(), 1000));
    this.timers.push(setInterval(() => this.emitTopside(), 200));
    this.emitHealth();
    this.emitTopside();
  }

  stop() {
    this.timers.forEach(clearInterval);
    this.timers = [];
  }

  get visionUp() {
    return this.services.find((s) => s.name === "laris-vision")?.up ?? false;
  }

  get submerged() {
    return this.depth > SUBMERGED_M;
  }

  // --- Commands --------------------------------------------------------------

  handleCommand(cmd: ControlCommand) {
    this.lastControlAt = Date.now();
    switch (cmd.type) {
      case "heartbeat":
        this.nudge = ZERO_NUDGE;
        break;
      case "nudge":
        this.nudge = this.mode === "STABILIZE" && cmd.nudge ? cmd.nudge : ZERO_NUDGE;
        break;
      case "set_mission":
        if (cmd.mission) this.mission = cmd.mission;
        break;
      case "set_standoff":
        if (cmd.standoff_m != null) this.standoffTarget = clamp(cmd.standoff_m, 1.0, 2.0);
        break;
      case "set_launch_fix":
        if (cmd.launch_lat != null && cmd.launch_lon != null) {
          this.launch = { lat: cmd.launch_lat, lon: cmd.launch_lon };
          if (!this.diveId) {
            this.lat = cmd.launch_lat;
            this.lon = cmd.launch_lon;
          }
        }
        break;
      case "lamp_override":
        this.lampOverride = cmd.lamp_pct ?? null;
        break;
      case "start_dive":
        this.startDive();
        break;
      case "end_dive":
        this.endDive();
        break;
      case "set_mode":
        if (!cmd.mode) break;
        if (this.diveId === null) {
          this.event("warn", "mode_refused", "Start the dive from Preflight before choosing a mode.");
          break;
        }
        if (this.floatingUp) {
          this.event("warn", "mode_refused", "A failsafe ended this dive. Recover LARIS before diving again.");
          break;
        }
        this.setMode(cmd.mode);
        break;
      case "start_transect":
        if (this.diveId === null || this.floatingUp) {
          this.event("warn", "mode_refused", "Start the dive from Preflight first.");
          break;
        }
        this.transect = {
          length: clamp(cmd.transect_length_m ?? 25, 1, this.cfg.survey.maxTransectLengthM),
          heading: cmd.transect_heading_deg ?? this.heading,
          startAlong: this.along,
        };
        this.setMode("TRANSECT");
        this.event("info", "transect_started", `Transect started: ${this.transect.length} m at ${Math.round(this.transect.heading)} deg.`);
        break;
    }
  }

  private setMode(mode: TelemetryMode) {
    if (mode !== this.mode) {
      this.mode = mode;
      this.event("info", "mode_changed", `Mode is now ${mode}.`);
    }
    if (mode !== "TRANSECT") this.transect = null;
  }

  private startDive() {
    if (this.diveId !== null) {
      this.emit({ type: "ack", data: { command: "start_dive", ok: true, dive_id: this.diveId, text: null } });
      return;
    }
    this.diveId = mockDiveStore.nextId();
    this.diveStartedAt = Date.now();
    this.along = 0;
    this.area = 0;
    this.cotsIds.clear();
    this.seenIds.clear();
    this.samples = [];
    this.sightings = [];
    this.flags.clear();
    this.floatingUp = false;
    this.scene.reset();
    if (this.launch) {
      this.lat = this.launch.lat;
      this.lon = this.launch.lon;
    }
    this.mode = "SAFE";
    this.emit({ type: "ack", data: { command: "start_dive", ok: true, dive_id: this.diveId, text: null } });
    this.event("info", "dive_started", `Dive ${this.diveId} started. Choose STABILIZE to descend.`);
  }

  private endDive() {
    if (this.diveId === null) return;
    const summary: DiveSummary = {
      id: this.diveId,
      started_at: this.diveStartedAt / 1000,
      ended_at: Date.now() / 1000,
      mission: this.mission,
      launch_lat: this.launch?.lat ?? this.cfg.map.defaultLat,
      launch_lon: this.launch?.lon ?? this.cfg.map.defaultLon,
      transect_heading_deg: this.heading,
      length_m: Math.round(this.along * 100) / 100,
      downloaded: false,
      analysed: false,
    };
    mockDiveStore.add(summary, this.samples, this.sightings);
    this.emit({ type: "ack", data: { command: "end_dive", ok: true, dive_id: this.diveId, text: null } });
    this.event("info", "dive_ended", `Dive ${this.diveId} ended. Download it from Post-dive.`);
    this.diveId = null;
    this.mode = "SAFE";
    this.transect = null;
    this.floatingUp = false;
    this.depth = 0;
    this.speed = 0;
    this.flags.clear();
  }

  // --- Test hooks (Settings page) -------------------------------------------

  inject(kind: MockInjection) {
    switch (kind) {
      case "battery_low":
        this.driveV = 13.95;
        break;
      case "battery_empty":
        this.driveV = 13.1;
        break;
      case "humidity":
        this.humidity += 7;
        break;
      case "vision_crash":
        this.setService("laris-vision", false);
        this.event("warn", "service_down", "The vision service stopped. Telemetry and control continue.");
        break;
      case "reef_rise":
        this.reefBump = 0.5;
        break;
      default:
        this.injections.add(kind);
    }
  }

  clearInjections() {
    this.injections.clear();
    this.reefBump = 0;
  }

  restartService(name: string) {
    const svc = this.services.find((s) => s.name === name);
    if (!svc) return;
    svc.up = false;
    setTimeout(() => {
      svc.up = true;
      svc.restarts += 1;
      this.event("info", "service_restarted", `${name} restarted.`);
      this.emitHealth();
    }, 2500);
    this.emitHealth();
  }

  private setService(name: string, up: boolean) {
    const svc = this.services.find((s) => s.name === name);
    if (svc) svc.up = up;
  }

  // --- Simulation ------------------------------------------------------------

  private reefAt(along: number) {
    // Bump that rises then decays, so "reef_rise" exercises the standoff floor.
    return reefDepthAt(along) - this.reefBump;
  }

  private tick() {
    const now = Date.now();
    const dt = Math.min(0.5, (now - this.lastTick) / 1000);
    this.lastTick = now;
    this.reefBump = Math.max(0, this.reefBump - dt * 0.05);

    this.watchdog(now);

    // Heading and speed targets by mode.
    let speedTarget = 0;
    if (this.floatingUp || this.mode === "SAFE") {
      speedTarget = 0;
    } else if (this.mode === "STABILIZE") {
      speedTarget = this.nudge.surge * 0.35;
      this.heading = wrapHeading(this.heading + this.nudge.yaw_rate * 15 * dt);
      this.standoffTarget = clamp(this.standoffTarget + this.nudge.heave_rate * 0.2 * dt, 1.0, 2.0);
    } else if (this.mode === "TRANSECT" && this.transect) {
      speedTarget = 0.25;
      const err = ((this.transect.heading - this.heading + 540) % 360) - 180;
      this.heading = wrapHeading(this.heading + clamp(err, -10 * dt, 10 * dt) + gaussian(this.rand) * 0.05);
      if (this.along - this.transect.startAlong >= this.transect.length) {
        this.setMode("STABILIZE");
        this.event("info", "transect_complete", "Transect complete. LARIS stopped at the end point.");
      }
    }
    this.speed += (speedTarget - this.speed) * Math.min(1, dt * 1.5);
    if (Math.abs(this.speed) < 0.002) this.speed = 0;

    // Horizontal motion.
    const step = this.speed * dt;
    if (step !== 0) {
      const p = destinationPoint(this.lat, this.lon, this.speed >= 0 ? this.heading : wrapHeading(this.heading + 180), Math.abs(step));
      this.lat = p.lat;
      this.lon = p.lon;
      this.along += Math.abs(step);
      if (this.submerged) this.area += Math.abs(step) * this.cfg.survey.swathWidthM;
    }

    // Vertical motion.
    const reef = this.reefAt(this.along);
    if (this.floatingUp || this.mode === "SURFACE") {
      const rate = this.mode === "SURFACE" && !this.floatingUp ? 0.3 : 0.15;
      this.depth = Math.max(0, this.depth - rate * dt);
      if (this.mode === "SURFACE" && this.depth === 0) {
        this.setMode("SAFE");
        this.event("info", "surfaced", "LARIS reached the surface.");
      }
    } else if (this.mode !== "SAFE") {
      const currentStandoff = reef - this.depth;
      let target = reef - this.standoffTarget;
      if (this.flags.has("standoff_floor")) target = reef - this.standoffTarget - 0.05;
      if (this.flags.has("stereo_invalid_climb")) target = this.depth - 0.1 * dt;
      if (this.mode === "TRANSECT" && this.speed < 0.05 && this.depth < target) target = this.depth; // never descend when slow
      target = Math.min(target, 10);
      const maxRate = currentStandoff < 1.0 ? 0.4 : 0.2;
      this.depth = clamp(this.depth + clamp(target - this.depth, -maxRate * dt, maxRate * dt), 0, 10.5);
    }

    const stereoOk = this.submerged && !this.injections.has("stereo_loss");
    this.standoff = stereoOk ? reef - this.depth + gaussian(this.rand) * 0.008 : null;

    // Lamps stay off until submerged (Handoff 4.6).
    const autoLamp = 55 + this.depth * 3;
    // Handoff 7: every dive-ending failsafe also turns the lamps off.
    this.lamp =
      this.submerged && !this.floatingUp && !this.flags.has("leak") ? (this.lampOverride ?? autoLamp) : 0;

    // Power.
    const thrustLoad = Math.abs(this.speed) * 60 + (this.submerged ? 8 : 0);
    const driveA = 1.2 + thrustLoad + this.lamp * 0.05;
    const logicA = 2.4;
    this.driveWh += (this.driveV * driveA * dt) / 3600;
    this.logicWh += (this.logicV * logicA * dt) / 3600;
    if (this.submerged) {
      this.driveV -= dt * 0.00065; // about 82 min from 16.4 to 13.2 V
      this.logicV -= dt * 0.00015;
    }

    // Slow sensors.
    this.temp += (28.6 + 0.2 * Math.sin(this.along / 8) - this.temp) * 0.05 + gaussian(this.rand) * 0.01;
    this.dox += (6.2 + 0.3 * Math.sin(this.along / 11) - this.dox) * 0.02 + gaussian(this.rand) * 0.005;

    // Vision.
    this.frameId += 1;
    const detections: Detection[] = [];
    this.scene.ensure(this.along);
    const projected = this.visionUp && this.submerged && this.standoff !== null ? this.scene.project(this.along, this.standoff) : [];
    this.lastProjected = projected;
    for (const o of projected) {
      const conf = clamp(o.baseConf + gaussian(this.rand) * 0.02, 0.3, 0.99);
      detections.push({
        class_id: LABELS.indexOf(o.label),
        label: o.label,
        confidence: Math.round(conf * 100) / 100,
        box: [o.x, o.y, o.w, o.h],
        track_id: o.id,
        range_m: Math.round(o.range * 100) / 100,
      });
      if (!this.seenIds.has(o.id) && this.diveId !== null) {
        this.seenIds.add(o.id);
        const p = destinationPoint(this.lat, this.lon, this.heading, o.along - this.along);
        this.sightings.push({ track_id: o.id, label: o.label as Label, along: o.along, lat: p.lat, lon: p.lon, source: "live" });
        if (o.label === "cots") this.cotsIds.add(o.id);
      }
    }

    const tapeInView = this.mode === "TRANSECT" && this.along % 9 < 7 && this.visionUp;
    const turb = 0.2 + 0.03 * Math.sin(this.along / 5) + gaussian(this.rand) * 0.005;

    if (this.diveId !== null && this.submerged && now - this.lastSampleAt > 500) {
      this.lastSampleAt = now;
      this.samples.push({
        along: this.along,
        lat: this.lat,
        lon: this.lon,
        reef,
        standoff: this.standoff ?? NaN,
        temp: this.temp,
        dox: this.dox,
        turb,
        lamp: this.lamp,
      });
    }

    const surge = (this.speed / 0.35) * 70;
    const yaw = this.nudge.yaw_rate * 30;
    const heave = this.mode === "SAFE" || this.floatingUp ? 0 : -18;
    const payload: TelemetryPayload = {
      timestamp: now / 1000,
      frame_id: this.frameId,
      mode: this.mode,
      mission: this.mission,
      dive_id: this.diveId,
      depth_m: Math.round(clamp(this.depth, 0, 15) * 100) / 100,
      commanded_standoff_m: Math.round(this.standoffTarget * 100) / 100,
      standoff_m: this.standoff === null ? null : Math.round(this.standoff * 1000) / 1000,
      stereo_valid: stereoOk,
      reef_depth_m: stereoOk ? Math.round(reef * 100) / 100 : null,
      speed_mps: this.submerged ? Math.round(this.speed * 1000) / 1000 : null,
      vo_quality: this.submerged ? 0.8 : null,
      heading_deg: Math.round(this.heading * 10) / 10 % 360,
      attitude: { roll_deg: gaussian(this.rand) * 0.4, pitch_deg: 1.2 + gaussian(this.rand) * 0.4, yaw_deg: this.heading },
      tape_in_view: tapeInView,
      tape_offset_px: tapeInView ? Math.round(gaussian(this.rand) * 12) : null,
      water_temp_c: this.submerged ? Math.round(this.temp * 100) / 100 : null,
      dissolved_oxygen_mg_l: this.submerged ? Math.round(this.dox * 100) / 100 : null,
      internal_humidity_pct: Math.round(this.humidity * 10) / 10,
      drive_pack: { voltage_v: round2(this.driveV), current_a: round2(driveA), energy_wh: round2(this.driveWh) },
      logic_pack: { voltage_v: round2(this.logicV), current_a: logicA, energy_wh: round2(this.logicWh) },
      leak_detected: this.injections.has("leak"),
      lamp_pct: Math.round(this.lamp),
      turbidity_rms: this.submerged ? Math.round(turb * 1000) / 1000 : null,
      thrusters: {
        v1_pct: clamp(heave, -100, 100),
        v2_pct: clamp(heave, -100, 100),
        v3_pct: clamp(heave * 0.5, -100, 100),
        h1_pct: clamp(surge + yaw, -100, 100),
        h2_pct: clamp(surge - yaw, -100, 100),
      },
      along_track_m: Math.round(this.along * 100) / 100,
      est_lat: this.lat,
      est_lon: this.lon,
      cots_count: this.cotsIds.size,
      area_surveyed_m2: Math.round(this.area * 10) / 10,
      failsafe_flags: [...this.flags],
      detections,
    };
    this.emit({ type: "telemetry", data: payload });
  }

  /** Failsafe watchdog in the order of Handoff 7. */
  private watchdog(now: number) {
    const raise = (flag: string, level: EventMessage["level"], text: string, endsDive = false) => {
      if (this.flags.has(flag)) return;
      this.flags.add(flag);
      this.event(level, flag, text, endsDive);
      if (endsDive) this.endDiveByFailsafe();
    };
    const clear = (flag: string) => this.flags.delete(flag);
    const cellV = this.driveV / this.cfg.survey.drivePackCells;
    const diving = this.diveId !== null && this.mode !== "SAFE";

    if (this.injections.has("leak")) raise("leak", "alarm", "Leak detected. Thrusters stopped, lamps off, floating up.", true);
    if (diving && now - this.lastControlAt > 2000) raise("tether_lost", "alarm", "Tether link lost for 2 s. Thrusters stopped, floating up.", true);
    if (cellV <= 3.3) raise("batt_end", "alarm", "Drive pack at 3.3 V per cell. Dive ended, floating up.", true);
    else if (cellV <= 3.5) raise("batt_warn", "warn", "Drive pack at 3.5 V per cell. Finish the pass soon.");
    if (this.humidity > 46) raise("humidity_warn", "warn", "Internal humidity rose more than 5 points since the dive started.");
    if (this.depth >= 10) raise("depth_limit", "warn", "At the 10 m depth limit.");
    else clear("depth_limit");

    if (this.submerged && this.standoff !== null && this.standoff < 1.0) raise("standoff_floor", "warn", "Standoff under 1.00 m. Climbing.");
    else if (this.standoff !== null && this.standoff >= this.standoffTarget - 0.02) clear("standoff_floor");

    if (this.submerged && this.injections.has("stereo_loss")) {
      this.stereoLostAt ??= now;
      if (now - this.stereoLostAt > 1000) raise("stereo_invalid_climb", "warn", "No reef distance for 1 s. Climbing at 0.1 m/s.");
    } else {
      this.stereoLostAt = null;
      clear("stereo_invalid_climb");
    }
    if (this.mode === "TRANSECT" && this.submerged && this.speed < 0.05 && this.along - (this.transect?.startAlong ?? 0) > 0.5) this.flags.add("slow_hold");
    else this.flags.delete("slow_hold");
  }

  private endDiveByFailsafe() {
    this.floatingUp = true;
    this.mode = "SAFE";
    this.transect = null;
    this.speed = 0;
  }

  private event(level: EventMessage["level"], code: string, text: string, endsDive = false) {
    this.emit({ type: "event", data: { timestamp: Date.now() / 1000, level, code, text, ends_dive: endsDive, value: null } });
  }

  private emitHealth() {
    this.emit({
      type: "health",
      data: {
        timestamp: Date.now() / 1000,
        services: this.services.map((s) => ({ ...s, detail: s.up ? "running" : "stopped" })),
        soc_temp_c: round2((this.submerged ? 55 : 49) + gaussian(this.rand) * 0.4),
        hailo_temp_c: round2((this.submerged ? 52 : 47) + gaussian(this.rand) * 0.4),
        inference_fps: this.visionUp ? (this.submerged ? round2(14 + gaussian(this.rand) * 0.6) : 1) : 0,
        cpu_pct: round2(38 + gaussian(this.rand) * 3),
        disk_free_gb: 212.4,
        hailort_version: "simulated",
        model_version: "laris_yolov8s (simulated)",
        compass_calibrated: true,
        stereo_calibration_date: "simulated",
      },
    });
  }

  private emitTopside() {
    const range = this.launch ? haversine(this.launch, { lat: this.lat, lon: this.lon }) : this.along;
    const a = this.standoff ?? this.standoffTarget;
    const slack = Math.max(0, Math.min(0.5 + 0.03 * range, 2 * (a - 0.5)));
    const target = range + this.depth + slack + L0;
    const err = target - this.reelPayout;
    this.reelPayout += clamp(err, -0.06, 0.12);
    const reelMode = this.mode === "SURFACE" ? "TAKE_UP" : this.diveId === null ? "HOLD" : Math.abs(err) > 0.5 && err > 0 ? "PAY_OUT" : "FOLLOW";
    const t = Date.now() / 1000;
    this.emit({
      type: "topside",
      data: {
        timestamp: t,
        tether_link_ok: true,
        map_tiles_loaded: true,
        reel: {
          connected: true,
          mode: reelMode,
          payout_m: round2(this.reelPayout),
          target_m: round2(target),
          tension_n: round2(1.4 + this.depth * 0.06 + Math.abs(this.speed) * 2 + gaussian(this.rand) * 0.08),
          alarm: false,
        },
        gps: {
          timestamp: t,
          lat: this.cfg.map.defaultLat + gaussian(this.rand) * 2e-6,
          lon: this.cfg.map.defaultLon + gaussian(this.rand) * 2e-6,
          satellites: 9,
          hdop: 0.9,
        },
      },
    });
  }

  /** Scene snapshot for the simulated camera feed. */
  cameraView() {
    return {
      along: this.along,
      speed: this.speed,
      depth: this.depth,
      standoff: this.standoff ?? this.standoffTarget,
      lamp: this.lamp,
      submerged: this.submerged,
      visionUp: this.visionUp,
      at: this.lastTick,
      limits: viewLimits(this.standoff ?? this.standoffTarget),
    };
  }
}

function round2(v: number) {
  return Math.round(v * 100) / 100;
}

function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371008.8;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
