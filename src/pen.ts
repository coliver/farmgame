// The drawing basics every painter shares: the tile size, the ink and the snow, and a ruled line.
// Kept apart from render.ts so the scene painters it imports can use them without a cycle.
export const TILE = 40;
export const INK = '#2b2118';
export const SNOW = '#fbf6ea';

export function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}
