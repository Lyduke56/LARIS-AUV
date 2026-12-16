"use client";

import { InstrumentPanel, Reading } from "@/components/common/Reading";
import { RollingValue } from "@/components/common/RollingValue";
import { compassPoint, fmt, outbreakStatus, perCell } from "@/lib/domain";
import { useTelemetryAge } from "@/lib/hooks";
import type { StatusLevel } from "@/lib/palette";
import { useLaris } from "@/lib/store";
import { AttitudeIndicator } from "./AttitudeIndicator";

// Live readings grouped into instrument panels (THEME.md section 5,
// Handoff 10.1). Two dashes in the value's shape mean no valid value.

function useLive() {
  const t = useLaris((s) => s.telemetry);
  const { age, stale } = useTelemetryAge();
  return { t, age, stale: stale && t !== null };
}

const packStatus = (perCellV: number | null): StatusLevel | undefined =>
  perCellV === null ? undefined : perCellV <= 3.3 ? "critical" : perCellV <= 3.5 ? "warning" : undefined;

const packFlag = (perCellV: number | null) => {
  const s = packStatus(perCellV);
  return s === "critical" ? "batt_end" : s === "warning" ? "batt_warn" : undefined;
};

export function PositionPanel() {
  const { t, age, stale } = useLive();
  const flags = t?.failsafe_flags ?? [];
  const q = { stale, ageMs: age };

  const standoffStatus: StatusLevel | undefined =
    t?.standoff_m != null && t.standoff_m < 1.0 ? "critical" : flags.includes("standoff_floor") ? "serious" : undefined;

  return (
    <InstrumentPanel title="Position">
      <Reading label="Depth" value={fmt(t?.depth_m, 2)} unit="m" sub="Limit 10 m" status={flags.includes("depth_limit") ? "serious" : undefined} flag="depth_limit" {...q} />
      <Reading
        label="Standoff"
        value={fmt(t?.standoff_m, 2)}
        unit="m"
        sub={t ? `Set ${t.commanded_standoff_m.toFixed(2)} m. Floor 1.00 m` : "Height of the lowest point above the reef"}
        status={standoffStatus}
        flag="standoff_floor"
        {...q}
      />
      <Reading
        label="Reef depth"
        value={t?.stereo_valid === false ? fmt(null, 2) : fmt(t?.reef_depth_m, 2)}
        unit="m"
        sub={t?.stereo_valid === false ? "Reef not seen by the cameras" : "Under the probes"}
        status={flags.includes("stereo_invalid_climb") ? "warning" : undefined}
        flag="stereo_invalid_climb"
        {...q}
      />
      <Reading
        label="Heading"
        value={t ? Math.round(t.heading_deg % 360).toString().padStart(3, "0") : "---"}
        unit="deg"
        sub={t ? compassPoint(t.heading_deg) : undefined}
        {...q}
      />
      <Reading label="Along the tape" estimated value={fmt(t?.along_track_m, 1)} unit="m" sub={`Speed ${fmt(t?.speed_mps, 2)} m/s`} {...q} />
      <Reading label="Attitude" {...q}>
        <AttitudeIndicator roll={t?.attitude.roll_deg ?? null} pitch={t?.attitude.pitch_deg ?? null} />
      </Reading>
    </InstrumentPanel>
  );
}

export function WaterPanel() {
  const { t, age, stale } = useLive();
  const q = { stale, ageMs: age };
  return (
    <InstrumentPanel title="Water" columns={3}>
      <Reading label="Temperature" value={fmt(t?.water_temp_c, 1)} unit="degC" sub="Median of 3 probes" {...q} />
      <Reading label="Dissolved oxygen" value={fmt(t?.dissolved_oxygen_mg_l, 1)} unit="mg/L" sub="Settles slowly, up to 120 s" {...q} />
      <Reading label="Turbidity" value={fmt(t?.turbidity_rms, 3)} unit="RMS" sub="Image contrast. Lower is murkier" {...q} />
    </InstrumentPanel>
  );
}

