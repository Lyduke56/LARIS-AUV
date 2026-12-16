"use client";

import { useEffect, useRef, useState } from "react";
import { compassPoint } from "@/lib/domain";
import { useLaris } from "@/lib/store";

const SPAN = 120; // degrees shown across the tape
const CARDINAL: Record<number, string> = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };

/**
 * Heading tape above the video: 10 degree ticks, cardinal letters, a fixed
 * center pointer, and the set heading as a signal caret. Tape lock is said in
 * words beside it, never with an icon alone.
 */
export function HeadingTape() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const heading = useLaris((s) => s.telemetry?.heading_deg ?? null);
  const tapeInView = useLaris((s) => s.telemetry?.tape_in_view ?? null);
  const setHeading = useLaris((s) => s.plan.transectHeadingDeg);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = 48;
  const pxPerDeg = w / SPAN;
  const h = heading ?? 0;
  const rel = (deg: number) => ((((deg - h) % 360) + 540) % 360) - 180; // -180..180
  const ticks: number[] = [];
  for (let d = Math.ceil((h - SPAN / 2) / 10) * 10; d <= h + SPAN / 2; d += 10) ticks.push(((d % 360) + 360) % 360);
  const setRel = rel(setHeading);
  const setVisible = Math.abs(setRel) <= SPAN / 2;

  const lock = tapeInView === null ? "--" : tapeInView ? "Following tape" : "Holding heading";

  return (
    <div className="flex items-stretch border-b border-rule">
      <div ref={ref} className="relative min-w-0 flex-1 overflow-hidden bg-panel" style={{ height: H }}>
        {w > 0 && (
          <svg width={w} height={H} aria-hidden className="block">
            {ticks.map((d) => {
              const xx = w / 2 + rel(d) * pxPerDeg;
              const label = CARDINAL[d];
              const major = d % 30 === 0;
              return (
                <g key={d}>
                  <line x1={xx} x2={xx} y1={H} y2={H - (major ? 14 : 8)} stroke="var(--ink)" strokeWidth={major ? 2 : 1} />
                  {(label || major) && (
                    <text
                      x={xx}
                      y={18}
                      textAnchor="middle"
                      fontSize={label ? 16 : 13}
                      fontWeight={label ? 700 : 400}
                      fontFamily="var(--font-sans)"
                      fill={label ? "var(--ink)" : "var(--ink-2)"}
                    >
                      {label ?? String(d).padStart(3, "0")}
                    </text>
                  )}
                </g>
              );
            })}
            {setVisible && (
              <path d={`M ${w / 2 + setRel * pxPerDeg - 8} ${H} l 8 -12 l 8 12 Z`} fill="var(--signal)" />
            )}
            <path d={`M ${w / 2 - 8} 0 l 8 12 l 8 -12 Z`} fill="var(--ink)" />
            <line x1={w / 2} x2={w / 2} y1={10} y2={H} stroke="var(--ink)" strokeWidth={2} />
          </svg>
        )}
      </div>
      <div className="flex shrink-0 flex-col justify-center border-l border-rule bg-panel px-4 text-right">
        <span className="value text-xl leading-6 text-ink">
          {heading === null ? "---" : String(Math.round(h) % 360).padStart(3, "0")}
          <span className="font-sans text-sm text-ink-2"> deg {heading === null ? "" : compassPoint(h)}</span>
        </span>
        <span className="text-sm font-semibold text-ink">{lock}</span>
      </div>
      <span className="sr-only">
        Heading {heading === null ? "unknown" : Math.round(h)} degrees. Set heading {setHeading} degrees. {lock}.
      </span>
    </div>
  );
}
