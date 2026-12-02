// The road and the town, drawn in the same woodcut hand as the farm. Every function paints in
// map coordinates over the static plate, and takes the tile (or the top-left of the footprint).
import { STORE } from './game';

const INK = '#2b2118';
const TILE = 40;
type Ctx = CanvasRenderingContext2D;

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

/** A shadow on the ground under something that stands. */
function groundShadow(ctx: Ctx, x: number, y: number, rx: number, ry: number) {
  ctx.fillStyle = 'rgba(52,40,28,0.2)';
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

/** A post with two arms and a slate on each, pointing along the lane. */
export function drawSign(ctx: Ctx, px: number, py: number, east: string, west: string) {
  groundShadow(ctx, px + 22, py + 36, 12, 3.5);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
  ctx.fillStyle = '#6b4a2e'; ctx.fillRect(px + 18, py + 6, 4, 31); ctx.strokeRect(px + 18, py + 6, 4, 31);
  const arm = (y: number, label: string, dir: 1 | -1) => {
    const w = 26, x = dir > 0 ? px + 22 : px + 18 - w;
    ctx.fillStyle = '#c9a66b';
    ctx.beginPath();
    if (dir > 0) { ctx.moveTo(x, y); ctx.lineTo(x + w - 5, y); ctx.lineTo(x + w, y + 5.5); ctx.lineTo(x + w - 5, y + 11); ctx.lineTo(x, y + 11); }
    else { ctx.moveTo(x + w, y); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 5.5); ctx.lineTo(x + 5, y + 11); ctx.lineTo(x + w, y + 11); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.font = '7px "IM Fell English SC", serif'; ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2 + (dir > 0 ? -1 : 1), y + 8, w - 8);
  };
  arm(py + 6, east, 1);
  arm(py + 18, west, -1);
  ctx.fillStyle = '#4a3624'; ctx.beginPath(); ctx.arc(px + 20, py + 5, 3, Math.PI, 0); ctx.fill(); ctx.stroke();
}

