// Shapes for the background reef (THEME.md 10.2). One art style for all of
// it, the same as the panels: a navy silhouette lit along its upper edge by a
// thin cyan line, as if light falls from the surface. The silhouettes are
// filled here in one flat color; the light line is added afterwards from the
// silhouette itself (see ReefScene), so every shape gets the same rim.
// Translucent animals (jellyfish) are thin line art instead, like the
// bubbles. No data or status hue is ever used.

type Ctx = CanvasRenderingContext2D;
export type Rand = () => number;

export function seeded(seed: number): Rand {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (r: Rand, a: number, b: number) => a + r() * (b - a);

// --- Fish and other swimmers (facing +x, centered on the origin) -------------

export type FishKind = "slim" | "round" | "angel";

/** A fish `L` px long. `wag` is the tail angle in radians. */
export function fish(ctx: Ctx, kind: FishKind, L: number, wag: number) {
  const h = kind === "slim" ? 0.15 : kind === "round" ? 0.26 : 0.31; // half height, as a share of L
  ctx.beginPath();
  ctx.moveTo(0.5 * L, 0);
  ctx.bezierCurveTo(0.42 * L, -h * L * 1.05, -0.1 * L, -h * L, -0.3 * L, -0.025 * L);
  ctx.lineTo(-0.3 * L, 0.025 * L);
  ctx.bezierCurveTo(-0.1 * L, h * L * 0.92, 0.42 * L, h * L * 0.88, 0.5 * L, 0);
  ctx.closePath();
  ctx.fill();

  // Tail, swinging about the tail root.
  const bx = -0.27 * L;
  const c = Math.cos(wag);
  const s = Math.sin(wag);
  const rot = (x: number, y: number) => [bx + x * c - y * s, y * c + x * s] as const;
  const reach = kind === "slim" ? 0.24 : 0.2;
  const spread = kind === "round" ? 0.19 : 0.17;
  const notch = kind === "slim" ? 0.12 : 0.16; // slim fish have a forked tail
  const [x1, y1] = rot(-reach * L, -spread * L);
  const [x2, y2] = rot(-notch * L, 0);
  const [x3, y3] = rot(-reach * L, spread * L);
  ctx.beginPath();
  ctx.moveTo(bx + 0.02 * L, -0.045 * L);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(bx + 0.02 * L, 0.045 * L);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  if (kind === "angel") {
    // Tall swept-back fins above and below.
    ctx.moveTo(0.16 * L, -0.26 * L);
    ctx.quadraticCurveTo(-0.05 * L, -0.5 * L, -0.36 * L, -0.6 * L);
    ctx.quadraticCurveTo(-0.22 * L, -0.3 * L, -0.2 * L, -0.15 * L);
    ctx.closePath();
    ctx.moveTo(0.1 * L, 0.24 * L);
    ctx.quadraticCurveTo(-0.08 * L, 0.46 * L, -0.34 * L, 0.56 * L);
    ctx.quadraticCurveTo(-0.22 * L, 0.28 * L, -0.2 * L, 0.14 * L);
    ctx.closePath();
  } else {
    // A small dorsal fin.
    ctx.moveTo(0.14 * L, -h * L * 0.95);
    ctx.lineTo(-0.1 * L, -h * L * 1.45);
    ctx.lineTo(-0.17 * L, -h * L * 0.75);
    ctx.closePath();
  }
  ctx.fill();
}

/** Where the eye sits on a fish of length L, for the small light dot. */
export function fishEye(kind: FishKind, L: number) {
  return { x: 0.33 * L, y: -(kind === "slim" ? 0.035 : 0.05) * L, r: Math.max(0.8, 0.03 * L) };
}

/** A sea turtle `L` px long, side view. `flap` runs -1..1. */
export function turtle(ctx: Ctx, L: number, flap: number) {
  // Front flipper (behind the shell edge, drawn first).
  ctx.save();
  ctx.translate(0.16 * L, 0.05 * L);
  ctx.rotate(0.35 + flap * 0.55);
  ctx.beginPath();
  ctx.moveTo(0, -0.035 * L);
  ctx.quadraticCurveTo(-0.14 * L, 0.0, -0.4 * L, 0.11 * L);
  ctx.quadraticCurveTo(-0.13 * L, 0.08 * L, 0, 0.04 * L);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Shell: a dome over a flat plastron.
  ctx.beginPath();
  ctx.ellipse(-0.02 * L, 0.03 * L, 0.36 * L, 0.2 * L, 0, Math.PI, 0);
  ctx.quadraticCurveTo(0.0, 0.11 * L, -0.38 * L, 0.03 * L);
  ctx.closePath();
  ctx.fill();

  // Neck and head.
  ctx.beginPath();
  ctx.moveTo(0.3 * L, -0.03 * L);
  ctx.quadraticCurveTo(0.36 * L, -0.05 * L, 0.4 * L, -0.04 * L);
  ctx.lineTo(0.4 * L, 0.05 * L);
  ctx.quadraticCurveTo(0.35 * L, 0.06 * L, 0.3 * L, 0.07 * L);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0.45 * L, 0.0, 0.1 * L, 0.065 * L, -0.08, 0, Math.PI * 2);
  ctx.fill();

  // Rear flipper and tail.
  ctx.save();
  ctx.translate(-0.3 * L, 0.06 * L);
  ctx.rotate(0.25 - flap * 0.2);
  ctx.beginPath();
  ctx.ellipse(-0.07 * L, 0.02 * L, 0.1 * L, 0.035 * L, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-0.37 * L, 0.02 * L);
  ctx.lineTo(-0.45 * L, 0.05 * L);
  ctx.lineTo(-0.36 * L, 0.07 * L);
  ctx.closePath();
  ctx.fill();
}

