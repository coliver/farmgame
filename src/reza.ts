// Reza the raccoon: the night he will come, he waits at the woods' edge; the morning after, his tracks.
import { C, TILE } from './pen';

const FUR = '#8d8579';
const FUR_DARK = '#5d564d';
const MASK = '#2b2118';
const PALE = '#ddd5c4';

/**
 * Reza sitting up at the woods' edge, ringed tail curled beside him, looking about now and then.
 * `px`, `py` is his tile's top-left. Drawn before the hour's grade, so the dark falls over him.
 */
export function drawReza(ctx: CanvasRenderingContext2D, px: number, py: number, t: number, calm = false) {
  const cx = px + TILE / 2, base = py + TILE - 6;
  const look = calm ? 0 : Math.sin(t / 900) > 0.6 ? 2 : Math.sin(t / 900) < -0.6 ? -2 : 0;
  const bob = calm ? 0 : Math.sin(t / 380) * 0.6;
  ctx.save();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = C.ink;
  ctx.lineJoin = 'round';
  // shadow
  ctx.fillStyle = 'rgba(43,33,24,0.25)';
  ctx.beginPath(); ctx.ellipse(cx, base + 1, 11, 3, 0, 0, Math.PI * 2); ctx.fill();
  // tail: a curl to the right, ringed
  const sway = calm ? 0 : Math.sin(t / 700) * 2;
  ctx.fillStyle = FUR;
  ctx.beginPath();
  ctx.moveTo(cx + 4, base - 3);
  ctx.quadraticCurveTo(cx + 16, base - 1, cx + 15 + sway, base - 13);
  ctx.quadraticCurveTo(cx + 13 + sway, base - 18, cx + 10 + sway, base - 14);
  ctx.quadraticCurveTo(cx + 11, base - 6, cx + 3, base - 7);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.clip();
  ctx.fillStyle = MASK;
  for (const r of [[cx + 9, base - 3], [cx + 14, base - 7], [cx + 14 + sway, base - 12]]) {
    ctx.beginPath(); ctx.arc(r[0], r[1], 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // body, sitting up
  ctx.fillStyle = FUR;
  ctx.beginPath(); ctx.ellipse(cx, base - 8 + bob / 2, 8, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = PALE;
  ctx.beginPath(); ctx.ellipse(cx, base - 6 + bob / 2, 4, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  // forepaws, held together
  ctx.fillStyle = FUR_DARK;
  ctx.beginPath(); ctx.arc(cx - 2, base - 10 + bob, 1.6, 0, Math.PI * 2); ctx.arc(cx + 2, base - 10 + bob, 1.6, 0, Math.PI * 2); ctx.fill();
  // head
  const hx = cx + look, hy = base - 19 + bob;
  ctx.fillStyle = FUR;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(hx + s * 3, hy - 4); ctx.lineTo(hx + s * 6.5, hy - 9); ctx.lineTo(hx + s * 7, hy - 2); ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(hx, hy, 7, 5.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = PALE;
  ctx.beginPath(); ctx.ellipse(hx, hy + 2, 3.5, 2.6, 0, 0, Math.PI * 2); ctx.fill();
  // the mask, and his nose
  ctx.fillStyle = MASK;
  ctx.beginPath(); ctx.ellipse(hx - 3, hy - 0.5, 2.8, 1.8, -0.3, 0, Math.PI * 2); ctx.ellipse(hx + 3, hy - 0.5, 2.8, 1.8, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx, hy + 2.6, 1, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** His eyes, catching what light there is: drawn after the grade, so they shine in the dark. */
export function drawRezaEyes(ctx: CanvasRenderingContext2D, px: number, py: number, t: number, calm = false) {
  const blink = !calm && t % 4200 < 140;
  if (blink) return;
  const look = calm ? 0 : Math.sin(t / 900) > 0.6 ? 2 : Math.sin(t / 900) < -0.6 ? -2 : 0;
  const bob = calm ? 0 : Math.sin(t / 380) * 0.6;
  const hx = px + TILE / 2 + look, hy = py + TILE - 6 - 19 + bob - 0.5;
  ctx.save();
  ctx.fillStyle = 'rgba(232,214,140,0.95)';
  ctx.shadowColor = 'rgba(232,214,140,0.8)';
  ctx.shadowBlur = 4;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(hx + s * 3, hy, 0.9, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

/**
 * Reza's tracks over a plot he raided: little hand-like prints walking in from `from` (the way he
 * came) and back out. Drawn on the soil, under the crops.
 */
export function drawTracks(ctx: CanvasRenderingContext2D, px: number, py: number, from: 'up' | 'down' | 'left' | 'right') {
  const rot = { down: 0, left: Math.PI / 2, up: Math.PI, right: -Math.PI / 2 }[from];
  ctx.save();
  ctx.translate(px + TILE / 2, py + TILE / 2);
  ctx.rotate(rot);
  ctx.fillStyle = 'rgba(239,227,200,0.6)';
  // two lines of prints, in and out, from the far edge (y = +TILE/2) to the middle
  const steps = [[-6, 17], [-3, 9], [-6, 1], [-3, -7], [5, -4], [8, 4], [5, 12]];
  steps.forEach(([x, y], i) => {
    const out = i >= 4;
    print(ctx, x, y, out ? Math.PI : 0);
  });
  ctx.restore();
}

/** One print: a palm and five slim toes, like a small hand. */
function print(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1.4, 1.4);
  ctx.beginPath(); ctx.ellipse(0, 0.6, 1.5, 1.2, 0, 0, Math.PI * 2); ctx.fill();
  for (let k = -2; k <= 2; k++) {
    ctx.beginPath(); ctx.arc(k * 1.1, -1.6 - (2 - Math.abs(k)) * 0.35, 0.45, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
