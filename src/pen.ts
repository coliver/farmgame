// The drawing basics every painter shares: the tile size, ink, snow and palette, a ruled line,
// hatching and a steady per-tile hash. Kept apart from render.ts so the painters can share them without a cycle.
export const TILE = 40;
/**
 * True while a thing is being drawn only for its silhouette, to cast as a sun shadow. Draw
 * functions then leave out the little contact shadow they paint on the ground under themselves.
 */
export const cutting = { on: false };
export const INK = '#2b2118';
export const SNOW = '#fbf6ea';

export function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

/** The almanac palette the scene painters share. */
export const C = {
  parchment: '#efe3c8',
  parchDark: '#e2d2ad',
  grass: '#d9d3a4',
  grassInk: '#7d8f5a',
  path: '#eadbb6',
  fieldGround: '#d6c79c',
  soil: '#8a6a46',
  soilWet: '#5b4330',
  ink: INK,
  inkSoft: 'rgba(43,33,24,0.35)',
  ochre: '#c08a2e',
  sage: '#7d8f5a',
  madder: '#9c3b2a',
  indigo: '#34466b',
  pond: '#5d7393',
};

/** A steady pseudo-random number in [0, 1) for a tile, so scattered details stay put. */
export function hash(x: number, y: number, n = 0) {
  let h = (x * 374761393 + y * 668265263 + n * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Diagonal hatching inside a rectangle. */
export function hatch(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, gap: number, color: string) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.strokeStyle = color; ctx.lineWidth = 1;
  for (let i = -h; i < w; i += gap) line(ctx, x + i, y + h, x + i + h, y);
  ctx.restore();
}

/** Each season repaints the plate: grass, foliage and the wildflowers in it. */
export const SEASON_PAL = [
  { grass: '#d9d3a4', ink: '#7d8f5a', leaves: ['#6f8350', '#5f7446'], flowers: ['#e9a6a0', '#fbf6ea'] },
  { grass: '#d3d394', ink: '#6c8547', leaves: ['#5d7a3e', '#4f6a36'], flowers: ['#f1c84b', '#d36b4a'] },
  { grass: '#dcc896', ink: '#9a7f4a', leaves: ['#c0702e', '#a4542a', '#b88a35'], flowers: ['#c08a2e'] },
  { grass: '#e9e5da', ink: '#a8ab9a', leaves: ['#7f8c7c', '#6d7a6c'], flowers: [] as string[] },
];
