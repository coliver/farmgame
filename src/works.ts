// The works bought at the Cart, drawn in map coordinates over the static plate. Everything is a
// pure function of time. Seasons: 0 Spring, 1 Summer, 2 Fall, 3 Winter.
import { wind } from './ambient';
import type { WorkId } from './data';

const INK = '#2b2118';
const SNOW = '#fbf6ea';
type Ctx = CanvasRenderingContext2D;

export interface WorkScene { season: number; t: number; calm: boolean }

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, tilt = 0, edge = true) {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2); ctx.fill();
  if (edge) ctx.stroke();
}
function shape(ctx: Ctx, fill: string, pts: number[][]) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); ctx.fill(); ctx.stroke();
}
function stroke(ctx: Ctx, color: string, width: number, x1: number, y1: number, x2: number, y2: number) {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

// ---------------------------------------------------------------- the pond

type Duck = 'drake' | 'hen' | 'duckling';

/** A duck seen from the side, facing `side` (1 right, -1 left), sitting on the water at (x, y). */
function drawDuck(ctx: Ctx, x: number, y: number, kind: Duck, side: number) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(side * (kind === 'duckling' ? 0.55 : 1), kind === 'duckling' ? 0.55 : 1);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.1;
  const body = { drake: '#c9bea6', hen: '#9a7246', duckling: '#e8c33f' }[kind];
  const head = { drake: '#3f6b46', hen: '#8a6a46', duckling: '#f1d35a' }[kind];
  shape(ctx, body, [[-10, -5], [-6, -1], [-2, 1], [5, 0], [8, -4], [3, -7], [-5, -6]]);
  oval(ctx, -1, -4, 5, 2.4, kind === 'drake' ? '#8a8478' : '#7a5634', -0.15, false);
  oval(ctx, 7, -9, 3.6, 3.4, head);
  shape(ctx, '#d9772a', [[10, -10], [14.5, -8.5], [10, -7.5]]);
  oval(ctx, 8, -10, 0.8, 0.8, INK, 0, false);
  ctx.restore();
}

/** The pair, and their brood in Spring and Summer, circling the open water. On ice they sit still. */
function drawDucks(ctx: Ctx, s: WorkScene) {
  if (s.season === 3) {
    drawDuck(ctx, 652, 84, 'hen', 1); drawDuck(ctx, 678, 86, 'drake', -1);
    return;
  }
  const flock: Duck[] = s.season < 2 ? ['hen', 'duckling', 'duckling', 'duckling', 'drake'] : ['hen', 'drake'];
  const turn = s.calm ? 0.6 : s.t / 5200;
  // drawn from the far side of the loop to the near, so nearer birds overlap
  flock.map((kind, i) => {
    const a = turn - i * (s.season < 2 ? 0.42 : 0.8) - (i === 4 ? 0.5 : 0);
    return { kind, x: 664 + Math.cos(a) * 30, y: 79 + Math.sin(a) * 15, side: -Math.sin(a) < 0 ? -1 : 1 };
  }).sort((p, q) => p.y - q.y).forEach(d => {
    ctx.strokeStyle = 'rgba(239,227,200,0.8)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(d.x - d.side * 3, d.y, d.kind === 'duckling' ? 7 : 12, 2.5, 0, 0, Math.PI * 2); ctx.stroke();
    drawDuck(ctx, d.x, d.y, d.kind, d.side);
  });
}

/** A weathered plank jetty out from the west bank, and a clinker rowing boat tied to its end. */
function drawJetty(ctx: Ctx, s: WorkScene) {
  const bob = s.calm || s.season === 3 ? 0 : Math.sin(s.t / 700) * 1.2;
  ctx.lineCap = 'round';
  for (const x of [572, 590, 603]) stroke(ctx, '#4a3624', 3, x, 82, x, 90);
  ctx.lineCap = 'butt';
  // the deck, seen a little from above, with the beam along its near side
  ctx.strokeStyle = INK; ctx.lineWidth = 1.1;
  shape(ctx, '#b08a58', [[550, 71], [607, 74], [607, 81], [550, 81]]);
  for (let x = 557; x < 606; x += 7) stroke(ctx, 'rgba(43,33,24,0.55)', 0.8, x, 71.5, x - 1.5, 80.5);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.1;
  shape(ctx, '#6b4a2e', [[550, 81], [607, 81], [607, 84.5], [550, 84]]);
  // the mooring post
  shape(ctx, '#7a5634', [[600, 66], [605, 66], [605, 77], [600, 77]]);
  oval(ctx, 602.5, 66, 2.8, 1.4, '#b08a58');
  if (s.season === 3) for (const x of [560, 578, 594]) oval(ctx, x, 74, 6, 1.5, SNOW, 0, false);
  // the boat
  const bx = 628, by = 58 + bob;
  ctx.strokeStyle = '#8a7350'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(603, 68); ctx.quadraticCurveTo(608, 70, bx - 17, by); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
  ctx.fillStyle = '#9c3b2a';
  ctx.beginPath(); ctx.moveTo(bx - 18, by - 1); ctx.quadraticCurveTo(bx - 10, by + 10, bx + 6, by + 8);
  ctx.quadraticCurveTo(bx + 17, by + 5, bx + 19, by - 3); ctx.quadraticCurveTo(bx, by + 2, bx - 18, by - 1); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#6b4a2e';
  ctx.beginPath(); ctx.moveTo(bx - 18, by - 1); ctx.quadraticCurveTo(bx, by - 8, bx + 19, by - 3); ctx.quadraticCurveTo(bx, by + 2, bx - 18, by - 1); ctx.closePath(); ctx.fill(); ctx.stroke();
  stroke(ctx, '#d9c08a', 2, bx - 4, by - 4, bx - 3, by);
  stroke(ctx, '#c9a868', 1.4, bx - 8, by - 3, bx + 13, by + 9); // a shipped oar
  if (s.season === 3) oval(ctx, bx, by - 3.5, 9, 1.6, SNOW, 0, false);
}

