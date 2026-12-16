/* Generated from contracts/laris_contracts by contracts/scripts/gen_ts.py. Do not edit. */

export interface LarisContracts {
  AckEnvelope?: AckEnvelope;
  AckMessage?: AckMessage;
  Attitude?: Attitude;
  CombinedOutbreak?: CombinedOutbreak;
  ControlCommand?: ControlCommand;
  CotsMarker?: CotsMarker;
  Detection?: Detection;
  DiveReport?: DiveReport;
  DiveSummary?: DiveSummary;
  EventEnvelope?: EventEnvelope;
  EventMessage?: EventMessage;
  GpsFix?: GpsFix;
  HealthEnvelope?: HealthEnvelope;
  HealthStatus?: HealthStatus;
  PackState?: PackState;
  PostDiveJob?: PostDiveJob;
  ReelState?: ReelState;
  SegmentReport?: SegmentReport;
  ServiceStatus?: ServiceStatus;
  SetpointNudge?: SetpointNudge;
  TelemetryEnvelope?: TelemetryEnvelope;
  TelemetryPayload?: TelemetryPayload;
  ThrusterState?: ThrusterState;
  TopsideEnvelope?: TopsideEnvelope;
  TopsideStatus?: TopsideStatus;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "AckEnvelope".
 */
export interface AckEnvelope {
  type: "ack";
  data: AckMessage;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "AckMessage".
 */
export interface AckMessage {
  command: string;
  ok: boolean;
  dive_id: number | null;
  text: string | null;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "Attitude".
 */
export interface Attitude {
  roll_deg: number;
  pitch_deg: number;
  yaw_deg: number;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "CombinedOutbreak".
 */
export interface CombinedOutbreak {
  dives: number[];
  total_cots: number;
  combined_area_m2: number;
  min_area_m2: number;
  density_per_ha: number | null;
  threshold_per_ha: number;
  upper_per_ha: number;
  status: "insufficient_area" | "below_threshold" | "flag";
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "ControlCommand".
 */
export interface ControlCommand {
  type:
    | "nudge"
    | "set_mode"
    | "set_mission"
    | "start_transect"
    | "set_standoff"
    | "set_launch_fix"
    | "lamp_override"
    | "heartbeat"
    | "start_dive"
    | "end_dive";
  nudge?: SetpointNudge | null;
  mode?: ("STABILIZE" | "TRANSECT" | "SURFACE") | null;
  mission?: ("REEF_ASSESSMENT" | "COTS_FLAGGING") | null;
  transect_length_m?: number | null;
  transect_heading_deg?: number | null;
  standoff_m?: number | null;
  launch_lat?: number | null;
  launch_lon?: number | null;
  lamp_pct?: number | null;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "SetpointNudge".
 */
export interface SetpointNudge {
  surge: number;
  heave_rate: number;
  yaw_rate: number;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "CotsMarker".
 */
export interface CotsMarker {
  track_id: number;
  along_track_m: number;
  est_lat: number | null;
  est_lon: number | null;
  source: "live" | "sahi";
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "Detection".
 */
export interface Detection {
  class_id: number;
  label: "healthy_coral" | "bleached_coral" | "cots" | "marine_debris";
  confidence: number;
  /**
   * @minItems 4
   * @maxItems 4
   */
  box: [number, number, number, number];
  track_id: number | null;
  range_m: number | null;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "DiveReport".
 */
export interface DiveReport {
  dive: DiveSummary;
  segment_length_m: number;
  segments: SegmentReport[];
  cots: CotsMarker[];
  total_cots: number;
  area_m2: number;
  density_per_ha: number | null;
  sahi_added: number;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "DiveSummary".
 */
export interface DiveSummary {
  id: number;
  started_at: number;
  ended_at: number | null;
  mission: "REEF_ASSESSMENT" | "COTS_FLAGGING";
  launch_lat: number | null;
  launch_lon: number | null;
  transect_heading_deg: number | null;
  length_m: number;
  downloaded: boolean;
  analysed: boolean;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "SegmentReport".
 */
export interface SegmentReport {
  index: number;
  start_m: number;
  end_m: number;
  est_lat: number | null;
  est_lon: number | null;
  mean_reef_depth_m: number | null;
  commanded_standoff_m: number;
  mean_standoff_m: number | null;
  mean_temp_c: number | null;
  mean_do_mg_l: number | null;
  healthy_count: number;
  bleached_count: number;
  bleached_share: number | null;
  cots_count: number;
  debris_count: number;
  mean_turbidity: number | null;
  runoff_flag: boolean;
  mean_lamp_pct: number | null;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "EventEnvelope".
 */
export interface EventEnvelope {
  type: "event";
  data: EventMessage;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "EventMessage".
 */
export interface EventMessage {
  timestamp: number;
  level: "info" | "warn" | "alarm";
  code: string;
  text: string;
  ends_dive: boolean;
  value: number | null;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "GpsFix".
 */
export interface GpsFix {
  timestamp: number;
  lat: number;
  lon: number;
  satellites: number;
  hdop: number | null;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "HealthEnvelope".
 */
export interface HealthEnvelope {
  type: "health";
  data: HealthStatus;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "HealthStatus".
 */
export interface HealthStatus {
  timestamp: number;
  services: ServiceStatus[];
  soc_temp_c: number | null;
  hailo_temp_c: number | null;
  inference_fps: number | null;
  cpu_pct: number | null;
  disk_free_gb: number | null;
  hailort_version: string | null;
  model_version: string | null;
  compass_calibrated: boolean | null;
  stereo_calibration_date: string | null;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "ServiceStatus".
 */
export interface ServiceStatus {
  name: string;
  up: boolean;
  restarts: number;
  detail: string | null;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "PackState".
 */
export interface PackState {
  voltage_v: number;
  current_a: number;
  energy_wh: number;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "PostDiveJob".
 */
export interface PostDiveJob {
  dive_id: number;
  stage: "idle" | "downloading" | "sahi" | "merging" | "heatmap" | "done" | "failed";
  progress: number;
  text: string | null;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "ReelState".
 */
export interface ReelState {
  connected: boolean;
  mode: "FOLLOW" | "PAY_OUT" | "TAKE_UP" | "HOLD" | "FREE_WHEEL";
  payout_m: number;
  target_m: number;
  tension_n: number;
  alarm: boolean;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "TelemetryEnvelope".
 */
export interface TelemetryEnvelope {
  type: "telemetry";
  data: TelemetryPayload;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "TelemetryPayload".
 */
export interface TelemetryPayload {
  timestamp: number;
  frame_id: number;
  mode: "SAFE" | "STABILIZE" | "TRANSECT" | "SURFACE";
  mission: "REEF_ASSESSMENT" | "COTS_FLAGGING";
  dive_id: number | null;
  depth_m: number;
  commanded_standoff_m: number;
  standoff_m: number | null;
  stereo_valid: boolean;
  reef_depth_m: number | null;
  speed_mps: number | null;
  vo_quality: number | null;
  heading_deg: number;
  attitude: Attitude;
  tape_in_view: boolean;
  tape_offset_px: number | null;
  water_temp_c: number | null;
  dissolved_oxygen_mg_l: number | null;
  internal_humidity_pct: number | null;
  drive_pack: PackState;
  logic_pack: PackState;
  leak_detected: boolean;
  lamp_pct: number;
  turbidity_rms: number | null;
  thrusters: ThrusterState;
  along_track_m: number;
  est_lat: number | null;
  est_lon: number | null;
  cots_count: number;
  area_surveyed_m2: number;
  failsafe_flags: string[];
  detections: Detection[];
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "ThrusterState".
 */
export interface ThrusterState {
  v1_pct: number;
  v2_pct: number;
  h1_pct: number;
  h2_pct: number;
  v3_pct: number;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "TopsideEnvelope".
 */
export interface TopsideEnvelope {
  type: "topside";
  data: TopsideStatus;
}
/**
 * This interface was referenced by `LarisContracts`'s JSON-Schema
 * via the `definition` "TopsideStatus".
 */
export interface TopsideStatus {
  timestamp: number;
  reel: ReelState | null;
  gps: GpsFix | null;
  tether_link_ok: boolean;
  map_tiles_loaded: boolean;
}
