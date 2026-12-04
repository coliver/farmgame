// Daylight: where the sun stands, the shadows it casts, and the colour of the hour.
// Pure functions of the day's progress (0 = dawn, 1 = nightfall) and the week's sky.
import { cutting } from './pen';

const SHADE = '#2a2018';

/** Something that stands up from the ground and so throws a shadow. */
export type Caster =
  | { kind: 'round'; x: number; y: number; r: number; h: number }
  /** A building: its front wall runs x0..x1 along y, and it stands h tall. */
  | { kind: 'box'; x0: number; x1: number; y: number; depth: number; h: number }
  /**
   * A thing's own silhouette, `img`, covering x0..x0+w by y0..y0+h on the plate. It stands on the
   * line y = `foot`, and each part of it falls as far from that line as it stands above it.
   */
  | { kind: 'cutout'; img: HTMLCanvasElement; id: number; x0: number; y0: number; w: number; h: number; foot: number };

let cutouts = 0;
/**
 * Take a thing's silhouette: run `draw` (which draws at plate coordinates) into a small canvas
 * over the box x0..x1 by y0..y1, then darken all it painted to the shadow colour. The thing's own
 * contact shadow is left out (see `cutting`).
 */
export function cutout(x0: number, y0: number, x1: number, y1: number, foot: number,
  draw: (ctx: CanvasRenderingContext2D) => void, into?: HTMLCanvasElement): Caster {
  const w = Math.ceil(x1 - x0), h = Math.ceil(y1 - y0);
  const img = into ?? document.createElement('canvas');
  if (img.width !== w || img.height !== h) { img.width = w; img.height = h; }
  const c = img.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, w, h);
  c.translate(-x0, -y0);
  cutting.on = true;
  try { c.save(); draw(c); c.restore(); } finally { cutting.on = false; }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = SHADE;
  c.fillRect(0, 0, w, h);
  return { kind: 'cutout', img, id: ++cutouts, x0, y0, w, h, foot };
}

export interface Sun {
  /** Unit direction the shadows fall in, on screen. */
  ux: number; uy: number;
  /** Shadow length per unit of height. */
  len: number;
  /** How dark the shadows are, 0..1. */
  alpha: number;
}

const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/**
 * The sun rises in the east (right) and sets in the west (left), so shadows swing from
 * the left in the morning to the right in the evening, always leaning a little down the page.
 * They are short at noon, long at either end, and fade with the light at nightfall.
 */
export function sunAt(day: number, sky?: string): Sun {
  const f = Math.min(1, Math.max(0, day));
  const sx = 2 * f - 1, sy = 0.55;
  const n = Math.hypot(sx, sy);
  const elev = Math.sin(Math.PI * (0.06 + 0.88 * f));
  const len = 0.3 + (1 - elev) * 1.7;
  const dim = sky === 'showers' ? 0.3 : sky === 'snow' ? 0.5 : 1;
  const alpha = 0.3 * dim * smooth(0, 0.05, f) * (1 - smooth(0.86, 0.99, f));
  return { ux: sx / n, uy: sy / n, len, alpha };
}

/** A screen's shadow sheets: what stands still, and that again with what moves laid over it. */
export interface ShadowLayers { still: HTMLCanvasElement; live: HTMLCanvasElement }

/** What each sheet last held, so a sheet whose shadows haven't moved is laid down again as it is. */
const painted = new WeakMap<HTMLCanvasElement, string>();

const sunKey = (sun: Sun) => `${Math.round(sun.ux * 1000)} ${Math.round(sun.uy * 1000)} ${Math.round(sun.len * 1000)}`;
const casterKey = (casters: readonly Caster[]) => {
  let key = '';
  for (const c of casters) {
    key += c.kind === 'round' ? ` ${c.x},${c.y},${c.r},${c.h}`
      : c.kind === 'box' ? ` ${c.x0},${c.x1},${c.y},${c.depth},${c.h}`
      : ` #${c.id}@${c.x0},${c.y0}`;
  }
  return key;
};

function fit(layer: HTMLCanvasElement, w: number, h: number, scale: number) {
  if (layer.width !== Math.round(w * scale) || layer.height !== Math.round(h * scale)) {
    layer.width = Math.round(w * scale); layer.height = Math.round(h * scale);
  }
}

/**
 * Paint every shadow opaque into a sheet, then lay the sheet down once, so overlaps don't double up.
 * What stands still (`casters`) is repainted only when it or the sun moves: hundreds of ellipses
 * painted afresh every frame push Firefox's canvas into drawing in software. What moves (`movers`,
 * the farmer) goes on a copy of that sheet, so a walk repaints one shadow, not all of them.
 */
export function drawShadows(ctx: CanvasRenderingContext2D, layers: ShadowLayers, scale: number,
  w: number, h: number, casters: readonly Caster[], sun: Sun, movers: readonly Caster[] = []) {
  if (sun.alpha <= 0.005) return;
  const { still, live } = layers;
  fit(still, w, h, scale);
  const base = `${still.width}x${still.height} ${scale} ${sunKey(sun)}`;
  const stillKey = base + casterKey(casters);
  if (painted.get(still) !== stillKey) {
    painted.set(still, stillKey);
    paintShadows(still, scale, casters, sun, true);
  }
  let sheet = still;
  if (movers.length) {
    fit(live, w, h, scale);
    const liveKey = stillKey + ' |' + casterKey(movers);
    if (painted.get(live) !== liveKey) {
      painted.set(live, liveKey);
      const l = live.getContext('2d')!;
      l.setTransform(1, 0, 0, 1, 0, 0);
      l.clearRect(0, 0, live.width, live.height);
      l.drawImage(still, 0, 0);
      paintShadows(live, scale, movers, sun, false);
    }
    sheet = live;
  }
  ctx.save();
  ctx.globalAlpha = sun.alpha;
  ctx.drawImage(sheet, 0, 0, w, h);
  ctx.restore();
}

