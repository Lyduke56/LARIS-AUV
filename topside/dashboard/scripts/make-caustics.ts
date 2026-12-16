// Makes public/caustics.webp: one seamless 512 px caustic tile (THEME.md 10.2).
// Run once: npm run make:caustics
//
// Caustics are the bright line network the surface throws onto anything
// under it. The lines sit on the edges of a cellular (Worley) pattern: where
// the nearest and second nearest feature points are almost the same distance
// away. A gentle, periodic domain warp bends the cells so they look like
// water rather than a mesh. Everything wraps at 512 px, so the tile repeats
// with no seam. Output is cyan light with the brightness in the alpha
// channel; the page sets the overall strength.

import { fileURLToPath } from "node:url";
import sharp from "sharp";

const SIZE = 512;
const SEED = 7;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = rng(SEED);

function points(n: number) {
  return Array.from({ length: n }, () => [rand() * SIZE, rand() * SIZE] as const);
}

// Two layers: large cells for the main network, small cells for finer lines.
const layers = [
  { pts: points(22), width: 2.4, gain: 1 },
  { pts: points(70), width: 1.1, gain: 0.28 },
];

// Periodic warp: whole number of waves per tile, so it wraps.
const warps = Array.from({ length: 3 }, (_, i) => ({
  k: i + 1,
  ax: (rand() * 2 - 1) * (14 / (i + 1)),
  ay: (rand() * 2 - 1) * (14 / (i + 1)),
  px: rand() * Math.PI * 2,
  py: rand() * Math.PI * 2,
}));

// Slow periodic swell in brightness, so some stretches of line burn bright
// and others fade, as real caustics do.
const swells = Array.from({ length: 3 }, (_, i) => ({ kx: i + 1, ky: 2 - (i % 2), p: rand() * Math.PI * 2 }));
function swell(x: number, y: number) {
  let v = 0;
  for (const s of swells) v += Math.sin((2 * Math.PI * (s.kx * x + s.ky * y)) / SIZE + s.p);
  return 0.35 + 0.65 * ((v / swells.length + 1) / 2);
}

function warp(x: number, y: number): [number, number] {
  let wx = x;
  let wy = y;
  for (const w of warps) {
    wx += w.ax * Math.sin((2 * Math.PI * w.k * y) / SIZE + w.px);
    wy += w.ay * Math.sin((2 * Math.PI * w.k * x) / SIZE + w.py);
  }
  return [wx, wy];
}

/** Distance on the torus, so the pattern wraps at the tile edge. */
function torusDist(ax: number, ay: number, bx: number, by: number) {
  let dx = Math.abs(ax - bx) % SIZE;
  let dy = Math.abs(ay - by) % SIZE;
  if (dx > SIZE / 2) dx = SIZE - dx;
  if (dy > SIZE / 2) dy = SIZE - dy;
  return Math.hypot(dx, dy);
}

const out = Buffer.alloc(SIZE * SIZE * 4);
// --caustic #7dd3fc, lifted toward white so crossings read as light.
const [R, G, B] = [190, 236, 255];

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const [wx, wy] = warp(x, y);
    let light = 0;
    for (const layer of layers) {
      let f1 = Infinity;
      let f2 = Infinity;
      for (const [px, py] of layer.pts) {
        const d = torusDist(wx, wy, px, py);
        if (d < f1) {
          f2 = f1;
          f1 = d;
        } else if (d < f2) {
          f2 = d;
        }
      }
      // Sharp line on the cell edge, with a short soft shoulder.
      const edge = f2 - f1;
      light += layer.gain * Math.exp(-((edge / layer.width) ** 1.6));
    }
    const a = Math.min(1, light * swell(x, y));
    const i = (y * SIZE + x) * 4;
    out[i] = R;
    out[i + 1] = G;
    out[i + 2] = B;
    out[i + 3] = Math.round(255 * a);
  }
}

await sharp(out, { raw: { width: SIZE, height: SIZE, channels: 4 } })
  .webp({ quality: 82, alphaQuality: 90 })
  .toFile(fileURLToPath(new URL("../public/caustics.webp", import.meta.url)));

console.log(`make-caustics: wrote public/caustics.webp (${SIZE} px)`);