const WILLOW = ['#a9bd6a', '#7d9a52', '#c9a23a', '#8a7350'];

/** A willow on the north-east bank: a leaning trunk, a soft crown, and long whips to the water. */
function drawWillow(ctx: Ctx, s: WorkScene) {
  const leaf = WILLOW[s.season];
  ctx.strokeStyle = INK; ctx.lineWidth = 1.3;
  ctx.fillStyle = '#6b4a2e';
  ctx.beginPath(); ctx.moveTo(704, 50); ctx.quadraticCurveTo(712, 38, 702, 24); ctx.lineTo(694, 10); ctx.lineTo(701, 9);
  ctx.quadraticCurveTo(708, 18, 710, 22); ctx.lineTo(718, 10); ctx.lineTo(721, 14); ctx.quadraticCurveTo(714, 28, 716, 38);
  ctx.quadraticCurveTo(716, 46, 722, 50); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (s.season !== 3) for (const [x, y, rx, ry] of [[682, 15, 19, 12], [712, 13, 17, 11], [697, 6, 20, 9]]) {
    oval(ctx, x, y, rx, ry, leaf);
    oval(ctx, x - 5, y - 4, rx * 0.45, ry * 0.35, 'rgba(255,248,210,0.35)', -0.3, false);
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 15; i++) {
    const x = 664 + i * 4.3, y = 14 + Math.abs(i - 7) * 0.9 + (i % 3) * 3;
    const len = 30 + ((i * 7) % 5) * 7 - (i > 10 ? 8 : 0);
    const sway = s.calm ? 0 : wind(x, s.t) * 5 + Math.sin(s.t / 600 + i) * 1.2;
    const ex = x - 6 + sway, ey = y + len;
    const hang = () => { ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 8, y + len * 0.3, ex, ey); ctx.stroke(); };
    ctx.strokeStyle = 'rgba(43,33,24,0.55)'; ctx.lineWidth = 2; hang();
    ctx.strokeStyle = leaf; ctx.lineWidth = 1; hang();
    if (s.season === 3) continue;
    for (let k = 1; k <= 4; k++) {
      const u = k / 4, lx = (1 - u) * (1 - u) * x + 2 * u * (1 - u) * (x - 8) + u * u * ex, ly = (1 - u) * (1 - u) * y + 2 * u * (1 - u) * (y + len * 0.3) + u * u * ey;
      oval(ctx, lx + (k % 2 ? 1.6 : -1.6), ly, 2.2, 1, leaf, k % 2 ? 0.9 : 2.2, false);
    }
  }
  ctx.lineCap = 'butt';
  if (s.season === 3) for (const [x, y] of [[698, 10], [716, 13], [703, 26]]) oval(ctx, x, y, 5, 1.6, SNOW, 0, false);
}

// ---------------------------------------------------------------- all of them

type Part = (ctx: Ctx, s: WorkScene) => void;
interface Picture {
  /** Each stage's moving or overlying part, in order. */
  parts: Part[];
  /** For each stage, the map square (left, top, size) that frames it on a Cart card. */
  frame: [number, number, number][];
}
const PICTURES: Record<WorkId, Picture> = {
  pond: { parts: [drawDucks, drawJetty, drawWillow], frame: [[638, 56, 46], [548, 26, 100], [654, -8, 78]] },
};

/** Everything built, over the water and under whatever stands on the farm. */
export function drawWorks(ctx: Ctx, works: Partial<Record<WorkId, number>>, s: WorkScene) {
  for (const id of Object.keys(PICTURES) as WorkId[]) {
    for (const part of PICTURES[id].parts.slice(0, works[id] ?? 0)) { ctx.save(); part(ctx, s); ctx.restore(); }
  }
}

/** One stage on its own, filling a square `size` across, for its card at the Cart. */
export function paintWork(ctx: Ctx, id: WorkId, stage: number, size: number) {
  const [x, y, side] = PICTURES[id].frame[stage];
  ctx.scale(size / side, size / side); ctx.translate(-x, -y);
  PICTURES[id].parts[stage](ctx, { season: 1, t: 0, calm: true });
}
