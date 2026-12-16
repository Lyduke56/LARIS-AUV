// Friendly aliases over the generated contract types.
// Regenerate generated.ts with: python contracts/scripts/gen_ts.py
export type * from "./generated";

import type {
  AckEnvelope,
  ControlCommand,
  Detection,
  EventEnvelope,
  HealthEnvelope,
  TelemetryEnvelope,
  TelemetryPayload,
  TopsideEnvelope,
} from "./generated";

export type TelemetryMode = TelemetryPayload["mode"];
export type Mode = NonNullable<ControlCommand["mode"]>;
export type Mission = TelemetryPayload["mission"];
export type Label = Detection["label"];
export type CommandType = ControlCommand["type"];

export type VehicleEnvelope = TelemetryEnvelope | EventEnvelope | HealthEnvelope | AckEnvelope;
export type AnyEnvelope = VehicleEnvelope | TopsideEnvelope;

export const LABELS: Label[] = ["healthy_coral", "bleached_coral", "cots", "marine_debris"];