/** A stone basin with a pillar and a plume of water, set on a ring of flagstones. */
export function drawFountain(ctx: Ctx, px: number, py: number, t: number, calm: boolean) {
  const cx = px + 20, base = py + 36;
  groundShadow(ctx, cx + 3, base + 1, 19, 5);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
  // the basin
  ctx.fillStyle = '#b3a68c';
  ctx.beginPath(); ctx.ellipse(cx, base - 5, 19, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5d7393';
  ctx.beginPath(); ctx.ellipse(cx, base - 6, 15, 5.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 0.8; ctx.stroke();
  // the rim's front course
  ctx.lineWidth = 1.5; ctx.fillStyle = '#c9bea6';
  ctx.beginPath(); ctx.ellipse(cx, base - 3, 19, 8, 0, 0, Math.PI); ctx.lineTo(cx - 19, base - 5); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 0.7; ctx.strokeStyle = 'rgba(43,33,24,0.55)';
  for (const x of [-12, -4, 4, 12]) line(ctx, cx + x, base - 3 + Math.sqrt(1 - (x / 19) ** 2) * 8 - 6, cx + x, base - 3 + Math.sqrt(1 - (x / 19) ** 2) * 8);
  // the pillar and its bowl
  ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.fillStyle = '#b3a68c';
  ctx.fillRect(cx - 3, base - 24, 6, 18); ctx.strokeRect(cx - 3, base - 24, 6, 18);
  ctx.beginPath(); ctx.ellipse(cx, base - 24, 8, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // the water, falling in a few arcs
  ctx.strokeStyle = '#a9c4de'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
  const k = calm ? 0 : t / 400;
  for (let i = -2; i <= 2; i++) {
    const sway = calm ? 0 : Math.sin(k + i) * 0.6;
    ctx.beginPath(); ctx.moveTo(cx, base - 25);
    ctx.quadraticCurveTo(cx + i * 4 + sway, base - 36, cx + i * 7 + sway, base - 13);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

/** A small timber cottage, three tiles by two, with a thatch roof, a door and a shuttered window. */
export function drawCottage(ctx: Ctx, px: number, py: number, hue = 0) {
  const w = 3 * TILE, L = px + 4, R = px + w - 4, eave = py + 26, foot = py + 2 * TILE - 4;
  groundShadow(ctx, px + w / 2 + 8, foot + 1, w / 2, 5);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
  ctx.fillStyle = ['#ead9b2', '#e0cba0', '#d8d9b8'][hue % 3];
  ctx.fillRect(L, eave, R - L, foot - eave); ctx.strokeRect(L, eave, R - L, foot - eave);
  // timber frame
  ctx.fillStyle = '#5a3e28'; ctx.lineWidth = 1;
  for (const x of [L, R - 4, L + 38]) { ctx.fillRect(x, eave, 4, foot - eave); ctx.strokeRect(x, eave, 4, foot - eave); }
  ctx.fillRect(L, eave + 22, R - L, 3);
  // door, with an arched head
  const dx = L + 12, dw = 16, dtop = eave + 12;
  ctx.fillStyle = '#6b4a2e'; ctx.lineWidth = 1.5; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.moveTo(dx, foot); ctx.lineTo(dx, dtop + 6); ctx.arc(dx + dw / 2, dtop + 6, dw / 2, Math.PI, 0); ctx.lineTo(dx + dw, foot); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c08a2e'; ctx.beginPath(); ctx.arc(dx + dw - 3, foot - 9, 1.2, 0, Math.PI * 2); ctx.fill();
  // window with shutters
  const wx = L + 52, wy = eave + 10, ww = 20, wh = 16;
  ctx.fillStyle = '#34466b'; ctx.fillRect(wx, wy, ww, wh); ctx.lineWidth = 1.6; ctx.strokeRect(wx, wy, ww, wh);
  ctx.lineWidth = 0.8; line(ctx, wx + ww / 2, wy, wx + ww / 2, wy + wh); line(ctx, wx, wy + wh / 2, wx + ww, wy + wh / 2);
  ctx.fillStyle = '#5d7393';
  for (const sx of [wx - 6, wx + ww]) { ctx.fillRect(sx, wy - 1, 5, wh + 2); ctx.strokeRect(sx, wy - 1, 5, wh + 2); }
  // thatch roof, in shaggy rows
  const rl = px - 2, rr = px + w + 2, top = py + 2;
  ctx.fillStyle = ['#b89a58', '#a98a4c', '#9c8f5a'][hue % 3]; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(rl, eave + 4); ctx.lineTo(px + 22, top); ctx.lineTo(rr - 22, top); ctx.lineTo(rr, eave + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(43,33,24,0.45)'; ctx.lineWidth = 1;
  for (let y = top + 5; y < eave + 6; y += 5) {
    for (let x = rl + ((y / 5) % 2) * 3; x < rr; x += 6) line(ctx, x, y, x + 2, y + 4);
  }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(rl, eave + 4); ctx.lineTo(px + 22, top); ctx.lineTo(rr - 22, top); ctx.lineTo(rr, eave + 4); ctx.closePath(); ctx.stroke();
  ctx.fillStyle = 'rgba(43,33,24,0.25)'; ctx.fillRect(L, eave + 4, R - L, 4);
}

/**
 * The store: a long timber shopfront on the lane, a striped awning over the door, windows heaped
 * with seed packets and tools, and a hanging sign. Its footprint is `STORE`.
 */
export function drawStore(ctx: Ctx) {
  const L = STORE.x0 * TILE + 2, R = (STORE.x1 + 1) * TILE - 2, top = STORE.y0 * TILE - 2, foot = (STORE.y1 + 1) * TILE - 4;
  const eave = top + 40, sill = foot - 10;
  groundShadow(ctx, (L + R) / 2 + 10, foot + 1, (R - L) / 2, 5);
  ctx.strokeStyle = INK;
  // stone footing
  ctx.fillStyle = '#b3a68c'; ctx.lineWidth = 1.5;
  ctx.fillRect(L - 2, sill, R - L + 4, foot - sill); ctx.strokeRect(L - 2, sill, R - L + 4, foot - sill);
  ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(43,33,24,0.55)';
  for (let x = L + 4, k = 0; x < R; x += 14, k++) line(ctx, x + (k % 2) * 7, sill, x + (k % 2) * 7, foot);
  // walls and a timber frame
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.fillStyle = '#ead9b2';
  ctx.fillRect(L, eave, R - L, sill - eave); ctx.strokeRect(L, eave, R - L, sill - eave);
  ctx.fillStyle = '#5a3e28'; ctx.lineWidth = 1;
  for (const x of [L, R - 4, STORE.door.x * TILE - 6, (STORE.door.x + 1) * TILE + 2]) { ctx.fillRect(x, eave, 4, sill - eave); ctx.strokeRect(x, eave, 4, sill - eave); }
  ctx.fillRect(L, eave + 14, R - L, 4); ctx.strokeRect(L, eave + 14, R - L, 4);
  // shop windows, each with a sill of wares
  const window = (wx: number, kind: 'seeds' | 'tools') => {
    const ww = 52, wy = eave + 22, wh = 38;
    ctx.fillStyle = '#34466b'; ctx.fillRect(wx, wy, ww, wh);
    ctx.fillStyle = 'rgba(239,227,200,0.3)'; ctx.fillRect(wx + 3, wy + 3, 10, 7);
    ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.strokeRect(wx, wy, ww, wh);
    ctx.lineWidth = 1; line(ctx, wx + ww / 2, wy, wx + ww / 2, wy + wh);
    // the wares standing on the sill
    ctx.lineWidth = 0.9;
    if (kind === 'seeds') {
      for (let i = 0; i < 5; i++) {
        const x = wx + 4 + i * 9, h = 13 + (i % 2) * 4;
        ctx.fillStyle = ['#f0d9a0', '#d9b0a0', '#b8cf9a', '#e8c8d8', '#d0c090'][i];
        ctx.fillRect(x, wy + wh - h, 8, h); ctx.strokeRect(x, wy + wh - h, 8, h);
        ctx.fillStyle = ['#9c3b2a', '#6f8350', '#c08a2e', '#34466b', '#7a4a36'][i];
        ctx.beginPath(); ctx.arc(x + 4, wy + wh - h + 6, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // a trowel, a hoe, a watering can
      ctx.fillStyle = '#9a9a98';
      ctx.fillRect(wx + 6, wy + wh - 12, 8, 12); ctx.strokeRect(wx + 6, wy + wh - 12, 8, 12);
      ctx.fillStyle = '#6b4a2e'; ctx.fillRect(wx + 26, wy + 8, 2.5, wh - 8); line(ctx, wx + 20, wy + 9, wx + 31, wy + 9);
      ctx.fillStyle = '#7d8f5a';
      ctx.fillRect(wx + 34, wy + wh - 13, 13, 13); ctx.strokeRect(wx + 34, wy + wh - 13, 13, 13);
      line(ctx, wx + 34, wy + wh - 9, wx + 29, wy + wh - 16);
    }
    // the sill, with a planter on it
    ctx.fillStyle = '#6b4a2e'; ctx.lineWidth = 1.2;
    ctx.fillRect(wx - 3, wy + wh, ww + 6, 4); ctx.strokeRect(wx - 3, wy + wh, ww + 6, 4);
  };
  window(L + 10, 'seeds');
  window(R - 62, 'tools');
  // the door: double leaf, with a bell on a bracket
  const dx = STORE.door.x * TILE, dw = TILE, dtop = eave + 18;
  ctx.fillStyle = '#6b4a2e'; ctx.lineWidth = 2; ctx.strokeStyle = INK;
  ctx.fillRect(dx + 3, dtop, dw - 6, sill - dtop); ctx.strokeRect(dx + 3, dtop, dw - 6, sill - dtop);
  ctx.lineWidth = 0.8; line(ctx, dx + dw / 2, dtop, dx + dw / 2, sill);
  ctx.fillStyle = '#34466b'; ctx.fillRect(dx + 8, dtop + 5, dw / 2 - 8, 11); ctx.fillRect(dx + dw / 2 + 1, dtop + 5, dw / 2 - 9, 11);
  ctx.fillStyle = '#c08a2e'; ctx.beginPath(); ctx.arc(dx + dw / 2 - 3, sill - 12, 1.3, 0, Math.PI * 2); ctx.arc(dx + dw / 2 + 3, sill - 12, 1.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9bea6'; ctx.lineWidth = 1.2; ctx.fillRect(dx - 1, sill, dw + 2, 6); ctx.strokeRect(dx - 1, sill, dw + 2, 6);
  // the striped awning over the door
  const ax0 = dx - 14, ax1 = dx + dw + 14, ay = dtop - 1;
  for (let i = 0; i < 8; i++) {
    const x = ax0 + i * ((ax1 - ax0) / 8), w = (ax1 - ax0) / 8;
    ctx.fillStyle = i % 2 ? '#efe3c8' : '#9c3b2a'; ctx.lineWidth = 1; ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.moveTo(x, ay); ctx.lineTo(x + w, ay); ctx.lineTo(x + w - 1, ay + 17); ctx.arc(x + w / 2, ay + 17, w / 2 - 1, 0, Math.PI); ctx.lineTo(x + 1, ay + 17); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // the roof: a long shingled slope over the whole frontage
  const rl = L - 8, rr = R + 8, rtop = top - 6;
  ctx.fillStyle = '#34466b'; ctx.lineWidth = 2; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.moveTo(rl, eave + 2); ctx.lineTo(rl + 22, rtop); ctx.lineTo(rr - 22, rtop); ctx.lineTo(rr, eave + 2); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(239,227,200,0.35)'; ctx.lineWidth = 1;
  for (let row = 0, y = rtop + 8; y < eave + 6; y += 8, row++) {
    ctx.beginPath();
    for (let x = rl + (row % 2) * 6; x < rr; x += 12) { ctx.moveTo(x + 12, y); ctx.arc(x + 6, y, 6, 0, Math.PI); }
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(rl, eave + 2); ctx.lineTo(rl + 22, rtop); ctx.lineTo(rr - 22, rtop); ctx.lineTo(rr, eave + 2); ctx.closePath(); ctx.stroke();
  ctx.fillStyle = 'rgba(43,33,24,0.25)'; ctx.fillRect(L, eave, R - L, 5);
  // the hanging sign: a bracket off the frontage and a board with a seed
  const sx = R - 6;
  ctx.strokeStyle = INK; ctx.lineWidth = 1.6; line(ctx, sx, eave + 8, sx + 16, eave + 8);
  ctx.lineWidth = 0.9; line(ctx, sx + 4, eave + 8, sx + 4, eave + 16); line(ctx, sx + 14, eave + 8, sx + 14, eave + 16);
  ctx.fillStyle = '#efe3c8'; ctx.lineWidth = 1.4;
  ctx.fillRect(sx, eave + 16, 18, 15); ctx.strokeRect(sx, eave + 16, 18, 15);
  ctx.fillStyle = '#6f8350'; ctx.beginPath(); ctx.ellipse(sx + 9, eave + 24, 3, 4.5, 0.5, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 0.8; ctx.stroke();
  // the name along the fascia
  ctx.font = '10px "IM Fell English SC", serif'; ctx.textAlign = 'center';
  const name = 'SEEDS & SUNDRIES', mid = (L + R) / 2 - 6, half = ctx.measureText(name).width / 2 + 6;
  ctx.fillStyle = '#f3e7c8'; ctx.strokeStyle = INK; ctx.lineWidth = 1;
  ctx.fillRect(mid - half, eave + 1, half * 2, 13); ctx.strokeRect(mid - half, eave + 1, half * 2, 13);
  ctx.fillStyle = INK; ctx.fillText(name, mid, eave + 10.5);
}

/** The lit windows of the store and the cottages, glowing through the dusk. */
export function drawTownLights(ctx: Ctx, dusk: number, t: number, calm: boolean) {
  if (dusk < 0.005) return;
  const flick = calm ? 1 : 0.92 + 0.08 * Math.sin(t / 90) * Math.sin(t / 230);
  const spots: [number, number][] = [
    [STORE.x0 * TILE + 38, (STORE.y0 + 1) * TILE + 20], [(STORE.x1 + 1) * TILE - 38, (STORE.y0 + 1) * TILE + 20],
    [2 * TILE + 66, 6 * TILE + 26], [15 * TILE + 66, 5 * TILE + 26],
  ];
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [x, y] of spots) {
    const grd = ctx.createRadialGradient(x, y, 2, x, y, 52);
    grd.addColorStop(0, `rgba(255,170,70,${0.42 * dusk * flick})`);
    grd.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = grd; ctx.fillRect(x - 52, y - 52, 104, 104);
  }
  ctx.restore();
}
