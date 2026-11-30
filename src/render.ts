// Canvas renderer: woodcut / almanac look, everything drawn procedurally.
import { CROPS, type CropId, type Family } from './data';
import { CHIMNEY, drawAir, drawLights, drawWorld, wind, type Ambience, type Season } from './ambient';
import { FIELD, H, MAP, W, dayLength, facingTile, plotAt, type Cue, type Dir, type Game, type Growing } from './game';

export const TILE = 40;
export const CW = W * TILE;
export const CH = H * TILE;

const C = {
  parchment: '#efe3c8',
  parchDark: '#e2d2ad',
  grass: '#d9d3a4',
  grassInk: '#7d8f5a',
  path: '#eadbb6',
  fieldGround: '#d6c79c',
  soil: '#8a6a46',
  soilWet: '#5b4330',
  ink: '#2b2118',
  inkSoft: 'rgba(43,33,24,0.35)',
  ochre: '#c08a2e',
  sage: '#7d8f5a',
  madder: '#9c3b2a',
  indigo: '#34466b',
  pond: '#5d7393',
};

function hash(x: number, y: number, n = 0) {
  let h = (x * 374761393 + y * 668265263 + n * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Each season repaints the plate: grass, foliage and the wildflowers in it. */
const SEASON_PAL = [
  { grass: '#d9d3a4', ink: '#7d8f5a', leaves: ['#6f8350', '#5f7446'], flowers: ['#e9a6a0', '#fbf6ea'] },
  { grass: '#d3d394', ink: '#6c8547', leaves: ['#5d7a3e', '#4f6a36'], flowers: ['#f1c84b', '#d36b4a'] },
  { grass: '#dcc896', ink: '#9a7f4a', leaves: ['#c0702e', '#a4542a', '#b88a35'], flowers: ['#c08a2e'] },
  { grass: '#e9e5da', ink: '#a8ab9a', leaves: ['#7f8c7c', '#6d7a6c'], flowers: [] as string[] },
];

/** The background is static, so it is painted once per render scale and season and reused. */
let bg: { canvas: HTMLCanvasElement; scale: number; season: number } | null = null;

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function hatch(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, gap: number, color: string) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.strokeStyle = color; ctx.lineWidth = 1;
  for (let i = -h; i < w; i += gap) line(ctx, x + i, y + h, x + i + h, y);
  ctx.restore();
}

function buildBackground(scale: number, season: number): HTMLCanvasElement {
  const pal = SEASON_PAL[season];
  const c = document.createElement('canvas');
  c.width = CW * scale; c.height = CH * scale;
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = C.parchment; ctx.fillRect(0, 0, CW, CH);

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = MAP[y * W + x];
    const px = x * TILE, py = y * TILE;
    if (t === 'grass' || t === 'tree' || t === 'house' || t === 'door') {
      ctx.fillStyle = pal.grass; ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = pal.ink; ctx.lineWidth = 1;
      for (let k = 0; k < 4; k++) {
        const gx = px + 4 + hash(x, y, k) * 30, gy = py + 8 + hash(x, y, k + 9) * 28;
        line(ctx, gx, gy, gx - 2, gy - 5); line(ctx, gx, gy, gx + 2, gy - 6);
      }
      // a few wildflowers, never on the tiles the trees stand on
      if (t === 'grass' && pal.flowers.length && hash(x, y, 40) < 0.22) {
        const fx = px + 8 + hash(x, y, 41) * 24, fy = py + 8 + hash(x, y, 42) * 24;
        ctx.fillStyle = pal.flowers[Math.floor(hash(x, y, 43) * pal.flowers.length)];
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(fx + Math.cos(a) * 2, fy + Math.sin(a) * 2, 1.6, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = C.ochre; ctx.beginPath(); ctx.arc(fx, fy, 1.1, 0, Math.PI * 2); ctx.fill();
      }
    } else if (t === 'path' || t === 'bin' || t === 'compost' || t === 'well') {
      ctx.fillStyle = C.path; ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = C.inkSoft;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.ellipse(px + 6 + hash(x, y, k) * 28, py + 6 + hash(x, y, k + 4) * 28, 2.5, 1.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (t === 'field') {
      ctx.fillStyle = C.fieldGround; ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = C.inkSoft;
      for (let k = 0; k < 5; k++) ctx.fillRect(px + hash(x, y, k) * 38, py + hash(x, y, k + 7) * 38, 1.5, 1.5);
      // faint old furrows and the odd pebble
      ctx.strokeStyle = 'rgba(110,84,52,0.18)'; ctx.lineWidth = 1;
      for (let k = 0; k < 3; k++) line(ctx, px + 2, py + 8 + k * 13 + hash(x, y, k + 20) * 3, px + TILE - 2, py + 8 + k * 13 + hash(x, y, k + 21) * 3);
      if (hash(x, y, 30) < 0.3) {
        ctx.fillStyle = '#b9a67c'; ctx.strokeStyle = 'rgba(43,33,24,0.5)';
        ctx.beginPath(); ctx.ellipse(px + 6 + hash(x, y, 31) * 28, py + 6 + hash(x, y, 32) * 28, 2.6, 1.8, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
    } else if (t === 'pond') {
      ctx.fillStyle = C.pond; ctx.fillRect(px, py, TILE, TILE);
    }
  }

  // field border: double ink rule like an almanac plate
  const fx = FIELD.x0 * TILE, fy = FIELD.y0 * TILE;
  const fw = (FIELD.x1 - FIELD.x0 + 1) * TILE, fh = (FIELD.y1 - FIELD.y0 + 1) * TILE;
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.strokeRect(fx - 3, fy - 3, fw + 6, fh + 6);
  ctx.lineWidth = 1; ctx.strokeRect(fx - 7, fy - 7, fw + 14, fh + 14);

  // lily pads; the moving water is drawn each frame by the ambient layer
  for (const [lx, ly, r] of [[14 * TILE + 26, TILE + 58, 7], [14 * TILE + 38, TILE + 66, 5], [17 * TILE + 14, TILE + 20, 6]]) {
    ctx.fillStyle = '#6f8350'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.arc(lx, ly, r, 0.5, Math.PI * 2 - 0.1); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.strokeRect(14 * TILE, TILE, 4 * TILE, 2 * TILE);

  drawHouse(ctx);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = MAP[y * W + x];
    if (t === 'tree') drawTree(ctx, x * TILE, y * TILE, hash(x, y, 3), pal.leaves, season === 3);
    if (t === 'bin') drawBin(ctx, x * TILE, y * TILE);
    if (t === 'compost') drawCompost(ctx, x * TILE, y * TILE);
    if (t === 'well') drawWell(ctx, x * TILE, y * TILE);
  }
  return c;
}

function drawTree(ctx: CanvasRenderingContext2D, px: number, py: number, r: number, leaves: string[], snow: boolean) {
  const cx = px + TILE / 2, cy = py + TILE / 2 - 2;
  ctx.fillStyle = 'rgba(52,40,28,0.18)';
  ctx.beginPath(); ctx.ellipse(cx + 3, cy + 17, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.ink; ctx.fillRect(cx - 2, cy + 6, 4, 12);
  ctx.fillStyle = leaves[Math.floor(r * leaves.length)];
  ctx.beginPath();
  ctx.arc(cx - 6, cy + 2, 10, 0, Math.PI * 2);
  ctx.arc(cx + 6, cy + 1, 11, 0, Math.PI * 2);
  ctx.arc(cx, cy - 7, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.stroke();
  hatch(ctx, cx - 4, cy - 2, 18, 14, 4, 'rgba(43,33,24,0.45)');
  if (snow) {
    ctx.fillStyle = '#fbf6ea'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(cx, cy - 14, 8, 3.5, 0, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx + 8, cy - 7, 5, 2.5, 0, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

function drawHouse(ctx: CanvasRenderingContext2D) {
  const x = 1 * TILE, y = 1 * TILE, w = 4 * TILE, h = 3 * TILE;
  ctx.fillStyle = '#d8c39a'; ctx.fillRect(x + 6, y + 40, w - 12, h - 40);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.strokeRect(x + 6, y + 40, w - 12, h - 40);
  // timber frame
  ctx.lineWidth = 1.5;
  line(ctx, x + 6, y + 70, x + w - 6, y + 70);
  for (const dx of [40, 120]) line(ctx, x + dx, y + 40, x + dx, y + h);
  // chimney, its foot hidden by the roof
  ctx.fillStyle = '#8a5a3c'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
  ctx.fillRect(CHIMNEY.x, CHIMNEY.y, CHIMNEY.w, 30); ctx.strokeRect(CHIMNEY.x, CHIMNEY.y, CHIMNEY.w, 30);
  ctx.fillStyle = C.ink; ctx.fillRect(CHIMNEY.x - 2, CHIMNEY.y - 3, CHIMNEY.w + 4, 4);
  // roof
  ctx.fillStyle = C.madder;
  ctx.beginPath(); ctx.moveTo(x - 2, y + 44); ctx.lineTo(x + w / 2, y + 2); ctx.lineTo(x + w + 2, y + 44); ctx.closePath();
  ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(43,33,24,0.5)'; ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) line(ctx, x, y + 10 + i * 5, x + w, y + 10 + i * 5);
  ctx.restore();
  // window
  ctx.fillStyle = C.ochre; ctx.fillRect(x + 20, y + 80, 18, 16);
  ctx.strokeStyle = C.ink; ctx.strokeRect(x + 20, y + 80, 18, 16);
  line(ctx, x + 29, y + 80, x + 29, y + 96);
  // door at tile (3,3)
  const dx = 3 * TILE + 8, dy = 3 * TILE + 2;
  ctx.fillStyle = '#6b4a2e'; ctx.fillRect(dx, dy, 24, 36);
  ctx.strokeRect(dx, dy, 24, 36);
  ctx.fillStyle = C.ochre; ctx.beginPath(); ctx.arc(dx + 19, dy + 20, 2, 0, Math.PI * 2); ctx.fill();
}

function drawBin(ctx: CanvasRenderingContext2D, px: number, py: number) {
  ctx.fillStyle = '#9a7246'; ctx.fillRect(px + 4, py + 12, 32, 24);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.strokeRect(px + 4, py + 12, 32, 24);
  ctx.lineWidth = 1; line(ctx, px + 4, py + 24, px + 36, py + 24);
  ctx.fillStyle = '#7a5634'; ctx.fillRect(px + 2, py + 6, 36, 7); ctx.strokeRect(px + 2, py + 6, 36, 7);
  ctx.fillStyle = C.ink; ctx.font = 'bold 10px "IM Fell English SC", serif'; ctx.textAlign = 'center';
  ctx.fillText('SHIP', px + 20, py + 34);
}

function drawCompost(ctx: CanvasRenderingContext2D, px: number, py: number) {
  ctx.fillStyle = '#6f5a3a'; ctx.fillRect(px + 5, py + 14, 30, 22);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.strokeRect(px + 5, py + 14, 30, 22);
  ctx.lineWidth = 1; for (const dx of [12, 20, 28]) line(ctx, px + dx, py + 14, px + dx, py + 36);
  ctx.strokeStyle = C.inkSoft;
  for (const dx of [12, 22]) {
    ctx.beginPath(); ctx.moveTo(px + dx, py + 12);
    ctx.quadraticCurveTo(px + dx - 4, py + 7, px + dx, py + 3); ctx.stroke();
  }
}

function drawWell(ctx: CanvasRenderingContext2D, px: number, py: number) {
  ctx.fillStyle = '#b5a887'; ctx.beginPath(); ctx.ellipse(px + 20, py + 28, 15, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = C.pond; ctx.beginPath(); ctx.ellipse(px + 20, py + 27, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2; line(ctx, px + 7, py + 26, px + 7, py + 6); line(ctx, px + 33, py + 26, px + 33, py + 6);
  ctx.fillStyle = C.madder;
  ctx.beginPath(); ctx.moveTo(px + 2, py + 9); ctx.lineTo(px + 20, py); ctx.lineTo(px + 38, py + 9); ctx.closePath();
  ctx.fill(); ctx.stroke();
}

// ---------------------------------------------------------------- dynamic layer

function drawCrop(ctx: CanvasRenderingContext2D, px: number, py: number, g: Growing, t: number) {
  const def = CROPS[g.seed.crop];
  const prog = g.ripe ? 1 : g.age / g.target;
  const cx = px + TILE / 2, base = py + TILE - 8;
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
  if (prog === 0) {
    ctx.fillStyle = '#4a3624';
    ctx.beginPath(); ctx.ellipse(cx, base - 2, 5, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    return;
  }
  const s = 0.45 + 0.55 * prog;
  const sway = wind(px, t) * (g.ripe ? 0.09 : 0.06) + (g.ripe ? Math.sin(t / 500 + px) * 0.02 : 0);
  ctx.save();
  ctx.translate(cx, base);
  ctx.rotate(sway);
  ctx.scale(s, s);
  drawPlant(ctx, def.family, def.id, def.color, g.ripe);
  ctx.restore();
  if (g.seed.edition !== 'none') {
    const col = { gold: C.ochre, twin: C.indigo, iridium: '#7b4f8f', perennial: C.sage }[g.seed.edition];
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(px + TILE - 7, py + 7, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.stroke();
  }
  if (g.ripe) {
    const a = 0.5 + 0.5 * Math.sin(t / 250 + py);
    ctx.save();
    ctx.globalAlpha = 0.7 + a * 0.3;
    inkedGlyph(ctx, '✦', px + 8, py + 13, 13, '#ffd36b', 'center');
    ctx.restore();
  }
}

/** A small glyph with an ink outline, legible over any soil, grass or crop. */
function inkedGlyph(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, fill: string, align: CanvasTextAlign) {
  ctx.font = `${size}px serif`; ctx.textAlign = align;
  ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = C.ink;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, ang: number, fill: string) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.4, -len * 0.35, len, 0);
  ctx.quadraticCurveTo(len * 0.4, len * 0.35, 0, 0);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawPlant(ctx: CanvasRenderingContext2D, fam: Family, id: string, color: string, ripe: boolean) {
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
  const green = '#6f8a4a';
  switch (fam) {
    case 'Root': {
      leaf(ctx, 0, -6, 16, -Math.PI / 2 - 0.5, green);
      leaf(ctx, 0, -6, 18, -Math.PI / 2, green);
      leaf(ctx, 0, -6, 16, -Math.PI / 2 + 0.5, green);
      if (ripe) {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.ellipse(0, -2, id === 'potato' ? 9 : 7, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        hatch(ctx, -2, -6, 8, 8, 3, 'rgba(43,33,24,0.35)');
      }
      break;
    }
    case 'Greens': {
      const fill = ripe ? color : green;
      for (let i = 0; i < 5; i++) leaf(ctx, 0, -4, 15, -Math.PI + (i * Math.PI) / 4, fill);
      if (ripe) {
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, -8, id === 'cabbage' ? 10 : 7, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -8, 4, Math.PI, Math.PI * 2); ctx.stroke();
      }
      break;
    }
    case 'Fruit': {
      line(ctx, 0, 0, 0, -18);
      leaf(ctx, 0, -10, 14, -Math.PI + 0.3, green);
      leaf(ctx, 0, -14, 14, -0.3, green);
      if (ripe) {
        ctx.fillStyle = color;
        const pts = id === 'squash' ? [[0, -4, 9]] : [[-7, -6, 5], [6, -9, 5], [-1, -18, 4.5]];
        for (const [x, y, r] of pts) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      }
      break;
    }
    case 'Field': {
      ctx.lineWidth = 2; line(ctx, 0, 0, 0, -28); ctx.lineWidth = 1.5;
      leaf(ctx, 0, -8, 14, -Math.PI + 0.6, green);
      leaf(ctx, 0, -14, 14, -0.6, green);
      leaf(ctx, 0, -20, 12, -Math.PI + 0.7, green);
      if (ripe) {
        ctx.fillStyle = color;
        if (id === 'corn') { ctx.beginPath(); ctx.ellipse(5, -20, 4, 9, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        else for (const [x, y] of [[-6, -12], [6, -18], [-5, -24]]) {
          ctx.beginPath(); ctx.ellipse(x, y, 2.5, 6, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }
      break;
    }
  }
}

function drawFixture(ctx: CanvasRenderingContext2D, id: string, px: number, py: number) {
  const cx = px + TILE / 2, cy = py + TILE / 2;
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
  if (id === 'sprinkler') {
    ctx.fillStyle = '#8b8f94';
    ctx.beginPath(); ctx.arc(cx, cy + 4, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      line(ctx, cx + Math.cos(a) * 9, cy + 4 + Math.sin(a) * 9, cx + Math.cos(a) * 15, cy + 4 + Math.sin(a) * 15);
    }
    ctx.fillStyle = C.indigo; ctx.beginPath(); ctx.arc(cx, cy + 4, 2.5, 0, Math.PI * 2); ctx.fill();
  } else {
    line(ctx, cx, cy - 12, cx, cy + 16);
    line(ctx, cx - 13, cy - 2, cx + 13, cy - 2);
    ctx.fillStyle = '#d9c08a'; ctx.beginPath(); ctx.arc(cx, cy - 13, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.ochre;
    ctx.beginPath(); ctx.moveTo(cx - 10, cy - 16); ctx.lineTo(cx + 10, cy - 16); ctx.lineTo(cx, cy - 26); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.madder; ctx.fillRect(cx - 6, cy - 2, 12, 12); ctx.strokeRect(cx - 6, cy - 2, 12, 12);
  }
}

// ---------------------------------------------------------------- motion

/** The farming actions that play a pose, keyed to the sound cue each one already sends. */
export type ActKind = 'till' | 'untill' | 'water' | 'plant' | 'harvest' | 'fertilise' | 'refill' | 'place';

/** How long each pose plays, in ms. Input never waits for one: a step ends it at once. */
export const ACT_MS: Record<ActKind, number> = {
  till: 340, untill: 340, water: 480, plant: 340, harvest: 460, fertilise: 400, refill: 440, place: 280,
};

/** An action pose: what was done, when, and to which tile. Harvest keeps the crop it lifted. */
export interface Act { kind: ActKind; at: number; x: number; y: number; crop?: CropId }

/** The pose a sound cue starts, if it starts one. */
export function actFor(c: Cue): ActKind | null {
  return c in ACT_MS ? (c as ActKind) : null;
}

const DUST_MS = 280;
const CROUCH: ReadonlySet<ActKind> = new Set(['plant', 'harvest', 'fertilise', 'refill', 'place']);

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);

/** How far through its pose the current action is, 0 to 1, or null when none is playing. */
function actProgress(view: View, t: number): number | null {
  const act = view.act;
  if (!act) return null;
  const p = (t - act.at) / ACT_MS[act.kind];
  return p >= 0 && p < 1 ? p : null;
}

/** The hoe's angle from the hand: 0 points forward, positive points down. Lift, strike, settle. */
function hoeAngle(p: number) {
  if (p < 0.45) return lerp(0.4, -1.5, ease(p / 0.45));
  if (p < 0.6) return lerp(-1.5, 0.9, (p - 0.45) / 0.15);
  return lerp(0.9, 0.4, ease((p - 0.6) / 0.4));
}

/** The watering can's tilt: tip it, pour, set it level. Refilling dips it instead. */
function canTilt(kind: ActKind, p: number) {
  if (kind === 'refill') return -0.25 * Math.sin(p * Math.PI);
  if (p < 0.2) return lerp(0, 0.75, ease(p / 0.2));
  if (p < 0.8) return 0.75;
  return lerp(0.75, 0, ease((p - 0.8) / 0.2));
}

interface Pose { kind: ActKind; p: number }
/** Where the farmer's working hand, and the can's spout, ended up this frame. */
interface Reach { hx: number; hy: number; tipX: number; tipY: number; headX: number; headY: number }

function arm(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.ink; ctx.lineWidth = 4.5; line(ctx, x1, y1, x2, y2);
  ctx.strokeStyle = C.madder; ctx.lineWidth = 2.5; line(ctx, x1, y1, x2, y2);
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#e8c9a0'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(x2, y2, 2.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

/** The hoe or watering can in the working hand, mirrored to the side the farmer faces. */
function drawTool(ctx: CanvasRenderingContext2D, pose: Pose, hx: number, hy: number, side: number) {
  ctx.save();
  ctx.translate(hx, hy); ctx.scale(side, 1);
  ctx.strokeStyle = C.ink;
  if (pose.kind === 'till' || pose.kind === 'untill') {
    ctx.rotate(hoeAngle(pose.p));
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#6b4a2a'; line(ctx, -4, 0, 20, 0);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
    ctx.fillStyle = '#8b8f94';
    ctx.beginPath(); ctx.moveTo(18, -1); ctx.lineTo(23, -1); ctx.lineTo(24, 7); ctx.lineTo(19, 6); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else {
    ctx.rotate(canTilt(pose.kind, pose.p));
    ctx.lineWidth = 1.4; ctx.fillStyle = '#8b8f94';
    ctx.fillRect(0, -3, 10, 8); ctx.strokeRect(0, -3, 10, 8);
    ctx.lineWidth = 2; line(ctx, 10, 2, 16, -3);
    ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(5, -3, 4, Math.PI, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/**
 * The farmer. `walk` is 0 at rest or the step's progress (0–1); `lead` alternates the leg that
 * swings forward each step. `pose` is the action being played, if any.
 */
function drawPlayer(
  ctx: CanvasRenderingContext2D, px: number, py: number, facing: Dir, walk: number, lead: number,
  pose: Pose | null, t: number, calm: boolean,
): Reach {
  const cx = px + TILE / 2, by = py + TILE - 4;
  const swing = walk ? Math.sin(walk * Math.PI) * lead : 0;
  const bob = Math.abs(swing) * 2;
  const p = pose?.p ?? 0;
  const arc = Math.sin(p * Math.PI);
  const crouch = pose && CROUCH.has(pose.kind) ? arc * 0.14 : 0;
  const breathe = !walk && !pose && !calm ? Math.sin(t / 700) * 0.015 : 0;
  const sideways = facing === 'left' || facing === 'right';
  const side = facing === 'left' ? -1 : 1;

  ctx.fillStyle = 'rgba(43,33,24,0.25)';
  ctx.beginPath(); ctx.ellipse(cx, by, 10, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(cx, by - bob); ctx.scale(1 + crouch * 0.4, 1 - crouch + breathe); ctx.translate(-cx, -by);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;

  // Legs scissor when seen from the side, and lift in turn when seen from the front or back.
  ctx.fillStyle = C.indigo;
  for (const [i, x0] of [[-1, cx - 6], [1, cx + 1]]) {
    const dx = sideways ? swing * 3 * i : 0;
    const lift = sideways ? 0 : Math.max(0, swing * i) * 2.5;
    ctx.fillRect(x0 + dx, by - 10, 5, 9 - lift); ctx.strokeRect(x0 + dx, by - 10, 5, 9 - lift);
  }

  // The working hand: on the facing side, swinging opposite to the legs, or reaching for the job.
  const sx = cx + side * 7, sy = by - 21;
  let hx = cx + side * 9 - (sideways ? swing * 3 : 0), hy = by - 13 + (sideways ? 0 : swing * 2);
  if (pose) {
    if (pose.kind === 'till' || pose.kind === 'untill') { hx = cx + side * 9; hy = by - 16; }
    else if (pose.kind === 'water' || pose.kind === 'refill') { hx = cx + side * 10; hy = by - 15 + (pose.kind === 'refill' ? arc * 4 : 0); }
    else {
      hx = cx + side * (9 + 5 * arc); hy = by - 13 + 5 * arc;
      if (pose.kind === 'fertilise') hx += Math.sin(t / 30) * 1.5;
    }
  }
  const tooled = pose && (pose.kind === 'till' || pose.kind === 'untill' || pose.kind === 'water' || pose.kind === 'refill');
  const tool = () => { if (tooled) drawTool(ctx, pose, hx, hy, side); arm(ctx, sx, sy, hx, hy); };

  if (facing === 'up') tool(); // seen from behind, the body hides the tool
  // smock
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
  ctx.fillStyle = C.madder;
  ctx.beginPath(); ctx.moveTo(cx - 9, by - 9); ctx.lineTo(cx - 7, by - 24); ctx.lineTo(cx + 7, by - 24); ctx.lineTo(cx + 9, by - 9); ctx.closePath();
  ctx.fill(); ctx.stroke();
  hatch(ctx, cx - 8, by - 22, 16, 12, 4, 'rgba(43,33,24,0.3)');
  // the other arm, only visible from the front or back
  if (!sideways) {
    const ox = cx - side * 9, oy = by - 13 - swing * 2;
    arm(ctx, cx - side * 7, sy, ox, oy);
  }
  // head
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
  ctx.fillStyle = '#e8c9a0';
  ctx.beginPath(); ctx.arc(cx, by - 29, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // eyes by facing
  ctx.fillStyle = C.ink;
  if (facing === 'down') { ctx.fillRect(cx - 3, by - 29, 1.6, 1.6); ctx.fillRect(cx + 1.5, by - 29, 1.6, 1.6); }
  if (facing === 'left') ctx.fillRect(cx - 4, by - 29, 1.6, 1.6);
  if (facing === 'right') ctx.fillRect(cx + 2.5, by - 29, 1.6, 1.6);
  // straw hat
  ctx.fillStyle = C.ochre;
  ctx.beginPath(); ctx.ellipse(cx, by - 33, 11, 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(cx, by - 36, 5.5, 4, 0, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (facing !== 'up') tool();
  ctx.restore();

  // The spout tip in map coordinates, for the water to pour from. The body's squash is small
  // enough to leave out.
  const tilt = pose ? canTilt(pose.kind, p) : 0;
  const tipX = hx + side * (16 * Math.cos(tilt) + 3 * Math.sin(tilt));
  const tipY = hy - bob + 16 * Math.sin(tilt) - 3 * Math.cos(tilt);
  return { hx, hy: hy - bob, tipX, tipY, headX: cx, headY: by - 40 };
}

/** A small puff of dust, `q` from 0 (just raised) to 1 (gone). */
function dust(ctx: CanvasRenderingContext2D, x: number, y: number, q: number, color = C.parchDark) {
  ctx.save();
  ctx.globalAlpha = 0.8 * (1 - q);
  ctx.fillStyle = color; ctx.strokeStyle = C.inkSoft; ctx.lineWidth = 1;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath(); ctx.arc(x + i * (4 + 6 * q), y - 2 * q - (i === 0 ? 2 : 0), 1.5 + 3 * q, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

/** A round speck: a clod, a droplet, a seed, a pinch of fertiliser. */
function speck(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

/** What flies off the tile being worked: clods, water, seed, a lifted crop, ripples. */
function drawEffects(ctx: CanvasRenderingContext2D, act: Act, p: number, reach: Reach) {
  const tx = act.x * TILE + TILE / 2, ty = act.y * TILE + TILE / 2;
  const seed = act.at;
  switch (act.kind) {
    case 'till': case 'untill': {
      if (p < 0.58) break;
      const q = (p - 0.58) / 0.42;
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (hash(i, seed) - 0.5) * 2.4;
        const v = 12 + hash(i, seed, 1) * 10;
        speck(ctx, tx + Math.cos(a) * v * q, ty + 6 + Math.sin(a) * v * q + 26 * q * q, 2.6 - q,
          act.kind === 'till' ? C.soil : C.grassInk, 1 - q);
      }
      break;
    }
    case 'water': {
      for (let i = 0; i < 10; i++) {
        const q = (p - 0.15 - i * 0.055) / 0.22;
        if (q < 0 || q >= 1) continue;
        const ex = tx + (hash(i, seed) - 0.5) * 16, ey = ty + (hash(i, seed, 1) - 0.5) * 12;
        speck(ctx, lerp(reach.tipX, ex, q), lerp(reach.tipY, ey, q * q), 1.6, C.pond);
      }
      if (p > 0.35) {
        const q = (p - 0.35) / 0.65;
        ctx.save();
        ctx.globalAlpha = 0.6 * (1 - q); ctx.strokeStyle = C.pond; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(tx, ty + 2, 4 + 12 * q, 2 + 5 * q, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'plant': {
      const q = clamp01((p - 0.2) / 0.35);
      if (q < 1) speck(ctx, lerp(reach.hx, tx, q), lerp(reach.hy, ty + 10, q * q), 2.4, '#4a3624');
      else dust(ctx, tx, ty + 12, (p - 0.55) / 0.45, C.soil);
      break;
    }
    case 'harvest': {
      if (!act.crop) break;
      const def = CROPS[act.crop];
      const q = ease(p);
      ctx.save();
      ctx.globalAlpha = p < 0.8 ? 1 : (1 - p) / 0.2;
      ctx.translate(lerp(tx, reach.headX, q), lerp(ty + 12, reach.headY, q) - 22 * Math.sin(q * Math.PI));
      ctx.scale(1 - 0.45 * q, 1 - 0.45 * q);
      drawPlant(ctx, def.family, def.id, def.color, true);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = 1 - p;
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i - 1) * 0.9;
        inkedGlyph(ctx, '✦', tx + Math.cos(a) * (6 + 16 * p), ty + Math.sin(a) * (6 + 16 * p), 10, '#ffd36b', 'center');
      }
      ctx.restore();
      break;
    }
    case 'fertilise': {
      for (let i = 0; i < 10; i++) {
        const q = (p - i * 0.05) / 0.45;
        if (q < 0 || q >= 1) continue;
        const ex = tx + (hash(i, seed) - 0.5) * 22, ey = ty + (hash(i, seed, 1) - 0.5) * 16;
        speck(ctx, lerp(reach.hx, ex, q), lerp(reach.hy, ey, q * q), 1.4, i % 2 ? C.ochre : C.sage, 1 - q * 0.5);
      }
      break;
    }
    case 'refill': {
      ctx.save();
      ctx.strokeStyle = C.pond; ctx.lineWidth = 1.5;
      for (const off of [0, 0.3]) {
        const q = clamp01((p - off) / 0.7);
        if (q <= 0 || q >= 1) continue;
        ctx.globalAlpha = 0.7 * (1 - q);
        ctx.beginPath(); ctx.ellipse(tx, ty, 4 + 14 * q, 2 + 6 * q, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI / 2 + (i - 1.5) * 0.5;
        speck(ctx, tx + Math.cos(a) * 14 * p, ty + Math.sin(a) * 20 * Math.sin(p * Math.PI), 1.5, C.pond, 1 - p);
      }
      break;
    }
    case 'place':
      dust(ctx, tx, ty + 12, p);
      break;
  }
}

// ---------------------------------------------------------------- frame

export interface View {
  px: number; py: number; fromX: number; fromY: number; movedAt: number;
  /** Steps taken, so alternate steps lead with alternate legs. */
  strides?: number;
  /** The action pose playing now, if any. */
  act?: Act | null;
  /** Reduced motion: poses still play, but no particles, dust or idle breathing. */
  calm?: boolean;
  /** When the last rain forecast fell, and when the current day dawned, for their transitions. */
  rainAt?: number;
  dawnAt?: number;
  crowsAt?: number;
}

/**
 * Paint one frame in map coordinates (CW × CH). `scale` is the backing-store multiple of the
 * canvas: 2 keeps the woodcut lines sharp when the canvas is shown larger than 800 × 520 or on a
 * high-density screen.
 */
export function draw(ctx: CanvasRenderingContext2D, g: Game, view: View, t: number, scale = 1) {
  const season = (g.season - 1) % 4;
  if (!bg || bg.scale !== scale || bg.season !== season) bg = { canvas: buildBackground(scale, season), scale, season };
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.drawImage(bg.canvas, 0, 0, CW, CH);
  const amb: Ambience = {
    t, season: season as Season, day: g.minutes / dayLength(g), calm: !!view.calm,
    w: CW, h: CH, rainAt: view.rainAt, dawnAt: view.dawnAt, crowsAt: view.crowsAt,
  };
  drawWorld(ctx, amb);

  const ap = actProgress(view, t);
  const act = ap === null ? null : view.act!;
  const acting = (kind: ActKind, x: number, y: number) => !!act && act.kind === kind && act.x === x && act.y === y;

  // field plots
  for (let y = FIELD.y0; y <= FIELD.y1; y++) for (let x = FIELD.x0; x <= FIELD.x1; x++) {
    const p = plotAt(g, x, y)!;
    const px = x * TILE, py = y * TILE;
    if (p.tilled) {
      ctx.save();
      // Fresh soil turns over when the hoe lands; watered soil darkens as the water soaks in.
      if (acting('till', x, y)) ctx.globalAlpha = clamp01((ap! - 0.55) / 0.15);
      const wet = !p.watered ? 0 : acting('water', x, y) ? clamp01((ap! - 0.3) / 0.5) : 1;
      ctx.fillStyle = C.soil;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      if (wet > 0) {
        ctx.save(); ctx.globalAlpha *= wet;
        ctx.fillStyle = C.soilWet; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        ctx.restore();
      }
      ctx.strokeStyle = wet > 0.5 ? 'rgba(20,14,8,0.6)' : 'rgba(43,33,24,0.55)'; ctx.lineWidth = 1;
      for (let k = 0; k < 4; k++) line(ctx, px + 5, py + 9 + k * 8, px + TILE - 5, py + 9 + k * 8);
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2; ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
      // Soil richness lasts the whole run, so its mark must read on dry and wet soil alike.
      if (p.richness > 0) inkedGlyph(ctx, p.richness === 2 ? '★★' : '★', px + 4, py + TILE - 4, 11, p.richness === 2 ? '#ffd36b' : '#f2f2f2', 'left');
      ctx.restore();
    }
    // A new seed shows once it has dropped from the hand.
    if (p.crop && !(acting('plant', x, y) && ap! < 0.55)) drawCrop(ctx, px, py, p.crop, t);
  }
  for (const f of g.fixtures) drawFixture(ctx, f.id, f.x * TILE, f.y * TILE);

  // facing marker
  if (g.phase === 'farm' && !g.modal) {
    const ft = facingTile(g);
    ctx.save();
    ctx.strokeStyle = C.madder; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.lineDashOffset = -t / 60;
    ctx.strokeRect(ft.x * TILE + 1, ft.y * TILE + 1, TILE - 2, TILE - 2);
    ctx.restore();
  }

  // player: an eased slide between tiles, a puff of dust left behind, then any action pose
  const k = Math.min(1, (t - view.movedAt) / 110);
  const px = (view.fromX + (g.player.x - view.fromX) * ease(k)) * TILE;
  const py = (view.fromY + (g.player.y - view.fromY) * ease(k)) * TILE;
  const since = t - view.movedAt;
  if (!view.calm && since >= 0 && since < DUST_MS) {
    dust(ctx, view.fromX * TILE + TILE / 2, view.fromY * TILE + TILE - 4, since / DUST_MS);
  }
  const lead = (view.strides ?? 0) % 2 ? -1 : 1;
  const pose = act ? { kind: act.kind, p: ap! } : null;
  const reach = drawPlayer(ctx, px, py, g.player.facing, k < 1 ? k : 0, lead, pose, t, !!view.calm);
  if (act && !view.calm) drawEffects(ctx, act, ap!, reach);
  drawAir(ctx, amb);

  // daylight tint: warm late afternoon, indigo dusk
  const f = g.minutes / dayLength(g);
  if (f > 0.6) {
    const a = (f - 0.6) / 0.4;
    ctx.fillStyle = `rgba(192,110,46,${0.12 * Math.min(1, a * 1.5)})`;
    ctx.fillRect(0, 0, CW, CH);
    if (a > 0.5) { ctx.fillStyle = `rgba(52,70,107,${0.35 * (a - 0.5) * 2})`; ctx.fillRect(0, 0, CW, CH); }
  }

  drawLights(ctx, amb);

  // vignette
  const grd = ctx.createRadialGradient(CW / 2, CH / 2, CH * 0.45, CW / 2, CH / 2, CW * 0.65);
  grd.addColorStop(0, 'rgba(90,60,30,0)');
  grd.addColorStop(1, 'rgba(90,60,30,0.28)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, CW, CH);
}
