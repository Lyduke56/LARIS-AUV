"use client";

import { useEffect, useRef } from "react";
import { BACKDROP_FPS, CAUSTIC_PERIODS_S, causticOpacity, driftFactor, type BackdropState } from "@/lib/motion";

const TILE = 512;
const TILE_STYLE: React.CSSProperties = {
  backgroundImage: "url(/caustics.webp)",
  backgroundRepeat: "repeat",
  backgroundSize: `${TILE}px ${TILE}px`,
};
// Unit drift directions for the two copies of the tile.
const DIRS: [number, number][] = [
  [0.94, 0.34],
  [-0.55, 0.83],
];

/**
 * The light network the surface throws onto anything under it (THEME.md
 * 10.2). Two copies of one seamless tile drift in different directions at
 * different speeds and add together, so crossings brighten and break apart.
 * Strongest at the top of the page, gone by the lower third. Brightness and
 * drift speed follow the vehicle's depth; the alarm freezes them; Calm and
 * reduced motion stop the drift.
 */
export function Caustics({ state }: { state: BackdropState }) {
  const layerA = useRef<HTMLDivElement>(null);
  const layerB = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const animate = !state.calm && !state.reduced;

  useEffect(() => {
    if (!animate) return;
    const offsets = [
      [0, 0],
      [TILE * 0.37, TILE * 0.61],
    ];
    let factor = driftFactor(stateRef.current.depthM);
    let last = performance.now();
    let lastDraw = 0;
    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - lastDraw < 1000 / BACKDROP_FPS) return;
      lastDraw = now;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (s.frozen) return; // the alarm is the only thing moving
      // Drift speed eases toward the depth value over about 2 s.
      factor += (driftFactor(s.depthM) - factor) * Math.min(1, dt / 2);
      for (let i = 0; i < 2; i++) {
        const speed = TILE / (CAUSTIC_PERIODS_S[i] * factor);
        offsets[i][0] = (offsets[i][0] + DIRS[i][0] * speed * dt) % TILE;
        offsets[i][1] = (offsets[i][1] + DIRS[i][1] * speed * dt) % TILE;
        const el = (i === 0 ? layerA : layerB).current;
        if (el) el.style.backgroundPosition = `${offsets[i][0].toFixed(1)}px ${offsets[i][1].toFixed(1)}px`;
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [animate]);

  if (state.calm) return null;

  return (
    <div
      className="backdrop-layer"
      aria-hidden
      style={{
        isolation: "isolate",
        opacity: causticOpacity(state.depthM),
        transition: "opacity 2s linear", // depth noise never flickers the background
        maskImage: "linear-gradient(to bottom, #000 0%, #000 12%, transparent 66%)",
        WebkitMaskImage: "linear-gradient(to bottom, #000 0%, #000 12%, transparent 66%)",
      }}
    >
      <div ref={layerA} className="absolute inset-0" style={{ ...TILE_STYLE, backgroundPosition: "0 0" }} />
      <div
        ref={layerB}
        className="absolute inset-0"
        style={{ ...TILE_STYLE, backgroundPosition: `${TILE * 0.37}px ${TILE * 0.61}px`, mixBlendMode: "plus-lighter" }}
      />
    </div>
  );
}
