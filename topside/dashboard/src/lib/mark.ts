// The LARIS logo: a small round badge with the vehicle in side view, drawn
// from the CAD (Manuscript Figure 2.4): the cylindrical hull, the clear dome
// at the bow, a forward thruster pod and the aft thruster. Light blue on a
// navy circle with a thin cyan outline. No bubbles or wave line; the page
// already has both. Drawn on a 40 x 40 grid, bow to the right.

export const MARK_SIZE = 40;

const HULL = "#7dd3fc";
const BADGE = "#0b2540";
const OUTLINE = "#22d3ee";
const DOME_FILL = "rgba(125, 211, 252, 0.28)";

/** SVG markup (inner) for the badge. */
export const MARK_SVG = `
<circle cx="20" cy="20" r="19" fill="${BADGE}" stroke="${OUTLINE}" stroke-width="1.2"/>
<rect x="5.5" y="15.5" width="3.2" height="9" rx="1.2" fill="${HULL}"/>
<rect x="8.2" y="19" width="2.4" height="2" fill="${HULL}"/>
<rect x="10" y="16.5" width="17.5" height="7" rx="3.5" fill="${HULL}"/>
<path d="M27 16.5 A3.9 3.5 0 0 1 27 23.5" fill="${DOME_FILL}" stroke="${HULL}" stroke-width="1.3"/>
<circle cx="28.3" cy="20" r="1" fill="${BADGE}"/>
<rect x="19" y="23.2" width="2" height="1.6" fill="${HULL}"/>
<rect x="16.5" y="24.6" width="7" height="3.6" rx="1.8" fill="${HULL}"/>
<rect x="12" y="18.6" width="12" height="0.9" rx="0.45" fill="${BADGE}" opacity="0.55"/>
`;

/** Standalone SVG string, for Leaflet icons. */
export function markSvg(size: number): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${MARK_SIZE} ${MARK_SIZE}" style="display:block">${MARK_SVG}</svg>`;
}

/** Draw the badge centered at (cx, cy), `size` px across. */
export function drawMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  const k = size / MARK_SIZE;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(k, k);

  ctx.beginPath();
  ctx.arc(20, 20, 19, 0, Math.PI * 2);
  ctx.fillStyle = BADGE;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  ctx.fillStyle = HULL;
  ctx.beginPath();
  ctx.roundRect(5.5, 15.5, 3.2, 9, 1.2); // aft thruster
  ctx.roundRect(10, 16.5, 17.5, 7, 3.5); // hull
  ctx.roundRect(16.5, 24.6, 7, 3.6, 1.8); // forward thruster pod
  ctx.fill();
  ctx.fillRect(8.2, 19, 2.4, 2);
  ctx.fillRect(19, 23.2, 2, 1.6);

  // Clear dome at the bow
  ctx.beginPath();
  ctx.ellipse(27, 20, 3.9, 3.5, 0, -Math.PI / 2, Math.PI / 2);
  ctx.fillStyle = DOME_FILL;
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = HULL;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(28.3, 20, 1, 0, Math.PI * 2);
  ctx.fillStyle = BADGE;
  ctx.fill();

  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.roundRect(12, 18.6, 12, 0.9, 0.45);
  ctx.fill();
  ctx.restore();
}
