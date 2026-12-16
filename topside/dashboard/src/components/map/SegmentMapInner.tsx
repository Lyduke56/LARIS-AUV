"use client";

import { useMemo } from "react";
import L from "leaflet";
import { Marker, Polyline, Tooltip } from "react-leaflet";
import type { DiveReport } from "@/contracts";
import { cotsSymbol, POSITION_SYMBOL } from "@/lib/chart";
import { fmt } from "@/lib/domain";
import { bleachColor, CLASS_STYLE, NO_CORAL_COLOR } from "@/lib/palette";
import { segmentGeometry } from "@/lib/segments";
import { TOKENS } from "@/lib/theme";
import { FitBounds, MapFrame } from "./MapFrame";

const icon = (html: string, w: number, h: number) => L.divIcon({ className: "", html, iconSize: [w, h], iconAnchor: [w / 2, h / 2] });

/** Heatmap cells along the track after the dive: each segment colored by bleached share, edged in the page color. */
export default function SegmentMapInner({ report }: { report: DiveReport }) {
  // A dark edge in the page color keeps neighboring cells apart.
  const edge = TOKENS.deep;
  const geo = useMemo(() => segmentGeometry(report), [report]);
  const bounds = useMemo(() => {
    const all = geo.flatMap((g) => g.coords);
    return all.length ? (all as [number, number][]) : null;
  }, [geo]);
  const center: [number, number] = [report.dive.launch_lat ?? 0, report.dive.launch_lon ?? 0];
  const launchIcon = useMemo(() => icon(POSITION_SYMBOL, 22, 22), []);
  const cotsIcon = useMemo(() => icon(cotsSymbol(CLASS_STYLE.cots.color), 18, 16), []);
  const sahiIcon = useMemo(() => icon(cotsSymbol(CLASS_STYLE.cots.color, true), 18, 16), []);

  return (
    <MapFrame center={center} zoom={20} className="h-96">
      {geo.map((g) => (
        <Polyline key={`edge-${g.index}`} positions={g.coords} pathOptions={{ color: edge, weight: 17, opacity: 1, lineCap: "butt" }} />
      ))}
      {geo.map((g) => {
        const s = report.segments.find((x) => x.index === g.index)!;
        const fill = bleachColor(s.bleached_share);
        return (
          <Polyline
            key={g.index}
            positions={g.coords}
            pathOptions={{
              color: fill ?? NO_CORAL_COLOR,
              weight: 14,
              opacity: 1,
              lineCap: "butt",
              // No coral seen: a broken texture so it never reads as 0% bleached.
              dashArray: fill ? undefined : "3 3",
            }}
          >
            <Tooltip sticky>
              <div className="text-sm">
                <div className="font-semibold">
                  Segment {s.index}: {s.start_m} to {s.end_m} m
                </div>
                <div>
                  Bleached: {s.bleached_share == null ? "no coral seen" : `${Math.round(s.bleached_share * 100)}%`} ({s.healthy_count} healthy, {s.bleached_count} bleached)
                </div>
                <div>
                  COTS {s.cots_count}, debris {s.debris_count}
                  {s.runoff_flag && ", runoff flag"}
                </div>
                <div className="value">
                  {fmt(s.mean_temp_c, 1)} degC, DO {fmt(s.mean_do_mg_l, 1)} mg/L, reef {fmt(s.mean_reef_depth_m, 1)} m
                </div>
              </div>
            </Tooltip>
          </Polyline>
        );
      })}
      {report.dive.launch_lat != null && report.dive.launch_lon != null && (
        <Marker position={[report.dive.launch_lat, report.dive.launch_lon]} icon={launchIcon}>
          <Tooltip permanent direction="left" offset={[-10, 0]} className="chart-label">
            Launch
          </Tooltip>
        </Marker>
      )}
      {report.cots.map((c) =>
        c.est_lat != null && c.est_lon != null ? (
          <Marker key={c.track_id} position={[c.est_lat, c.est_lon]} icon={c.source === "sahi" ? sahiIcon : cotsIcon}>
            <Tooltip>
              COTS at {c.along_track_m} m ({c.source === "sahi" ? "found by SAHI recheck" : "seen live"}, estimated position)
            </Tooltip>
          </Marker>
        ) : null,
      )}
      <FitBounds bounds={bounds} />
    </MapFrame>
  );
}
