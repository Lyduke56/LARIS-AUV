"use client";

import { useMemo, useState } from "react";
import L from "leaflet";
import { Marker, Polygon, Polyline, Tooltip } from "react-leaflet";
import { BOAT_SYMBOL, cotsSymbol, debrisSymbol, errorBand, offset, POSITION_SYMBOL, ticksAlong, vehicleSymbol, type LatLon } from "@/lib/chart";
import { destinationPoint } from "@/lib/domain";
import { CLASS_STYLE } from "@/lib/palette";
import { useLaris } from "@/lib/store";
import { TOKENS } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { FollowPoint, MapFrame } from "./MapFrame";

const icon = (html: string, w: number, h: number) => L.divIcon({ className: "", html, iconSize: [w, h], iconAnchor: [w / 2, h / 2] });

/**
 * The live map as a nautical chart: launch fix, planned transect with 5 m
 * ticks, the estimated track with its widening error band, LARIS, the boat,
 * and COTS and debris where they were seen. All positions are estimates.
 */
export default function LiveMapInner() {
  const cfg = useLaris((s) => s.config);
  const launch = useLaris((s) => s.launchFix);
  const plan = useLaris((s) => s.plan);
  const track = useLaris((s) => s.track);
  const marks = useLaris((s) => s.marks);
  const gps = useLaris((s) => s.topside?.gps ?? null);
  const lat = useLaris((s) => s.telemetry?.est_lat ?? null);
  const lon = useLaris((s) => s.telemetry?.est_lon ?? null);
  const heading = useLaris((s) => s.telemetry?.heading_deg ?? 0);
  const [follow, setFollow] = useState(true);

  const startLat = launch?.lat ?? cfg.map.defaultLat;
  const startLon = launch?.lon ?? cfg.map.defaultLon;
  const start = useMemo<LatLon>(() => [startLat, startLon], [startLat, startLon]);
  const planned = useMemo(() => {
    const end = destinationPoint(start[0], start[1], plan.transectHeadingDeg, plan.transectLengthM);
    return [start, [end.lat, end.lon]] as LatLon[];
  }, [start, plan.transectHeadingDeg, plan.transectLengthM]);
  const ticks = useMemo(
    () => ticksAlong(start, plan.transectHeadingDeg, plan.transectLengthM, cfg.survey.segmentLengthM),
    [start, plan.transectHeadingDeg, plan.transectLengthM, cfg.survey.segmentLengthM],
  );
  const trackLL = useMemo(() => track.map((p) => [p.lat, p.lon] as LatLon), [track]);
  const band = useMemo(() => errorBand(trackLL, cfg.map.positionErrorBaseM, cfg.map.positionErrorPerM), [trackLL, cfg.map]);
  const vehicle = useMemo<LatLon | null>(() => (lat !== null && lon !== null ? [lat, lon] : null), [lat, lon]);
  const headingLine = useMemo(() => (vehicle ? [vehicle, offset(vehicle, heading, 2.5)] : null), [vehicle, heading]);

  const launchIcon = useMemo(() => icon(POSITION_SYMBOL, 22, 22), []);
  const boatIcon = useMemo(() => icon(BOAT_SYMBOL, 26, 16), []);
  const vehicleIcon = useMemo(() => icon(vehicleSymbol(), 34, 34), []);
  const cotsIcon = useMemo(() => icon(cotsSymbol(CLASS_STYLE.cots.color), 18, 16), []);
  const debrisIcon = useMemo(() => icon(debrisSymbol(CLASS_STYLE.marine_debris.color), 14, 14), []);

  // Leaflet writes colors as SVG attributes, so pass resolved values.
  const ink = TOKENS.ink;
  const fixTime = launch?.at ? new Date(launch.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;

  return (
    <section className="panel" aria-labelledby="map-title">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-2">
        <h2 id="map-title" className="panel-title">
          Position <span className="text-base font-normal text-ink-2">(estimated)</span>
        </h2>
        <button
          type="button"
          aria-pressed={follow}
          onClick={() => setFollow((v) => !v)}
          className={cn(
            "h-11 rounded-[var(--radius-control)] border px-3 text-sm font-semibold transition-colors",
            follow ? "border-signal bg-signal text-on-signal" : "border-white/20 bg-white/[0.04] text-ink hover:bg-white/[0.08]",
          )}
        >
          Follow LARIS
        </button>
      </header>
      <div className="p-3">
        <MapFrame center={start} zoom={cfg.map.defaultZoom} className="h-80">
          {band.length > 2 && <Polygon positions={band} pathOptions={{ stroke: false, fillColor: ink, fillOpacity: 0.12 }} />}
          <Polyline positions={planned} pathOptions={{ color: ink, weight: 2, opacity: 1 }}>
            <Tooltip sticky>
              Planned transect: {plan.transectLengthM} m at {plan.transectHeadingDeg} deg
            </Tooltip>
          </Polyline>
          {ticks.map((t, i) => (
            <Polyline key={i} positions={t} pathOptions={{ color: ink, weight: 2, opacity: 1 }} />
          ))}
          {trackLL.length > 1 && (
            <Polyline positions={trackLL} pathOptions={{ color: ink, weight: 2.5, dashArray: "6 5", opacity: 1 }}>
              <Tooltip sticky>Estimated track</Tooltip>
            </Polyline>
          )}
          <Marker position={start} icon={launchIcon}>
            <Tooltip permanent direction="top" offset={[0, -10]} className="chart-label">
              Launch{fixTime ? ` ${fixTime}` : ""}
            </Tooltip>
          </Marker>
          {gps && (
            <Marker position={[gps.lat, gps.lon]} icon={boatIcon}>
              <Tooltip permanent direction="left" offset={[-14, 0]} className="chart-label">
                Boat
              </Tooltip>
            </Marker>
          )}
          {Object.entries(marks).map(([id, m]) =>
            m.lat != null && m.lon != null && (m.label === "cots" || m.label === "marine_debris") ? (
              <Marker key={id} position={[m.lat, m.lon]} icon={m.label === "cots" ? cotsIcon : debrisIcon}>
                <Tooltip>
                  {m.label === "cots" ? "COTS" : "Debris"} at {m.along.toFixed(1)} m along (estimated)
                </Tooltip>
              </Marker>
            ) : null,
          )}
          {headingLine && <Polyline positions={headingLine} pathOptions={{ color: ink, weight: 2, opacity: 1 }} />}
          {vehicle && (
            <Marker position={vehicle} icon={vehicleIcon}>
              <Tooltip permanent direction="bottom" offset={[0, 16]} className="chart-label">
                LARIS
              </Tooltip>
            </Marker>
          )}
          <FollowPoint point={vehicle} follow={follow} />
        </MapFrame>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-rule px-4 py-2 text-[13px] text-ink-2">
        <span className="flex items-center gap-1.5">
          <span dangerouslySetInnerHTML={{ __html: POSITION_SYMBOL }} /> Launch fix
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-6 bg-ink" /> Planned, ticks every {cfg.survey.segmentLengthM} m
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-6 border-t-2 border-dashed border-ink" /> Estimated track
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-6 bg-ink/15" /> Possible error, grows with distance
        </span>
        <span className="flex items-center gap-1.5">
          <span dangerouslySetInnerHTML={{ __html: cotsSymbol(CLASS_STYLE.cots.color) }} /> COTS
        </span>
        <span className="flex items-center gap-1.5">
          <span dangerouslySetInnerHTML={{ __html: debrisSymbol(CLASS_STYLE.marine_debris.color) }} /> Debris
        </span>
      </div>
    </section>
  );
}
