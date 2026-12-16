"use client";

import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import L from "leaflet";
import { MapContainer, ScaleControl, TileLayer, useMap } from "react-leaflet";
import type { LatLngBoundsExpression, LatLngExpression } from "leaflet";
import { topsideUrl } from "@/lib/config";
import { useLaris } from "@/lib/store";
import { cn } from "@/lib/utils";

const BLANK_TILE = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * Leaflet map on offline MBTiles from the topside API (Handoff 10.2), styled
 * on the dark theme. With no tiles it draws a faint grid on navy and says so.
 */
export function MapFrame({
  center,
  zoom,
  children,
  className = "h-80",
}: {
  center: LatLngExpression;
  zoom: number;
  children?: React.ReactNode;
  className?: string;
}) {
  const cfg = useLaris((s) => s.config);
  const tilesLoaded = useLaris((s) => s.topside?.map_tiles_loaded ?? false);
  const showTiles = cfg.source === "live" && tilesLoaded;
  return (
    <div className={cn("relative overflow-hidden rounded-[var(--radius-lg)] border border-rule bg-[var(--map-bg)]", className)}>
      <MapContainer center={center} zoom={zoom} maxZoom={22} className="size-full" attributionControl={false}
        zoomSnap={0.5}
        zoomAnimation={false}
        fadeAnimation={false}
        markerZoomAnimation={false}
      >
        {showTiles ? (
          <TileLayer url={topsideUrl(cfg, cfg.map.tiles)} maxZoom={22} maxNativeZoom={20} errorTileUrl={BLANK_TILE} />
        ) : (
          <ChartGrid />
        )}
        <ScaleControl position="bottomleft" imperial={false} />
        {children}
      </MapContainer>
      {!showTiles && (
        <div className="pointer-events-none absolute top-2 right-2 z-[500] max-w-[60%] rounded-[var(--radius-tag)] border border-rule bg-popover px-2 py-1 text-[13px] text-ink">
          {cfg.source === "mock" ? "Simulated: no map tiles" : "No map tiles loaded. Positions are drawn on a plain grid."}
        </div>
      )}
    </div>
  );
}

class ChartGridLayer extends L.GridLayer {
  protected createTile(): HTMLElement {
    const d = document.createElement("div");
    d.style.boxSizing = "border-box";
    d.style.borderRight = "1px solid rgba(125, 211, 252, 0.08)";
    d.style.borderBottom = "1px solid rgba(125, 211, 252, 0.08)";
    return d;
  }
}

/** A faint grid that pans and zooms with the map. */
function ChartGrid() {
  const map = useMap();
  useEffect(() => {
    const layer = new ChartGridLayer({ tileSize: 128 });
    layer.addTo(map);
    return () => {
      layer.remove();
    };
  }, [map]);
  return null;
}

/** Fit the view whenever `bounds` changes identity (memoize it in the parent). */
export function FitBounds({ bounds }: { bounds: LatLngBoundsExpression | null }) {
  const map = useMap();
  useEffect(() => {
    if (bounds) map.fitBounds(bounds, { padding: [48, 48], maxZoom: 22, animate: false });
  }, [map, bounds]);
  return null;
}

export function FollowPoint({ point, follow }: { point: [number, number] | null; follow: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (follow && point) map.panTo(point, { animate: false });
  }, [map, point, follow]);
  return null;
}
