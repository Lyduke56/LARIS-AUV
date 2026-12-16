// Segment geometry for the heatmap. Builds the transect line from the launch
// fix, heading and length, then slices it per segment with Turf. When the
// topside API serves the real dead-reckoned track, pass it in as `track`.

import { lineSliceAlong, lineString } from "@turf/turf";
import type { DiveReport } from "@/contracts";
import { destinationPoint } from "./domain";

export type SegmentGeometry = { index: number; coords: [number, number][] }; // [lat, lon]

export function segmentGeometry(report: DiveReport, track?: [number, number][]): SegmentGeometry[] {
  const d = report.dive;
  if (d.launch_lat == null || d.launch_lon == null) return [];
  const heading = d.transect_heading_deg ?? 0;
  const length = Math.max(report.segments.at(-1)?.end_m ?? 0, d.length_m, 0.1);
  const pts: [number, number][] =
    track && track.length > 1
      ? track
      : [0, length].map((a) => {
          const p = destinationPoint(d.launch_lat!, d.launch_lon!, heading, a);
          return [p.lat, p.lon];
        });
  const line = lineString(pts.map(([lat, lon]) => [lon, lat]));
  return report.segments.map((s) => {
    const slice = lineSliceAlong(line, s.start_m / 1000, Math.max(s.start_m + 0.01, s.end_m) / 1000, { units: "kilometers" });
    return { index: s.index, coords: slice.geometry.coordinates.map(([lon, lat]) => [lat, lon] as [number, number]) };
  });
}
