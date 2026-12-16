// Simulated reef along the transect and its projection into the 45 deg
// down-looking camera (Handoff 4.4: ground from about 0.41 m to 3.6 m ahead
// at 1.10 m standoff, about 86 deg horizontal view in water).

import type { Label } from "@/contracts";
import { mulberry32 } from "./rng";

export type SceneObject = {
  id: number;
  label: Label;
  along: number; // world position along the path (m)
  lateral: number; // m, positive = starboard
  size: number; // m
  baseConf: number;
  seed: number;
};

export type Projected = SceneObject & { x: number; y: number; w: number; h: number; range: number };

const HALF_FOV_TAN = Math.tan((43 * Math.PI) / 180);
const CAMERA_TO_LOWEST = 0.117;

export function viewLimits(standoff: number) {
  const k = standoff / 1.1;
  return { near: 0.41 * k, far: 3.6 * k };
}

/** Reef depth (m) along the path: gentle slope with bommies. */
export function reefDepthAt(along: number) {
  return 6.8 + 0.5 * Math.sin(along / 7) + 0.22 * Math.sin(along / 1.9 + 1.3) + 0.08 * Math.sin(along * 1.7);
}

/** Share of coral that is bleached around this spot (patchy). */
export function bleachingAt(along: number) {
  return Math.min(0.95, Math.max(0.05, 0.35 + 0.3 * Math.sin(along / 6.5 + 0.8) + 0.15 * Math.sin(along / 2.3)));
}

export class ReefScene {
  objects: SceneObject[] = [];
  private generatedTo = 0;
  private nextId = 1;

  reset() {
    this.objects = [];
    this.generatedTo = 0;
    this.nextId = 1;
  }

  /** Make sure objects exist up to `ahead` metres past `along`; drop ones far behind. */
  ensure(along: number, ahead = 6) {
    while (this.generatedTo < along + ahead) {
      const metre = Math.floor(this.generatedTo);
      const rand = mulberry32(metre * 7919 + 17);
      const n = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < n; i++) {
        const r = rand();
        let label: Label;
        if (r < 0.035) label = "cots";
        else if (r < 0.1) label = "marine_debris";
        else label = rand() < bleachingAt(metre) ? "bleached_coral" : "healthy_coral";
        this.objects.push({
          id: this.nextId++,
          label,
          along: metre + rand(),
          lateral: (rand() - 0.5) * 2.6,
          size: label === "cots" ? 0.25 + rand() * 0.15 : label === "marine_debris" ? 0.2 + rand() * 0.2 : 0.3 + rand() * 0.45,
          baseConf: 0.62 + rand() * 0.33,
          seed: Math.floor(rand() * 1e9),
        });
      }
      this.generatedTo = metre + 1;
    }
    this.objects = this.objects.filter((o) => o.along > along - 1);
  }

  project(along: number, standoff: number): Projected[] {
    const { near, far } = viewLimits(standoff);
    const camH = standoff + CAMERA_TO_LOWEST;
    const out: Projected[] = [];
    for (const o of this.objects) {
      const r = o.along - along;
      if (r <= near || r >= far) continue;
      // Inverse-distance mapping: near edge at the bottom, far edge at the top.
      const y = 1 - (1 / near - 1 / r) / (1 / near - 1 / far);
      const halfWidth = HALF_FOV_TAN * r;
      const x = 0.5 + o.lateral / (2 * halfWidth);
      const w = o.size / (2 * halfWidth);
      const h = w * 1.25;
      if (x + w / 2 < 0 || x - w / 2 > 1) continue;
      out.push({ ...o, x, y, w, h, range: Math.hypot(r, camH) });
    }
    return out;
  }
}
