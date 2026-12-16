// Segment report building (Handoff 6.6) and CSV export (Handoff 10.4).
// The live post-dive pipeline runs on the topside API; the simulator uses
// buildReport so the post-dive screens show the dive that was just flown.

import type { CombinedOutbreak, CotsMarker, DiveReport, DiveSummary, Label, SegmentReport } from "@/contracts";
import { densityPerHa, outbreakStatus } from "./domain";

export type Sample = {
  along: number;
  lat: number;
  lon: number;
  reef: number;
  standoff: number;
  temp: number;
  dox: number;
  turb: number;
  lamp: number;
};

export type Sighting = {
  track_id: number;
  label: Label;
  along: number;
  lat: number;
  lon: number;
  source: "live" | "sahi";
};

/** Runoff threshold is OPEN until test 2.6.3.5; the simulator uses this value. */
export const MOCK_RUNOFF_THRESHOLD = 0.12;

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function buildReport(
  dive: DiveSummary,
  samples: Sample[],
  sightings: Sighting[],
  opts: { segmentLengthM: number; commandedStandoffM: number; swathWidthM: number; runoffThreshold: number },
): DiveReport {
  const length = Math.max(dive.length_m, ...samples.map((s) => s.along), 0);
  const nSeg = Math.max(1, Math.ceil(length / opts.segmentLengthM));
  const segments: SegmentReport[] = [];

  for (let i = 0; i < nSeg; i++) {
    const start = i * opts.segmentLengthM;
    const end = Math.min(length, start + opts.segmentLengthM);
    const ss = samples.filter((s) => s.along >= start && s.along < end + (i === nSeg - 1 ? 1e-6 : 0));
    const sg = sightings.filter((s) => s.along >= start && s.along < end + (i === nSeg - 1 ? 1e-6 : 0));
    const count = (l: Label) => sg.filter((s) => s.label === l).length;
    const healthy = count("healthy_coral");
    const bleached = count("bleached_coral");
    const mid = ss[Math.floor(ss.length / 2)];
    const turb = mean(ss.map((s) => s.turb));
    segments.push({
      index: i + 1,
      start_m: round(start, 2) ?? 0,
      end_m: round(end, 2) ?? 0,
      est_lat: mid?.lat ?? null,
      est_lon: mid?.lon ?? null,
      mean_reef_depth_m: round(mean(ss.map((s) => s.reef)), 2),
      commanded_standoff_m: opts.commandedStandoffM,
      mean_standoff_m: round(mean(ss.map((s) => s.standoff)), 3),
      mean_temp_c: round(mean(ss.map((s) => s.temp)), 2),
      mean_do_mg_l: round(mean(ss.map((s) => s.dox)), 2),
      healthy_count: healthy,
      bleached_count: bleached,
      bleached_share: healthy + bleached > 0 ? round(bleached / (healthy + bleached), 3) : null,
      cots_count: count("cots"),
      debris_count: count("marine_debris"),
      mean_turbidity: round(turb, 3),
      runoff_flag: turb !== null && turb < opts.runoffThreshold,
      mean_lamp_pct: round(mean(ss.map((s) => s.lamp)), 0),
    });
  }

  const cots: CotsMarker[] = sightings
    .filter((s) => s.label === "cots")
    .map((s) => ({ track_id: s.track_id, along_track_m: round(s.along, 2) ?? 0, est_lat: s.lat, est_lon: s.lon, source: s.source }));
  const area = length * opts.swathWidthM;

  return {
    dive,
    segment_length_m: opts.segmentLengthM,
    segments,
    cots,
    total_cots: cots.length,
    area_m2: round(area, 1) ?? 0,
    density_per_ha: round(densityPerHa(cots.length, area), 1),
    sahi_added: cots.filter((c) => c.source === "sahi").length,
  };
}

export function combineReports(
  reports: DiveReport[],
  opts: { minAreaM2: number; cotsThresholdPerHa: number; cotsUpperPerHa: number },
): CombinedOutbreak {
  const total = reports.reduce((a, r) => a + r.total_cots, 0);
  const area = reports.reduce((a, r) => a + r.area_m2, 0);
  const v = outbreakStatus(total, area, opts.minAreaM2, opts.cotsThresholdPerHa, opts.cotsUpperPerHa);
  return {
    dives: reports.map((r) => r.dive.id),
    total_cots: total,
    combined_area_m2: round(area, 1) ?? 0,
    min_area_m2: opts.minAreaM2,
    density_per_ha: round(v.density, 1),
    threshold_per_ha: opts.cotsThresholdPerHa,
    upper_per_ha: opts.cotsUpperPerHa,
    status: v.status,
  };
}

function round(v: number | null, d: number): number | null {
  if (v === null || Number.isNaN(v)) return null;
  const k = 10 ** d;
  return Math.round(v * k) / k;
}

const csvCell = (v: unknown) => {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

/** Dive report CSV: one row per segment plus a summary block (Handoff 10.4). */
export function reportCsv(report: DiveReport, combined: CombinedOutbreak | null): string {
  const header = [
    "segment",
    "start_m",
    "end_m",
    "est_lat",
    "est_lon",
    "mean_reef_depth_m",
    "commanded_standoff_m",
    "mean_standoff_m",
    "mean_temp_c",
    "mean_do_mg_l",
    "healthy_count",
    "bleached_count",
    "bleached_share",
    "cots_count",
    "debris_count",
    "mean_turbidity",
    "runoff_flag",
    "mean_lamp_pct",
  ];
  const rows = report.segments.map((s) =>
    [
      s.index,
      s.start_m,
      s.end_m,
      s.est_lat?.toFixed(7),
      s.est_lon?.toFixed(7),
      s.mean_reef_depth_m,
      s.commanded_standoff_m,
      s.mean_standoff_m,
      s.mean_temp_c,
      s.mean_do_mg_l,
      s.healthy_count,
      s.bleached_count,
      s.bleached_share,
      s.cots_count,
      s.debris_count,
      s.mean_turbidity,
      s.runoff_flag ? "yes" : "no",
      s.mean_lamp_pct,
    ]
      .map(csvCell)
      .join(","),
  );
  const summary = [
    "",
    "summary",
    `dive_id,${report.dive.id}`,
    `mission,${report.dive.mission}`,
    `positions,estimated (launch GPS + heading + visual odometry)`,
    `total_cots,${report.total_cots}`,
    `area_surveyed_m2,${report.area_m2}`,
    `density_per_ha,${report.density_per_ha ?? ""}`,
    `density_based_on_area_m2,${report.area_m2}`,
    `cots_added_by_sahi,${report.sahi_added}`,
  ];
  if (combined) {
    summary.push(
      `combined_dives,"${combined.dives.join(" ")}"`,
      `combined_cots,${combined.total_cots}`,
      `combined_area_m2,${combined.combined_area_m2}`,
      `combined_density_per_ha,${combined.density_per_ha ?? ""}`,
      `outbreak_status,${combined.status}`,
    );
  }
  return [header.join(","), ...rows, ...summary].join("\n");
}
