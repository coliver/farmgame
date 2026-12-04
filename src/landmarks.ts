// The landmarks on the farm's outer screens, drawn in the same woodcut hand as the rest: fruit on
// the orchard's trees, and the fallen stone shed in the far corner. Painted in map coordinates
// over the static plate. Seasons: 0 Spring, 1 Summer, 2 Fall, 3 Winter.
import { INK, SNOW, cutting } from './pen';
type Ctx = CanvasRenderingContext2D;

/** A steady 0..1 number for a place and a purpose, so the art never shimmers. */
function hash(x: number, y: number, n = 0) {
  const s = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * What hangs in an orchard tree's crown, centred at (cx, cy) with radius about `r`: blossom in
 * Spring, small green apples in Summer, red and gold in Fall. Winter's tree is bare.
 */
export function drawOrchardFruit(ctx: Ctx, cx: number, cy: number, r: number, season: number, seed: number) {
  if (season === 3) return;
  const colours = [['#fbf6ea', '#f3c6cc'], ['#7d9a52', '#8fae5a'], ['#b0472a', '#d9a531']][season];
  for (let i = 0; i < 11; i++) {
    const a = hash(seed, i, 1) * Math.PI * 2, d = Math.sqrt(hash(seed, i, 2)) * r;
    const x = cx + Math.cos(a) * d * 1.1, y = cy + Math.sin(a) * d * 0.8;
    ctx.fillStyle = colours[i % 2];
    ctx.beginPath(); ctx.arc(x, y, season === 0 ? 2 : 2.6, 0, Math.PI * 2); ctx.fill();
    if (season) { ctx.strokeStyle = INK; ctx.lineWidth = 0.7; ctx.stroke(); }
  }
}

const STONE = ['#b5ab98', '#c9bea6', '#a49a86'];

/**
 * A stone shed fallen in: three tiles wide and two deep from its top-left (px, py). A back wall
 * broken at different heights, two low stubs of front wall either side of the doorway, rubble, and
 * ivy over it all; snow caps the stones in Winter.
 */
export function drawRuin(ctx: Ctx, px: number, py: number, season: number) {
  const seed = px * 0.01 + py;
  if (!cutting.on) {
    ctx.fillStyle = 'rgba(52,40,28,0.2)';
    ctx.beginPath(); ctx.ellipse(px + 62, py + 74, 56, 7, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.lineJoin = 'round';
  /** A run of stone from x0 to x1 with its foot at `foot`, broken at heights from `lo` to `hi`. */
  const wall = (x0: number, x1: number, foot: number, lo: number, hi: number, n: number) => {
    const w = 10;
    for (let x = x0, i = 0; x < x1; x += w, i++) {
      const h = lo + hash(seed, i + n, 3) * (hi - lo), top = foot - h;
      for (let y = foot - 8, row = 0; y > top - 7; y -= 8, row++) {
        const bh = Math.min(8, y + 8 - top);
        if (bh <= 1) break;
        ctx.fillStyle = STONE[(i * 3 + row) % 3];
        const off = row % 2 ? 4 : 0;
        ctx.fillRect(x - off + 1, y + 8 - bh, w - 1, bh); ctx.strokeRect(x - off + 1, y + 8 - bh, w - 1, bh);
      }
      if (season === 3) { ctx.fillStyle = SNOW; ctx.fillRect(x + 1, top - 1, w - 1, 3); }
    }
  };
  wall(px + 10, px + 110, py + 46, 22, 44, 0);            // the back wall, broken along its top
  wall(px + 6, px + 44, py + 70, 8, 22, 10);              // the front stub, left of the doorway
  wall(px + 76, px + 114, py + 70, 6, 18, 20);            // and right of it
  // the doorway's fallen lintel, on the ground
  ctx.fillStyle = STONE[1]; ctx.beginPath();
  ctx.moveTo(px + 48, py + 66); ctx.lineTo(px + 72, py + 63); ctx.lineTo(px + 74, py + 68); ctx.lineTo(px + 50, py + 71); ctx.closePath(); ctx.fill(); ctx.stroke();
  // rubble
  for (let i = 0; i < 9; i++) {
    const x = px + 8 + hash(seed, i, 4) * 104, y = py + 56 + hash(seed, i, 5) * 20, r = 2 + hash(seed, i, 6) * 3;
    ctx.fillStyle = STONE[i % 3];
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // ivy, and a few leaves of it down on the stones
  if (season < 3) {
    const ivy = ['#6f8350', '#4f6a36', '#8b5a2a'][season];
    for (let i = 0; i < 14; i++) {
      const x = px + 12 + hash(seed, i, 7) * 96, y = py + 20 + hash(seed, i, 8) * 30;
      ctx.fillStyle = ivy; ctx.strokeStyle = INK; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.ellipse(x, y, 4.5, 3.2, hash(seed, i, 9) * 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  // grass and a little elderflower pushing up through the floor
  ctx.strokeStyle = season === 3 ? '#b8a77a' : '#4f6a36'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    const x = px + 46 + hash(seed, i, 10) * 30, y = py + 58 + hash(seed, i, 11) * 8;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 2, y - 7); ctx.moveTo(x, y); ctx.lineTo(x + 2, y - 8); ctx.stroke();
  }
  ctx.lineCap = 'butt';
}