function paintShadows(layer: HTMLCanvasElement, scale: number, casters: readonly Caster[], sun: Sun, clear: boolean) {
  const l = layer.getContext('2d')!;
  l.setTransform(1, 0, 0, 1, 0, 0);
  if (clear) l.clearRect(0, 0, layer.width, layer.height);
  l.setTransform(scale, 0, 0, scale, 0, 0);
  l.fillStyle = SHADE;
  const ang = Math.atan2(sun.uy, sun.ux);
  for (const c of casters) {
    if (c.kind === 'cutout') {
      // stand the silhouette on its foot line and lay it down along the sun:
      // a point at height k above the line lands at (x + ux·len·k, foot + uy·len·k)
      const kx = sun.ux * sun.len, ky = sun.uy * sun.len;
      l.save();
      l.transform(1, 0, -kx, -ky, kx * c.foot, c.foot + ky * c.foot);
      l.drawImage(c.img, c.x0, c.y0, c.w, c.h);
      l.restore();
      continue;
    }
    const L = c.h * sun.len;
    if (c.kind === 'round') {
      // the trunk's foot stays put; the crown's shadow stretches away from it
      const half = L / 2 + c.r * 0.55;
      l.beginPath();
      l.ellipse(c.x + sun.ux * L * 0.5, c.y + sun.uy * L * 0.5, half, c.r * 0.72, ang, 0, Math.PI * 2);
      l.fill();
    } else {
      // the building's footprint swept along the sun's line: the hull of it and its shifted copy
      const dx = sun.ux * L, dy = sun.uy * L * 0.6;
      const pts = [[c.x0, c.y - c.depth], [c.x1, c.y - c.depth], [c.x1, c.y], [c.x0, c.y]];
      const all = pts.concat(pts.map(([x, y]) => [x + dx, y + dy]));
      const hull = convexHull(all);
      l.beginPath();
      hull.forEach(([x, y], i) => (i ? l.lineTo(x, y) : l.moveTo(x, y)));
      l.closePath(); l.fill();
    }
  }
}

function convexHull(points: number[][]): number[][] {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: number[][] = [], upper: number[][] = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (const q of p.reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** The colour of the hour, as a multiply tint: cool at dawn, plain by day, gold, then rose, then blue. */
const GRADE: { f: number; rgb: [number, number, number]; a: number }[] = [
  { f: 0.0, rgb: [212, 220, 240], a: 1 },
  { f: 0.14, rgb: [255, 255, 255], a: 0 },
  { f: 0.52, rgb: [255, 255, 255], a: 0 },
  { f: 0.7, rgb: [255, 234, 198], a: 1 },
  { f: 0.82, rgb: [242, 178, 150], a: 1 },
  { f: 0.91, rgb: [150, 156, 214], a: 1 },
  { f: 1.0, rgb: [84, 100, 178], a: 1 },
];

export function gradeAt(day: number) {
  const f = Math.min(1, Math.max(0, day));
  let i = 0;
  while (i < GRADE.length - 2 && f > GRADE[i + 1].f) i++;
  const a = GRADE[i], b = GRADE[i + 1];
  const k = smooth(a.f, b.f, f);
  const rgb = a.rgb.map((v, j) => Math.round(v + (b.rgb[j] - v) * k)) as [number, number, number];
  return { rgb, a: a.a + (b.a - a.a) * k };
}

/**
 * Colour-grade the whole plate for the hour: a multiply tint, a morning haze lifting off the
 * ground, and a low warm sun washing in from the side it shines from.
 */
export function drawGrade(ctx: CanvasRenderingContext2D, day: number, w: number, h: number, sky?: string,
  vp: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w, h }) {
  const f = Math.min(1, Math.max(0, day));
  const { rgb, a } = gradeAt(f);
  ctx.save();
  if (a > 0.005) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.globalCompositeOperation = 'source-over';
  // dawn haze: pale, thickest low on the ground, gone by mid-morning
  const haze = 0.22 * (1 - smooth(0, 0.16, f));
  if (haze > 0.005) {
    const g = ctx.createLinearGradient(0, vp.y, 0, vp.y + vp.h);
    g.addColorStop(0, `rgba(240,240,246,${haze * 0.4})`);
    g.addColorStop(1, `rgba(240,240,246,${haze})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  // a low sun's warm wash from the east in the morning and the west in the evening
  const clear = sky === 'showers' ? 0.25 : sky === 'snow' ? 0.5 : 1;
  const morning = 0.16 * smooth(0, 0.04, f) * (1 - smooth(0.06, 0.2, f));
  const evening = 0.3 * smooth(0.55, 0.74, f) * (1 - smooth(0.82, 0.97, f));
  for (const [amt, west] of [[morning, false], [evening, true]] as const) {
    if (amt * clear < 0.005) continue;
    const sx = vp.x + (west ? -vp.w * 0.15 : vp.w * 1.15), sy = vp.y + vp.h * 0.2;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, vp.w * 1.05);
    g.addColorStop(0, `rgba(255,190,110,${amt * clear})`);
    g.addColorStop(0.6, `rgba(255,170,100,${amt * clear * 0.35})`);
    g.addColorStop(1, 'rgba(255,170,100,0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

/** How lit the lamps are: 0 by day, rising through the evening to 1 at nightfall. */
export const lampsAt = (day: number) => smooth(0.7, 0.92, day);
