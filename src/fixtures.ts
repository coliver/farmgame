// Placed things: stones, fences, flowerbeds, skeps, lanterns, benches, the keepsakes, and the bees about them.
import type { FixtureId } from './data';
import { wind } from './ambient';
import { C, TILE, hash, line, cutting } from './pen';
import type { Game } from './game';
import { lampsAt } from './light';

/** How tall each placed thing stands, for its shadow. */
export const FIXTURE_H: Partial<Record<FixtureId, number>> = {
  stones: 0, flowerbed: 8, fence: 16, sprinkler: 10, bench: 14, chest: 14, skep: 18, sundial: 18, birdbath: 20,
  scarecrow: 36, lantern: 36, weathervane: 42,
};

/** What a placed thing needs to know about its surroundings to be drawn. */
export interface FixtureScene {
  season: number;
  t: number;
  calm: boolean;
  /** Fence neighbours, for the rails. */
  link?: { l: boolean; r: boolean; u: boolean; d: boolean };
  /** How far through the day it is, for the sundial: 0 at dawn, 1 at nightfall. */
  day?: number;
}

/** Anything placed on the farm, on its tile. */
export function drawFixture(ctx: CanvasRenderingContext2D, id: FixtureId, px: number, py: number, scene: FixtureScene) {
  const cx = px + TILE / 2, cy = py + TILE / 2;
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
  switch (id) {
    case 'stones': return drawStones(ctx, px, py, scene.season);
    case 'fence': return drawFence(ctx, px, py, scene.link ?? { l: false, r: false, u: false, d: false }, scene.season);
    case 'flowerbed': return drawFlowerbed(ctx, px, py, scene);
    case 'skep': return drawSkep(ctx, px, py, scene.season);
    case 'lantern': return drawLantern(ctx, px, py, scene.season);
    case 'bench': return drawBench(ctx, px, py, scene.season);
    case 'sundial': return drawSundial(ctx, px, py, scene);
    case 'chest': return drawChest(ctx, px, py, scene.season);
    case 'birdbath': return drawBirdbath(ctx, px, py, scene);
    case 'stall': return drawStall(ctx, px, py, scene.season);
    case 'dolly': return drawDolly(ctx, px, py, scene);
    case 'weathervane': return drawWeathervane(ctx, px, py, scene);
  }
  if (id === 'sprinkler') {
    // a brass rotor on a stubby standpipe, four nozzles and a puddle of wet around it
    ctx.fillStyle = 'rgba(52,70,107,0.25)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 12, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6d7277'; ctx.fillRect(cx - 2.5, cy, 5, 12); ctx.strokeRect(cx - 2.5, cy, 5, 12);
    ctx.fillStyle = '#c9a24a';
    for (const [dx, dy] of [[-11, 0], [11, 0], [0, -6], [0, 5]]) {
      ctx.lineWidth = 3.2; ctx.strokeStyle = C.ink; line(ctx, cx, cy - 1, cx + dx, cy - 1 + dy);
      ctx.lineWidth = 1.6; ctx.strokeStyle = '#c9a24a'; line(ctx, cx, cy - 1, cx + dx, cy - 1 + dy);
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx + dx, cy - 1 + dy, 1.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.ellipse(cx, cy - 2, 5, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,248,210,0.7)'; ctx.fillRect(cx - 3, cy - 4, 2, 1.5);
    return;
  }
  // scarecrow: a pole and crossbar, a patched coat with straw at the cuffs, a sack head and a slouch hat
  ctx.fillStyle = 'rgba(52,40,28,0.2)';
  ctx.beginPath(); ctx.ellipse(cx + 2, cy + 17, 10, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = '#6b4a2e'; line(ctx, cx, cy - 8, cx, cy + 17);
  ctx.lineWidth = 2.5; line(ctx, cx - 15, cy - 3, cx + 15, cy - 3);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4;
  // straw sprouting from the sleeves
  ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 1.2;
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) line(ctx, cx + s * 13, cy - 3, cx + s * (17 + k), cy - 6 + k * 3);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4;
  // coat with a patch
  ctx.fillStyle = '#5d7393';
  ctx.beginPath(); ctx.moveTo(cx - 13, cy - 5); ctx.lineTo(cx + 13, cy - 5); ctx.lineTo(cx + 13, cy - 1);
  ctx.lineTo(cx + 7, cy); ctx.lineTo(cx + 8, cy + 10); ctx.lineTo(cx + 3, cy + 8); ctx.lineTo(cx, cy + 11); ctx.lineTo(cx - 4, cy + 8);
  ctx.lineTo(cx - 8, cy + 10); ctx.lineTo(cx - 7, cy); ctx.lineTo(cx - 13, cy - 1); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = C.ochre; ctx.fillRect(cx + 1, cy + 1, 5, 4); ctx.lineWidth = 0.8; ctx.strokeRect(cx + 1, cy + 1, 5, 4);
  ctx.setLineDash([1.5, 1.5]); ctx.strokeRect(cx + 1.8, cy + 1.8, 3.4, 2.4); ctx.setLineDash([]);
  // sack head with a stitched grin and button eyes
  ctx.fillStyle = '#d9c08a'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.ellipse(cx, cy - 11, 6.5, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = C.ink;
  ctx.beginPath(); ctx.arc(cx - 2.5, cy - 12, 1.2, 0, Math.PI * 2); ctx.arc(cx + 2.5, cy - 12, 1.2, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.arc(cx, cy - 10, 3, 0.3, Math.PI - 0.3); ctx.stroke();
  for (const d of [-2, 0, 2]) line(ctx, cx + d, cy - 8.2, cx + d, cy - 6.6);
  ctx.strokeStyle = '#8a6a46'; ctx.lineWidth = 1.5; line(ctx, cx - 4, cy - 5.5, cx + 4, cy - 5.5); // the tie at the neck
  // slouch hat, tipped
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.fillStyle = '#6b4a2e';
  ctx.save(); ctx.translate(cx, cy - 16); ctx.rotate(-0.15);
  ctx.beginPath(); ctx.ellipse(0, 0, 11, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-5, -1); ctx.quadraticCurveTo(-5, -9, 1, -8); ctx.quadraticCurveTo(6, -8, 5, -1); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

const shadow = (ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) => {
  if (cutting.on) return;
  ctx.fillStyle = 'rgba(52,40,28,0.2)';
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
};
const snowCap = (ctx: CanvasRenderingContext2D, x: number, y: number, rx: number) => {
  ctx.fillStyle = '#fbf6ea'; ctx.strokeStyle = 'rgba(43,33,24,0.45)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.32, 0, Math.PI, 0); ctx.fill(); ctx.stroke();
};

/** Three or four flat flagstones, set a little askew, with moss in the cracks. */
function drawStones(ctx: CanvasRenderingContext2D, px: number, py: number, season: number) {
  const n = px * 3 + py;
  const spots = hash(n, 1, 110) < 0.5
    ? [[12, 12, 9, 6.5], [28, 15, 8, 6], [15, 29, 8.5, 6], [30, 30, 7, 5.5]]
    : [[11, 14, 8, 6], [27, 10, 9, 6], [21, 27, 10, 7]];
  ctx.fillStyle = season === 3 ? '#a8ab9a' : '#7d8f5a';
  for (let i = 0; i < 5; i++) ctx.fillRect(px + 6 + hash(n, i, 111) * 28, py + 6 + hash(n, i, 112) * 28, 2, 1.4);
  for (const [i, [sx, sy, rx, ry]] of spots.entries()) {
    const x = px + sx + (hash(n, i, 113) - 0.5) * 3, y = py + sy + (hash(n, i, 114) - 0.5) * 3, a = (hash(n, i, 115) - 0.5) * 0.7;
    ctx.fillStyle = 'rgba(52,40,28,0.25)';
    ctx.beginPath(); ctx.ellipse(x + 1, y + 1.6, rx, ry, a, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hash(n, i, 116) < 0.5 ? '#c9bea6' : '#b5ab98'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let k = 0; k <= 6; k++) {
      const t = (k / 6) * Math.PI * 2, wob = 1 + (hash(n, i * 7 + k, 117) - 0.5) * 0.22;
      const ex = Math.cos(t) * rx * wob, ey = Math.sin(t) * ry * wob;
      const qx = x + ex * Math.cos(a) - ey * Math.sin(a), qy = y + ex * Math.sin(a) + ey * Math.cos(a);
      if (k === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = season === 3 ? 'rgba(251,246,234,0.9)' : 'rgba(255,248,220,0.35)';
    ctx.beginPath(); ctx.ellipse(x - rx * 0.25, y - ry * 0.3, rx * 0.45, ry * 0.35, a, 0, Math.PI * 2); ctx.fill();
  }
}

/**
 * A split-rail fence: a post on its tile, two rails running to each fence beside it. A post on its
 * own carries short rail stubs, so a single length still reads as fence.
 */
function drawFence(ctx: CanvasRenderingContext2D, px: number, py: number, link: { l: boolean; r: boolean; u: boolean; d: boolean }, season: number) {
  const cx = px + TILE / 2, base = py + TILE - 8, top = base - 20;
  const wood = '#8a6a46', dark = '#5a3e28';
  const rail = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.lineCap = 'round';
    ctx.strokeStyle = C.ink; ctx.lineWidth = 4.2; line(ctx, x1, y1, x2, y2);
    ctx.strokeStyle = wood; ctx.lineWidth = 2.4; line(ctx, x1, y1, x2, y2);
    ctx.lineCap = 'butt';
  };
  shadow(ctx, cx + 2, base + 1, 5, 2);
  const alone = !link.l && !link.r && !link.u && !link.d;
  // rails across: to the right neighbour's post, and stubs where nothing joins
  const reachR = link.r ? TILE : alone ? 15 : 0, reachL = alone ? 15 : 0;
  for (const h of [6, 14]) {
    // a rail back to the fence below is laid before this post, so both posts stand over it
    if (link.d) rail(cx, base - h, cx, base + TILE - h);
    if (reachR || reachL) rail(cx - reachL, base - h, cx + reachR, base - h);
    if (link.r) { ctx.fillStyle = 'rgba(52,40,28,0.15)'; ctx.fillRect(cx + 3, base + 2, TILE - 6, 2); }
  }
  // the post, split and weathered, with a pointed top
  ctx.fillStyle = wood; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(cx - 3, base); ctx.lineTo(cx - 3, top + 3); ctx.lineTo(cx, top); ctx.lineTo(cx + 3, top + 3); ctx.lineTo(cx + 3, base); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = dark; ctx.fillRect(cx + 1, top + 3, 2, base - top - 3);
  ctx.strokeStyle = 'rgba(30,24,14,0.5)'; ctx.lineWidth = 0.7; line(ctx, cx - 1, top + 6, cx - 1, base - 3);
  if (season === 3) snowCap(ctx, cx, top + 2, 4);
}

/** The flowers a bed holds each season: tulips, then marigolds and daisies, asters, and hellebores in snow. */
const BED_FLOWERS = [
  ['#c3302c', '#f0b8c0', '#f1c84b'],
  ['#f1c84b', '#d36b4a', '#fbf6ea'],
  ['#7b4f8f', '#d9772a', '#b8475a'],
  ['#fbf6ea', '#e9a6a0'],
];

/** A round bed of dark earth ringed with stones, full of the season's flowers, nodding in the wind. */
function drawFlowerbed(ctx: CanvasRenderingContext2D, px: number, py: number, scene: FixtureScene) {
  const cx = px + TILE / 2, cy = py + TILE / 2 + 6, n = px * 5 + py;
  shadow(ctx, cx + 2, cy + 3, 17, 7);
  ctx.fillStyle = '#4a3624'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.ellipse(cx, cy, 16, 8.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // a ring of edging stones
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const sx = cx + Math.cos(a) * 16, sy = cy + Math.sin(a) * 8.5;
    ctx.fillStyle = k % 3 ? '#c9bea6' : '#b5ab98';
    ctx.beginPath(); ctx.ellipse(sx, sy, 3, 2, a, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  const cols = BED_FLOWERS[scene.season];
  const spots = [[-9, -1], [-3, -4], [4, -3], [10, 0], [-6, 3], [1, 2], [7, 4]];
  for (const [i, [dx, dy]] of spots.entries()) {
    const fx = cx + dx, fy = cy + dy, h = 9 + hash(n, i, 120) * 6;
    const sway = scene.calm ? 0 : wind(px + dx * 3, scene.t) * 2.2;
    const hx = fx + sway, hy = fy - h;
    ctx.strokeStyle = scene.season === 3 ? '#4b6845' : '#5f7446'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.quadraticCurveTo(fx, fy - h * 0.5, hx, hy); ctx.stroke();
    ctx.fillStyle = '#6f8350'; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.ellipse(fx + 2.5, fy - h * 0.35, 2.6, 1.1, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const col = cols[(i + Math.floor(hash(n, 0, 121) * 3)) % cols.length];
    ctx.fillStyle = col; ctx.lineWidth = 0.7;
    if (scene.season === 0) {
      // a tulip cup
      ctx.beginPath(); ctx.moveTo(hx - 3, hy - 3); ctx.lineTo(hx - 1.5, hy); ctx.quadraticCurveTo(hx, hy + 2.5, hx + 1.5, hy);
      ctx.lineTo(hx + 3, hy - 3); ctx.lineTo(hx + 1, hy - 1.5); ctx.lineTo(hx, hy - 3.5); ctx.lineTo(hx - 1, hy - 1.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      const petals = scene.season === 2 ? 8 : 6, pr = scene.season === 2 ? 2.6 : 2.2;
      for (let k = 0; k < petals; k++) {
        const a = (k / petals) * Math.PI * 2;
        ctx.beginPath(); ctx.ellipse(hx + Math.cos(a) * pr, hy + Math.sin(a) * pr * 0.8, 1.6, 1, a, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = scene.season === 3 ? '#c9d36b' : '#c08a2e';
      ctx.beginPath(); ctx.arc(hx, hy, 1.1, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (scene.season === 3) { ctx.fillStyle = 'rgba(251,246,234,0.85)'; ctx.beginPath(); ctx.ellipse(cx - 6, cy + 3, 6, 2, 0, 0, Math.PI * 2); ctx.fill(); }
}

/** A straw skep: coiled bands of straw in a dome, a dark doorway at its foot, on a little stool. */
function drawSkep(ctx: CanvasRenderingContext2D, px: number, py: number, season: number) {
  const cx = px + TILE / 2, base = py + TILE - 9;
  shadow(ctx, cx + 3, base + 4, 15, 4);
  // the stool
  ctx.fillStyle = '#6b4a2e'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
  for (const dx of [-10, 8]) { ctx.fillRect(cx + dx, base, 2.5, 6); ctx.strokeRect(cx + dx, base, 2.5, 6); }
  ctx.fillStyle = '#8a6a46'; ctx.fillRect(cx - 14, base - 2, 28, 4); ctx.strokeRect(cx - 14, base - 2, 28, 4);
  // the dome
  const w = 13, h = 24, top = base - 2 - h;
  const dome = () => { ctx.beginPath(); ctx.moveTo(cx - w, base - 2); ctx.bezierCurveTo(cx - w - 1, top + 4, cx + w + 1, top + 4, cx + w, base - 2); ctx.closePath(); };
  dome(); ctx.fillStyle = '#d9b45a'; ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke();
  ctx.save(); dome(); ctx.clip();
  // coils, each band shaded beneath
  for (let y = base - 6, k = 0; y > top; y -= 4.2, k++) {
    ctx.fillStyle = k % 2 ? 'rgba(160,110,40,0.35)' : 'rgba(160,110,40,0.18)';
    ctx.fillRect(cx - w - 2, y, w * 2 + 4, 2);
    ctx.strokeStyle = 'rgba(43,33,24,0.55)'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(cx - w - 2, y + 2); ctx.quadraticCurveTo(cx, y + 3.4, cx + w + 2, y + 2); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(30,24,14,0.25)'; ctx.fillRect(cx + 4, top, w, h);
  ctx.fillStyle = 'rgba(255,240,200,0.3)'; ctx.beginPath(); ctx.ellipse(cx - 5, top + 9, 3, 6, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // the doorway
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.moveTo(cx - 3.5, base - 2); ctx.arc(cx, base - 4, 3.5, Math.PI, 0); ctx.lineTo(cx + 3.5, base - 2); ctx.closePath(); ctx.fill();
  if (season === 3) snowCap(ctx, cx, top + 6, 8);
}

/** A lantern hung from a crooked post. Its glass lights at dusk (see `drawLanternGlow`). */
function drawLantern(ctx: CanvasRenderingContext2D, px: number, py: number, season: number) {
  const x = px + 15, base = py + TILE - 6;
  shadow(ctx, x + 3, base, 7, 2.5);
  ctx.fillStyle = '#6b4a2e'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
  ctx.fillRect(x - 2, py + 2, 4, base - py - 2); ctx.strokeRect(x - 2, py + 2, 4, base - py - 2);
  // the arm and its brace
  ctx.fillRect(x - 2, py + 2, 16, 3); ctx.strokeRect(x - 2, py + 2, 16, 3);
  ctx.strokeStyle = '#6b4a2e'; ctx.lineWidth = 1.6; line(ctx, x + 1, py + 11, x + 8, py + 5);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8; line(ctx, x + 12, py + 5, x + 12, py + 8);
  drawLanternBox(ctx, x + 12, py + 8, false);
  if (season === 3) snowCap(ctx, x + 6, py + 2, 8);
}
/** The lantern itself, hanging from (x, y): a peaked cap, four panes, a ring underneath. */
function drawLanternBox(ctx: CanvasRenderingContext2D, x: number, y: number, lit: boolean) {
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
  ctx.fillStyle = '#3d3a38';
  ctx.beginPath(); ctx.moveTo(x - 5, y + 4); ctx.lineTo(x, y); ctx.lineTo(x + 5, y + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = lit ? '#ffd36b' : '#e6dcc0';
  ctx.fillRect(x - 4, y + 4, 8, 9); ctx.strokeRect(x - 4, y + 4, 8, 9);
  line(ctx, x, y + 4, x, y + 13);
  ctx.fillStyle = '#3d3a38'; ctx.fillRect(x - 5, y + 13, 10, 2); ctx.strokeRect(x - 5, y + 13, 10, 2);
}

/** A plank bench with a back rail, seen from the front and a little above. */
function drawBench(ctx: CanvasRenderingContext2D, px: number, py: number, season: number) {
  const L = px + 4, R = px + TILE - 4, seat = py + 24, base = py + TILE - 6;
  shadow(ctx, (L + R) / 2 + 3, base + 1, 17, 3.5);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2; ctx.fillStyle = '#5a3e28';
  // legs and back posts
  for (const x of [L + 3, R - 6]) { ctx.fillRect(x, seat, 3, base - seat); ctx.strokeRect(x, seat, 3, base - seat); }
  for (const x of [L + 3, R - 6]) { ctx.fillRect(x, py + 9, 3, seat - py - 9); ctx.strokeRect(x, py + 9, 3, seat - py - 9); }
  // back rails
  ctx.fillStyle = '#8a6a46';
  for (const y of [py + 10, py + 16]) { ctx.fillRect(L, y, R - L, 3.5); ctx.strokeRect(L, y, R - L, 3.5); }
  // the seat: two planks, the front one catching the light
  ctx.fillStyle = '#7a5634'; ctx.fillRect(L - 1, seat - 3, R - L + 2, 4); ctx.strokeRect(L - 1, seat - 3, R - L + 2, 4);
  ctx.fillStyle = '#9a7246'; ctx.fillRect(L - 2, seat + 1, R - L + 4, 4); ctx.strokeRect(L - 2, seat + 1, R - L + 4, 4);
  ctx.strokeStyle = 'rgba(30,24,14,0.4)'; ctx.lineWidth = 0.7;
  for (const x of [L + 9, R - 12]) line(ctx, x, seat + 2, x + 4, seat + 2);
  if (season === 3) { ctx.fillStyle = '#fbf6ea'; ctx.fillRect(L, seat - 4, R - L, 2); ctx.fillRect(L + 1, py + 9, R - L - 2, 1.5); }
}

// ---------------------------------------------------------------- keepsakes

/** A turned stone foot: a pedestal narrowing to its waist, on a flat slab. */
function pedestal(ctx: CanvasRenderingContext2D, cx: number, top: number, base: number) {
  ctx.fillStyle = '#b5ab98'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.ellipse(cx, base, 10, 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c9bea6';
  ctx.beginPath(); ctx.moveTo(cx - 6, base - 1);
  ctx.quadraticCurveTo(cx - 2, (top + base) / 2, cx - 5, top);
  ctx.lineTo(cx + 5, top);
  ctx.quadraticCurveTo(cx + 2, (top + base) / 2, cx + 6, base - 1);
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

/** A brass dial on a stone foot. The gnomon's shadow swings round it as the day goes by. */
function drawSundial(ctx: CanvasRenderingContext2D, px: number, py: number, scene: FixtureScene) {
  const cx = px + TILE / 2, base = py + TILE - 7, y = py + 18;
  shadow(ctx, cx + 3, base + 2, 13, 4);
  pedestal(ctx, cx, y + 2, base);
  ctx.fillStyle = '#d9c08a'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.ellipse(cx, y, 14, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 0.7;
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    line(ctx, cx + Math.cos(a) * 11, y + Math.sin(a) * 5.4, cx + Math.cos(a) * 13, y + Math.sin(a) * 6.4);
  }
  const a = Math.PI + (scene.day ?? 0.35) * Math.PI; // west at dawn, round by the north to the east
  ctx.strokeStyle = 'rgba(43,33,24,0.55)'; ctx.lineWidth = 2;
  line(ctx, cx, y, cx + Math.cos(a) * 11, y + Math.sin(a) * 5);
  ctx.fillStyle = '#a8803a'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx - 1, y + 1); ctx.lineTo(cx, y - 11); ctx.lineTo(cx + 6, y + 1); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (scene.season === 3) snowCap(ctx, cx - 6, y + 1, 5);
}

/** An oak chest with a domed lid, bound in iron, its brass lock catching the light. */
function drawChest(ctx: CanvasRenderingContext2D, px: number, py: number, season: number) {
  const cx = px + TILE / 2, base = py + TILE - 8, lid = base - 13;
  shadow(ctx, cx + 3, base + 1, 18, 4);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.3;
  ctx.fillStyle = '#7a5634';
  ctx.beginPath(); ctx.moveTo(cx - 14, lid); ctx.lineTo(cx + 14, lid); ctx.lineTo(cx + 13, base); ctx.lineTo(cx - 13, base); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#9a7246';
  ctx.beginPath(); ctx.moveTo(cx - 15, lid); ctx.bezierCurveTo(cx - 14, lid - 14, cx + 14, lid - 14, cx + 15, lid); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#3d3a38';
  for (const dx of [-10, 7]) { ctx.fillRect(cx + dx, lid - 9, 3, base - lid + 9); ctx.strokeRect(cx + dx, lid - 9, 3, base - lid + 9); }
  ctx.fillStyle = '#e0b84a';
  ctx.beginPath(); ctx.roundRect(cx - 3.5, lid - 2, 7, 7, 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = C.ink; ctx.fillRect(cx - 0.7, lid + 0.5, 1.4, 2.8);
  if (season === 3) snowCap(ctx, cx, lid - 9, 11);
}

/** A stone bowl of water on its foot, with a robin at the rim who dips now and then. */
function drawBirdbath(ctx: CanvasRenderingContext2D, px: number, py: number, scene: FixtureScene) {
  const cx = px + TILE / 2, base = py + TILE - 7, y = py + 19;
  shadow(ctx, cx + 3, base + 2, 13, 4);
  pedestal(ctx, cx, y + 4, base);
  ctx.fillStyle = '#c9bea6'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(cx - 15, y); ctx.quadraticCurveTo(cx, y + 15, cx + 15, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(cx, y, 15, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = scene.season === 3 ? '#cfdbe6' : '#7f9ac0'; // frozen in winter
  ctx.beginPath(); ctx.ellipse(cx, y, 11.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.8;
  const ring = scene.calm || scene.season === 3 ? 0.5 : (scene.t / 1400) % 1;
  ctx.beginPath(); ctx.ellipse(cx - 2, y, 2 + ring * 6, 0.7 + ring * 1.8, 0, 0, Math.PI * 2); ctx.stroke();
  // the robin
  const dip = !scene.calm && Math.sin(scene.t / 520) > 0.85 ? 2.5 : 0;
  const bx = cx + 10, by = y - 6 + dip;
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.9; ctx.fillStyle = '#6d5a44';
  ctx.beginPath(); ctx.ellipse(bx, by, 5, 3.6, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  line(ctx, bx + 4, by, bx + 8, by - 3);
  ctx.beginPath(); ctx.arc(bx - 4, by - 2.5, 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c3502c'; ctx.beginPath(); ctx.ellipse(bx - 2.5, by + 0.8, 3, 2, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.ochre; ctx.beginPath(); ctx.moveTo(bx - 6.5, by - 3); ctx.lineTo(bx - 9.5, by - 1.8 + dip * 0.4); ctx.lineTo(bx - 6, by - 1.2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(bx - 4.6, by - 3.2, 0.7, 0, Math.PI * 2); ctx.fill();
}

/** A market stall: a scalloped striped awning on two poles, and a counter heaped with produce. */
function drawStall(ctx: CanvasRenderingContext2D, px: number, py: number, season: number) {
  const base = py + TILE - 5, counter = py + 24, L = px + 4, R = px + TILE - 4;
  shadow(ctx, px + TILE / 2 + 3, base + 1, 19, 4);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.1;
  ctx.fillStyle = '#6b4a2e';
  for (const x of [L + 1, R - 4]) { ctx.fillRect(x, py + 8, 3, base - py - 8); ctx.strokeRect(x, py + 8, 3, base - py - 8); }
  // produce, heaped on the counter
  for (const [i, col] of ['#d77a2b', '#d77a2b', '#8fae6a', '#8fae6a', '#c3302c', '#c3302c', '#e8c33f'].entries()) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(L + 5 + i * 4.4, counter - 2 - (i % 2) * 2, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#9a7246'; ctx.fillRect(L - 1, counter, R - L + 2, 4); ctx.strokeRect(L - 1, counter, R - L + 2, 4);
  ctx.fillStyle = '#7a5634'; ctx.fillRect(L + 2, counter + 4, R - L - 4, base - counter - 6); ctx.strokeRect(L + 2, counter + 4, R - L - 4, base - counter - 6);
  // the awning, stripe by stripe, each ending in a scallop
  const w = (R - L + 6) / 6;
  for (let i = 0; i < 6; i++) {
    const x = L - 3 + i * w;
    ctx.fillStyle = i % 2 ? '#efe3c8' : C.madder;
    ctx.beginPath(); ctx.moveTo(x + 1.5 - i * 0.5, py + 3); ctx.lineTo(x + w + 1 - i * 0.5, py + 3); ctx.lineTo(x + w, py + 12);
    ctx.quadraticCurveTo(x + w / 2, py + 17, x, py + 12); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (season === 3) snowCap(ctx, px + TILE / 2, py + 4, 15);
}

/** A corn dolly on a short stake: a plaited loop, a skirt of straw fanned out, a red ribbon. */
function drawDolly(ctx: CanvasRenderingContext2D, px: number, py: number, scene: FixtureScene) {
  const cx = px + TILE / 2, base = py + TILE - 5;
  const sway = scene.calm ? 0 : wind(px, scene.t) * 1.6;
  shadow(ctx, cx + 3, base + 1, 11, 3);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#6b4a2e'; ctx.lineWidth = 2.5; line(ctx, cx, base, cx, py + 24);
  const x = cx + sway;
  // the straws of the skirt
  for (let k = -5; k <= 5; k++) {
    const ex = x + k * 2.6, ey = py + 31 - Math.abs(k) * 0.7;
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.6; line(ctx, x, py + 20, ex, ey);
    ctx.strokeStyle = k % 2 ? '#d9b45a' : '#ecd080'; ctx.lineWidth = 1.3; line(ctx, x, py + 20, ex, ey);
  }
  // arms, then the loop and its knot above
  for (const [w, col] of [[5, C.ink], [3, '#d9b45a']] as const) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x - 10, py + 20); ctx.quadraticCurveTo(x, py + 13, x + 10, py + 20); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, py + 9, 4.5, 6, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  ctx.fillStyle = C.madder; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.9;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(x, py + 18); ctx.lineTo(x + s * 7, py + 15); ctx.lineTo(x + s * 6, py + 21); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, py + 18); ctx.lineTo(x + s * 3 + sway, py + 26); ctx.lineTo(x + s * 0.8, py + 25); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(x, py + 18, 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

/** A tall iron weathervane: the four arms stand still while the cockerel swings with the wind. */
function drawWeathervane(ctx: CanvasRenderingContext2D, px: number, py: number, scene: FixtureScene) {
  const cx = px + TILE / 2, base = py + TILE - 5;
  shadow(ctx, cx + 4, base + 1, 9, 3);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.4; line(ctx, cx, base, cx, py + 6);
  ctx.lineWidth = 1.4;
  line(ctx, cx - 12, py + 20, cx + 12, py + 20); line(ctx, cx - 5, py + 25, cx + 5, py + 15);
  ctx.fillStyle = '#c9a24a';
  for (const [dx, dy] of [[-12, 20], [12, 20], [-5, 25], [5, 15]]) { ctx.beginPath(); ctx.arc(cx + dx, py + dy, 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  // the cockerel, turning: seen narrower as it swings toward or away from the eye
  const turn = scene.calm ? 1 : Math.cos(Math.sin(scene.t / 3100) * 1.3 + wind(px, scene.t) * 0.8);
  ctx.save(); ctx.translate(cx, py + 6); ctx.scale(Math.max(0.25, turn), 1);
  ctx.fillStyle = '#a8803a'; ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-5, 4); ctx.quadraticCurveTo(-8, -2, -5, -6); ctx.lineTo(-10, -4); ctx.lineTo(-6, -8); // head and beak
  ctx.quadraticCurveTo(-2, -9, -1, -3); ctx.quadraticCurveTo(3, -1, 5, -7); // neck and back
  ctx.quadraticCurveTo(14, -7, 10, 3); ctx.quadraticCurveTo(7, -1, 5, 2); // the sickle tail
  ctx.quadraticCurveTo(0, 7, -5, 4);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = C.madder; ctx.beginPath(); ctx.arc(-4, -9, 1.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
  if (scene.season === 3) snowCap(ctx, cx, py + 18, 6);
}

/** Bees about a skep, from Spring to Fall: a few specks looping out and back on the breeze. */
export function drawBees(ctx: CanvasRenderingContext2D, px: number, py: number, t: number, calm: boolean) {
  const cx = px + TILE / 2, cy = py + TILE / 2;
  for (let i = 0; i < 4; i++) {
    const ph = t / (700 + i * 130) + i * 1.7;
    const x = cx + Math.sin(ph) * (10 + i * 4) + (calm ? 0 : wind(px, t) * 3);
    const y = cy - 6 + Math.sin(ph * 2 + i) * (5 + i);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.ellipse(x - 0.5, y - 1.6, 1.4, 0.9, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8b830'; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.ellipse(x, y, 1.6, 1.1, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

/** Lit lanterns at dusk: the glass turns amber and a pool of light spreads around it. */
export function drawLanternGlow(ctx: CanvasRenderingContext2D, fixtures: Game['fixtures'], wx: number, wy: number, day: number, t: number, calm: boolean) {
  const dusk = lampsAt(day);
  if (dusk < 0.005) return;
  const flick = calm ? 1 : 0.92 + 0.08 * Math.sin(t / 80) * Math.sin(t / 210);
  for (const f of fixtures) {
    if (f.id !== 'lantern') continue;
    const x = (f.x - wx) * TILE + 27, y = (f.y - wy) * TILE + 8;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const grd = ctx.createRadialGradient(x, y + 8, 2, x, y + 8, 64);
    grd.addColorStop(0, `rgba(255,170,70,${0.5 * dusk * flick})`);
    grd.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = grd; ctx.fillRect(x - 64, y - 56, 128, 128);
    ctx.restore();
    ctx.save(); ctx.globalAlpha = Math.min(1, dusk * 1.5);
    drawLanternBox(ctx, x, y, true);
    ctx.restore();
  }
}