export function VehiclePanel() {
  const { t, age, stale } = useLive();
  const survey = useLaris((s) => s.config.survey);
  const flags = t?.failsafe_flags ?? [];
  const q = { stale, ageMs: age };
  const driveCell = t ? perCell(t.drive_pack.voltage_v, survey.drivePackCells) : null;
  const logicCell = t ? perCell(t.logic_pack.voltage_v, survey.logicPackCells) : null;

  return (
    <InstrumentPanel title="Vehicle">
      <Reading
        label={`Drive pack ${survey.drivePackCells}S`}
        value={fmt(t?.drive_pack.voltage_v, 1)}
        unit="V"
        sub={`${fmt(driveCell, 2)} V per cell. ${fmt(t?.drive_pack.current_a, 1)} A`}
        status={packStatus(driveCell)}
        flag={packFlag(driveCell)}
        {...q}
      />
      <Reading
        label={`Logic pack ${survey.logicPackCells}S`}
        value={fmt(t?.logic_pack.voltage_v, 1)}
        unit="V"
        sub={`${fmt(logicCell, 2)} V per cell. ${fmt(t?.logic_pack.current_a, 1)} A`}
        status={packStatus(logicCell)}
        flag={packFlag(logicCell)}
        {...q}
      />
      <Reading
        label="Leak"
        value={t ? (t.leak_detected ? "Wet" : "Dry") : "--"}
        status={t?.leak_detected ? "critical" : undefined}
        flag="leak"
        {...q}
      />
      <Reading
        label="Humidity in hull"
        value={fmt(t?.internal_humidity_pct, 0)}
        unit="%"
        status={flags.includes("humidity_warn") ? "warning" : undefined}
        flag="humidity_warn"
        {...q}
      />
      <Reading
        label="Lamps"
        value={t ? Math.round(t.lamp_pct).toString() : "--"}
        unit="%"
        sub={t && t.depth_m < 0.3 ? "Off until submerged" : undefined}
        {...q}
      />
    </InstrumentPanel>
  );
}

/**
 * Survey readings (Handoff 6.6, gap 5). Raw count and area always shown;
 * density only next to the area it is based on. The outbreak flag needs
 * 0.1 ha across all dives, so it is decided after the dive.
 */
export function SurveyPanel() {
  const { t, age, stale } = useLive();
  const survey = useLaris((s) => s.config.survey);
  const count = t?.cots_count ?? 0;
  const area = t?.area_surveyed_m2 ?? 0;
  const v = outbreakStatus(count, area, survey.minAreaM2, survey.cotsThresholdPerHa, survey.cotsUpperPerHa);
  const q = { stale, ageMs: age };

  return (
    <InstrumentPanel title="Survey" aside={<span className="text-sm text-ink-2">{t?.mission === "COTS_FLAGGING" ? "COTS flagging" : "Reef assessment"}</span>}>
      <Reading label="COTS this dive" sub="Each counted once" {...q}>
        <div className="mt-1 text-2xl leading-8 font-semibold text-ink">
          <RollingValue value={t ? String(count) : "--"} className="value" />
        </div>
      </Reading>
      <Reading label="Area surveyed" estimated value={fmt(t ? area : null, 0)} unit="m2" sub={`Density ${v.density === null ? "--" : fmt(v.density, 0)} per ha over this area only`} {...q} />
      <Reading label="Outbreak status" className="col-span-2" {...q}>
        <div className="mt-1 text-base font-semibold text-ink">Not decided during the dive</div>
        <div className="mt-2 flex justify-between text-[13px] text-ink-2">
          <span>Area toward the 0.1 ha check</span>
          <span className="value">
            {fmt(area, 0)} of {survey.minAreaM2.toLocaleString()} m2
          </span>
        </div>
        <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-well">
          <div className="h-full rounded-full bg-ink-2" style={{ width: `${v.areaProgress * 100}%` }} />
        </div>
        <p className="mt-2 text-[13px] text-ink-2">The flag is checked after the dive, across all dives at this site.</p>
      </Reading>
    </InstrumentPanel>
  );
}