/** Turtle eye position, for the light dot. */
export function turtleEye(L: number) {
  return { x: 0.5 * L, y: -0.015 * L, r: Math.max(0.9, 0.018 * L) };
}

/**
 * A jellyfish in line art, bell `w` px wide, centered on the bell's rim.
 * `pulse` runs 0..1 (1 = bell contracted). Drawn straight onto the page in
 * the caustic cyan.
 */
export function jellyfish(ctx: Ctx, w: number, pulse: number, t: number, alpha: number, seed: number) {
  const ww = w * (1 - 0.14 * pulse);
  const h = w * 0.62 * (1 + 0.12 * pulse);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Tentacles first, so the bell sits over them.
  ctx.strokeStyle = `rgba(125, 211, 252, ${alpha * 0.55})`;
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const x0 = -ww * 0.4 + (i * ww * 0.8) / 5;
    const len = w * (1.5 + 0.5 * Math.sin(seed + i * 1.7));
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    for (let y = 6; y <= len; y += 6) {
      ctx.lineTo(x0 + Math.sin(t * 1.8 + i * 0.9 + y * 0.06 + seed) * (2 + y * 0.05), y);
    }
    ctx.stroke();
  }
  // Two frilled oral arms.
  ctx.lineWidth = 2;
  ctx.strokeStyle = `rgba(125, 211, 252, ${alpha * 0.4})`;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * ww * 0.1, 0);
    for (let y = 5; y <= w * 1.05; y += 5) {
      ctx.lineTo(side * ww * 0.1 + Math.sin(t * 1.3 + y * 0.12 + side) * 3, y);
    }
    ctx.stroke();
  }

  // Bell: a dome with a scalloped rim.
  ctx.beginPath();
  ctx.moveTo(-ww / 2, 0);
  ctx.bezierCurveTo(-ww / 2, -h * 1.3, ww / 2, -h * 1.3, ww / 2, 0);
  const lobes = 6;
  for (let i = lobes; i > 0; i--) {
    const xa = -ww / 2 + (ww * i) / lobes;
    const xb = -ww / 2 + (ww * (i - 1)) / lobes;
    ctx.quadraticCurveTo((xa + xb) / 2, h * 0.1, xb, 0);
  }
  ctx.closePath();
  ctx.fillStyle = `rgba(125, 211, 252, ${alpha * 0.12})`;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = `rgba(125, 211, 252, ${alpha})`;
  ctx.stroke();
  // Inner bell line and the same small highlight as a bubble.
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.18, ww * 0.26, h * 0.42, 0, Math.PI * 1.05, Math.PI * 1.95);
  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgba(125, 211, 252, ${alpha * 0.5})`;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-ww * 0.2, -h * 0.62, Math.max(1, w * 0.05), 0, Math.PI * 2);
  ctx.fillStyle = `rgba(230, 246, 255, ${alpha * 0.8})`;
  ctx.fill();
}

// --- Reef (static silhouettes, base at (x, y), growing upward) ---------------

/** Height of a rock ridge at x: gentle bumps of `amp` px above `baseY`. */
export function ridgeHeightFn(r: Rand, baseY: number, amp: number) {
  const phases = [r() * 6, r() * 6, r() * 6];
  return (x: number) =>
    baseY - amp * (0.5 + 0.3 * Math.sin(x / 210 + phases[0]) + 0.15 * Math.sin(x / 83 + phases[1]) + 0.05 * Math.sin(x / 31 + phases[2]));
}

/** The ridge itself, filled down to the bottom of the page. */
export function ridge(ctx: Ctx, W: number, H: number, heightAt: (x: number) => number) {
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W + 20; x += 20) ctx.lineTo(x, heightAt(x));
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

/** Staghorn: round-tipped branches that split as they grow. */
export function branching(ctx: Ctx, r: Rand, x: number, y: number, size: number) {
  ctx.lineCap = "round";
  const grow = (x0: number, y0: number, angle: number, len: number, width: number, depth: number) => {
    const x1 = x0 + Math.cos(angle) * len;
    const y1 = y0 + Math.sin(angle) * len;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    if (depth === 0) return;
    const n = r() < 0.35 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const spread = between(r, 0.25, 0.6) * (i % 2 === 0 ? -1 : 1);
      grow(x1, y1, angle + spread, len * between(r, 0.62, 0.8), Math.max(2, width * 0.75), depth - 1);
    }
  };
  const trunks = 2 + Math.floor(r() * 2);
  for (let i = 0; i < trunks; i++) {
    grow(x + between(r, -size * 0.15, size * 0.15), y, -Math.PI / 2 + between(r, -0.5, 0.5), size * 0.32, size * 0.09, 3);
  }
}

/** Brain coral: a low dome with grooves carved into it. */
export function boulder(ctx: Ctx, r: Rand, x: number, y: number, w: number) {
  const h = w * between(r, 0.42, 0.58);
  ctx.beginPath();
  ctx.ellipse(x, y, w / 2, h, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  // Meandering grooves are cut out, so the light line picks out their edges too.
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.lineWidth = 1.3;
  ctx.lineJoin = "round";
  const grooves = 3 + Math.floor(w / 60);
  for (let i = 0; i < grooves; i++) {
    const k = between(r, 0.25, 0.85); // how far up the dome
    const a0 = Math.PI * between(r, 1.05, 1.35);
    const a1 = Math.PI * between(r, 1.65, 1.95);
    const freq = between(r, 10, 18);
    const amp = w * between(r, 0.02, 0.035);
    const ph = r() * 6.28;
    ctx.beginPath();
    for (let a = a0; a <= a1; a += 0.03) {
      const rr = k + (Math.sin(a * freq + ph) * amp) / w;
      const px = x + Math.cos(a) * (w / 2) * rr;
      const py = y + Math.sin(a) * h * rr;
      if (a === a0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Table coral: a short stalk under a wide, thin plate with a bumpy top. */
export function table(ctx: Ctx, r: Rand, x: number, y: number, w: number) {
  const stalkH = w * between(r, 0.28, 0.4);
  ctx.fillRect(x - w * 0.05, y - stalkH, w * 0.1, stalkH);
  ctx.beginPath();
  ctx.ellipse(x, y - stalkH, w / 2, w * 0.06, 0, Math.PI, 0);
  ctx.quadraticCurveTo(x, y - stalkH + w * 0.09, x - w / 2, y - stalkH);
  ctx.closePath();
  ctx.fill();
  for (let bx = x - w * 0.42; bx <= x + w * 0.42; bx += w * 0.07) {
    const t = (bx - x) / (w / 2);
    const top = y - stalkH - w * 0.06 * Math.sqrt(Math.max(0, 1 - t * t));
    ctx.beginPath();
    ctx.arc(bx, top, w * 0.022, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Sea fan: a flat net of thin branches spreading from one stem. */
export function seaFan(ctx: Ctx, r: Rand, x: number, y: number, size: number) {
  ctx.lineCap = "round";
  const grow = (x0: number, y0: number, angle: number, len: number, width: number, depth: number) => {
    const x1 = x0 + Math.cos(angle) * len;
    const y1 = y0 + Math.sin(angle) * len;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2 + between(r, -3, 3), (y0 + y1) / 2, x1, y1);
    ctx.stroke();
    if (depth === 0) return;
    grow(x1, y1, angle - between(r, 0.18, 0.38), len * 0.82, Math.max(1, width * 0.75), depth - 1);
    grow(x1, y1, angle + between(r, 0.18, 0.38), len * 0.82, Math.max(1, width * 0.75), depth - 1);
  };
  const lean = between(r, -0.2, 0.2);
  grow(x, y, -Math.PI / 2 + lean, size * 0.22, 3, 5);
}

/** Tube sponges: a few upright tubes with open tops. */
export function sponges(ctx: Ctx, r: Rand, x: number, y: number, size: number) {
  const n = 2 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const w = size * between(r, 0.14, 0.2);
    const h = size * between(r, 0.45, 1);
    const tx = x + (i - (n - 1) / 2) * w * 1.1 + between(r, -2, 2);
    ctx.beginPath();
    ctx.roundRect(tx - w / 2, y - h, w, h + 2, [w * 0.35, w * 0.35, 0, 0]);
    ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.ellipse(tx, y - h + w * 0.22, w * 0.3, w * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** A small sea star resting on the rock. */
export function seaStar(ctx: Ctx, x: number, y: number, rad: number, turn: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = turn + (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 === 0 ? rad : rad * 0.42;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.55);
  }
  ctx.closePath();
  ctx.fill();
}

/** A swaying blade of sea grass rooted at (x, y). */
export function weed(ctx: Ctx, x: number, y: number, height: number, width: number, t: number, phase: number) {
  const n = 12;
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let k = 0; k <= n; k++) {
    const f = k / n;
    const sway = Math.sin(t * 0.9 + phase + f * 2.2) * height * 0.16 * Math.pow(f, 1.4);
    const cx = x + sway;
    const cy = y - f * height;
    const half = (width / 2) * (1 - f * 0.85);
    left.push([cx - half, cy]);
    right.push([cx + half, cy]);
  }
  ctx.beginPath();
  ctx.moveTo(left[0][0], left[0][1]);
  for (const [px, py] of left) ctx.lineTo(px, py);
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  ctx.closePath();
  ctx.fill();
}
