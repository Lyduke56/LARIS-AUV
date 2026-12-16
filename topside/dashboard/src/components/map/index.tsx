"use client";

import dynamic from "next/dynamic";

// Leaflet reads `window` when imported, so the maps render only in the browser.
const Loading = () => <div className="panel flex h-72 items-center justify-center text-base text-ink-2">Loading the map.</div>;

export const LiveMap = dynamic(() => import("./LiveMapInner"), { ssr: false, loading: Loading });
export const SegmentMap = dynamic(() => import("./SegmentMapInner"), { ssr: false, loading: Loading });
