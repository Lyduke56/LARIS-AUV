// Dive report map image (Handoff 10.4), drawn on a canvas so it works fully
// offline and without map tiles: segments colored by bleached share, COTS
// marks, launch point, north arrow, scale bar and legend. Dark like the
// dashboard: the bleaching ramp gets lighter as bleaching rises, so it is
// made to be read on navy.

import type { DiveReport } from "@/contracts";
import { BLEACH_BINS, BLEACH_RAMP, bleachColor, CLASS_STYLE, NO_CORAL_COLOR } from "./palette";
import { drawMark } from "./mark";
import { TOKENS } from "./theme";
import { segmentGeometry } from "./segments";

export function renderMapImage(report: DiveReport): string {
  const W = 1600;
  const H = 1000;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const font = TOKENS.sans;
  const INK = TOKENS.ink;
  const INK2 = TOKENS.ink2;
  const RULE = "rgba(125, 211, 252, 0.10)";
  const EDGE = TOKENS.abyss; // dark edge that separates marks from what is under them
  const BG = TOKENS.deep;
  const COTS = CLASS_STYLE.cots.color;

  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  const geo = segmentGeometry(report);
  const pts = geo.flatMap((g) => g.coords);
  const lat0 = report.dive.launch_lat ?? pts[0]?.[0] ?? 0;
  const lon0 = report.dive.launch_lon ?? pts[0]?.[1] ?? 0;
  const mPerDegLat = 111320;
  const mPerDegLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const toM = ([lat, lon]: [number, number]) => [(lon - lon0) * mPerDegLon, (lat - lat0) * mPerDegLat] as const;
  const all = [[0, 0] as const, ...pts.map(toM)];
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const plot = { x: 80, y: 140, w: W - 520, h: H - 240 };
  const span = Math.max(maxX - minX, maxY - minY, 5);
  const scale = Math.min(plot.w, plot.h) / (span * 1.15);
  const cx = plot.x + plot.w / 2 - ((minX + maxX) / 2) * scale;
  const cy = plot.y + plot.h / 2 + ((minY + maxY) / 2) * scale;
  const px = (p: readonly [number, number]) => [cx + p[0] * scale, cy - p[1] * scale] as const;

  // Blank chart grid behind the plot.
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1;
  for (let gx = plot.x; gx <= plot.x + plot.w; gx += 80) {
    ctx.beginPath();
    ctx.moveTo(gx + 0.5, plot.y);
    ctx.lineTo(gx + 0.5, plot.y + plot.h);
    ctx.stroke();
  }
  for (let gy = plot.y; gy <= plot.y + plot.h; gy += 80) {
    ctx.beginPath();
    ctx.moveTo(plot.x, gy + 0.5);
    ctx.lineTo(plot.x + plot.w, gy + 0.5);
    ctx.stroke();
  }

  // Title
  drawMark(ctx, 84, 58, 52);
  ctx.fillStyle = INK;
  ctx.font = `600 40px ${font}`;
  ctx.fillText(`LARIS dive ${report.dive.id}: coral status by segment`, 128, 70);
  ctx.font = `24px ${font}`;
  ctx.fillStyle = INK2;
  const date = new Date(report.dive.started_at * 1000).toLocaleString();
  ctx.fillText(`${date}. Positions are estimated from the launch GPS fix, heading and visual odometry.`, 128, 108);

  // Segments
  for (const g of geo) {
    const s = report.segments.find((x) => x.index === g.index)!;
    const line = g.coords.map((c) => px(toM(c)));
    ctx.lineCap = "butt";
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 36;
    strokeLine(ctx, line);
    ctx.strokeStyle = bleachColor(s.bleached_share) ?? NO_CORAL_COLOR;
    ctx.lineWidth = 32;
    if (s.bleached_share == null) {
      ctx.strokeStyle = BG;
      strokeLine(ctx, line);
      ctx.strokeStyle = NO_CORAL_COLOR;
      ctx.setLineDash([6, 6]);
    }
    strokeLine(ctx, line);
    ctx.setLineDash([]);
    const mid = line[Math.floor(line.length / 2)];
    ctx.fillStyle = INK;
    ctx.font = `700 18px ${font}`;
    ctx.fillText(String(s.index), mid[0] + 22, mid[1] - 22);
  }

  // COTS
  for (const c of report.cots) {
    if (c.est_lat == null || c.est_lon == null) continue;
    const [x, y] = px(toM([c.est_lat, c.est_lon]));
    triangle(ctx, x, y, 13);
    ctx.fillStyle = COTS;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = c.source === "sahi" ? INK : EDGE;
    ctx.setLineDash(c.source === "sahi" ? [4, 3] : []);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Launch point
  const [lx, ly] = px([0, 0]);
  ctx.beginPath();
  ctx.arc(lx, ly, 12, 0, Math.PI * 2);
  ctx.fillStyle = TOKENS.panel;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(lx, ly, 4, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.font = `700 20px ${font}`;
  ctx.fillText("Launch", lx + 18, ly + 6);

  // North arrow
  const nx = plot.x + plot.w - 30;
  const ny = plot.y + 20;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(nx, ny);
  ctx.lineTo(nx + 14, ny + 40);
  ctx.lineTo(nx, ny + 30);
  ctx.lineTo(nx - 14, ny + 40);
  ctx.closePath();
  ctx.fill();
  ctx.font = `700 22px ${font}`;
  ctx.fillText("N", nx - 8, ny - 8);

  // Scale bar
  const niceM = [1, 2, 5, 10, 20, 50].find((m) => m * scale > 120) ?? 50;
  const sx = plot.x;
  const sy = H - 60;
  ctx.fillStyle = INK;
  ctx.fillRect(sx, sy, niceM * scale, 6);
  ctx.font = `20px ${font}`;
  ctx.fillText(`${niceM} m`, sx + niceM * scale + 12, sy + 8);

  // Legend and summary
  let y = 170;
  const lx0 = W - 400;
  ctx.font = `700 24px ${font}`;
  ctx.fillText("Bleached share", lx0, y);
  y += 20;
  ctx.font = `20px ${font}`;
  BLEACH_RAMP.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(lx0, y + 10, 40, 20);
    ctx.strokeStyle = TOKENS.ruleStrong;
    ctx.lineWidth = 1;
    ctx.strokeRect(lx0 + 0.5, y + 10.5, 39, 19);
    ctx.fillStyle = INK;
    ctx.fillText(BLEACH_BINS[i], lx0 + 54, y + 27);
    y += 34;
  });
  ctx.save();
  ctx.beginPath();
  ctx.rect(lx0, y + 10, 40, 20);
  ctx.clip();
  ctx.strokeStyle = NO_CORAL_COLOR;
  ctx.lineWidth = 2;
  for (let hx = lx0 - 20; hx < lx0 + 40; hx += 6) {
    ctx.beginPath();
    ctx.moveTo(hx, y + 30);
    ctx.lineTo(hx + 20, y + 10);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = TOKENS.ruleStrong;
  ctx.strokeRect(lx0 + 0.5, y + 10.5, 39, 19);
  ctx.fillStyle = INK;
  ctx.fillText("No coral seen", lx0 + 54, y + 27);
  y += 50;
  triangle(ctx, lx0 + 20, y + 10, 12);
  ctx.fillStyle = COTS;
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fillText("COTS (dashed edge: SAHI recheck)", lx0 + 54, y + 17);
  y += 60;
  ctx.font = `700 24px ${font}`;
  ctx.fillText("Summary", lx0, y);
  ctx.font = `20px ${font}`;
  const lines = [
    `COTS counted: ${report.total_cots}`,
    `Area surveyed: ${report.area_m2.toFixed(0)} m2`,
    `Density: ${report.density_per_ha == null ? "--" : report.density_per_ha.toFixed(0)} per ha`,
    `  (based on ${report.area_m2.toFixed(0)} m2 only)`,
    `Segments: ${report.segments.length} x ${report.segment_length_m} m`,
  ];
  lines.forEach((l, i) => ctx.fillText(l, lx0, y + 34 + i * 30));

  return canvas.toDataURL("image/png");
}

function strokeLine(ctx: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[]) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
}

function triangle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y + r * 0.85);
  ctx.lineTo(x - r, y + r * 0.85);
  ctx.closePath();
}
