// The works bought at the Cart, drawn in map coordinates over the static plate. Everything is a
// pure function of time. Seasons: 0 Spring, 1 Summer, 2 Fall, 3 Winter.
import { wind } from './ambient';
import { FEASTS, type FeastId, type WorkId } from './data';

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

// ---------------------------------------------------------------- the farmhouse

/** Stems wound up the timbers and over the door, in bud, bloom, hip or bare by the season. */
function drawRoses(ctx: Ctx, s: WorkScene) {
  const vines: number[][][] = [
    [[52, 158], [47, 140], [56, 126], [49, 108], [55, 101]],
    [[122, 156], [117, 136], [125, 120], [140, 112], [155, 120], [158, 138], [154, 156]],
    [[189, 158], [193, 138], [185, 122], [190, 104]],
  ];
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  vines.forEach((v, n) => {
    ctx.strokeStyle = '#4a5a2e'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(v[0][0], v[0][1]);
    for (let i = 1; i < v.length; i++) ctx.quadraticCurveTo(v[i - 1][0] + (i % 2 ? -6 : 6), (v[i - 1][1] + v[i][1]) / 2, v[i][0], v[i][1]);
    ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 0.7;
    for (let i = 0; i < v.length; i++) {
      const [x, y] = v[i];
      if (s.season === 3) { oval(ctx, x, y - 1, 3, 1.1, SNOW, 0, false); continue; }
      oval(ctx, x - 3, y + 3, 3.4, 1.8, '#6f8350', 0.6); oval(ctx, x + 3.5, y - 2, 3.4, 1.8, s.season === 2 ? '#8a7a3a' : '#5f7446', -0.6);
      const bloom = [['#f0b8c0', 2.4], ['#c3302c', 3.6], ['#d9532a', 1.9]][s.season] as [string, number];
      if ((i + n) % 2 === 0 || s.season === 1) {
        oval(ctx, x, y, bloom[1], bloom[1] * 0.9, bloom[0]);
        if (s.season < 2) oval(ctx, x, y, bloom[1] * 0.4, bloom[1] * 0.35, '#f6d6c8', 0, false);
      }
    }
  });
}

/** A thick straw roof over the shingles: rounded at the eaves, with a pinned ridge. */
function drawThatch(ctx: Ctx, s: WorkScene) {
  const outline = () => {
    ctx.beginPath(); ctx.moveTo(35, 100); ctx.quadraticCurveTo(48, 62, 66, 45); ctx.quadraticCurveTo(120, 38, 174, 45); ctx.quadraticCurveTo(192, 62, 205, 100);
    for (let x = 205; x > 35; x -= 17) ctx.quadraticCurveTo(x - 8.5, 110, x - 17, 101);
    ctx.closePath();
  };
  outline(); ctx.fillStyle = '#d2ac58'; ctx.fill();
  ctx.save(); outline(); ctx.clip();
  for (let row = 0; row < 7; row++) {
    for (let k = 0; k < 34; k++) {
      const x = 36 + k * 5.1 + (row % 2) * 2.5, y = 46 + row * 9 + ((k * 7 + row * 3) % 5);
      stroke(ctx, (k + row) % 3 ? 'rgba(122,86,30,0.6)' : 'rgba(255,236,170,0.65)', 1, x, y, x + (x - 120) * 0.07, y + 8);
    }
  }
  ctx.fillStyle = 'rgba(43,33,24,0.16)'; ctx.fillRect(135, 40, 75, 75);
  if (s.season === 3) {
    ctx.fillStyle = SNOW; ctx.beginPath(); ctx.moveTo(35, 40);
    for (let x = 35; x <= 205; x += 17) ctx.quadraticCurveTo(x + 8, 74 + (x % 3) * 4, x + 17, 64);
    ctx.lineTo(205, 40); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 2; outline(); ctx.stroke();
  // the ridge: a second layer, held down by crossed spars
  ctx.lineWidth = 1.4; ctx.fillStyle = s.season === 3 ? SNOW : '#b9903e';
  ctx.beginPath(); ctx.moveTo(62, 49); ctx.quadraticCurveTo(120, 36, 178, 49); ctx.lineTo(172, 57);
  for (let x = 172; x > 68; x -= 13) ctx.quadraticCurveTo(x - 6.5, 62, x - 13, 54);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  for (let x = 74; x < 168; x += 13) { stroke(ctx, '#5a3e28', 1, x, 46, x + 8, 54); stroke(ctx, '#5a3e28', 1, x + 8, 46, x, 54); }
}

function drawDovecote(ctx: Ctx, s: WorkScene) {
  ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
  shape(ctx, '#6b4a2e', [[84, 40], [108, 40], [105, 49], [87, 49]]);
  shape(ctx, '#f2e8d0', [[85, 20], [107, 20], [107, 41], [85, 41]]);
  for (const [x, y] of [[91, 28], [101, 28], [96, 37]]) {
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(x - 2.6, y + 3); ctx.arc(x, y - 0.5, 2.6, Math.PI, 0); ctx.lineTo(x + 2.6, y + 3); ctx.closePath(); ctx.fill();
  }
  shape(ctx, '#34466b', [[80, 22], [96, 6], [112, 22]]);
  stroke(ctx, INK, 1.2, 96, 6, 96, 1);
  oval(ctx, 96, 2, 1.6, 1.6, '#c9a24a');
  if (s.season === 3) oval(ctx, 96, 13, 8, 2.6, SNOW, 0, false);
}

/** A white dove at (x, y), wings beating; `perched` folds them away. */
function dove(ctx: Ctx, x: number, y: number, side: number, beat: number, perched = false) {
  ctx.save(); ctx.translate(x, y); ctx.scale(side, 1);
  ctx.strokeStyle = INK; ctx.lineWidth = 0.8;
  shape(ctx, '#fbf6ea', [[-8, -1], [-3, -3], [3, -3], [6, -5], [8, -3], [10, -2], [7, -1], [3, 2], [-3, 1]]);
  if (!perched) shape(ctx, '#e6e2d8', [[-2, -2], [-4, -2 - 8 * beat], [3, -2]]);
  ctx.restore();
}
function drawDoves(ctx: Ctx, s: WorkScene) {
  dove(ctx, 128, 41, -1, 0, true);
  for (let i = 0; i < 3; i++) {
    const a = (s.calm ? 1.2 : s.t / 2600) + i * 2.1;
    dove(ctx, 100 + Math.cos(a) * (62 - i * 9), 26 + Math.sin(a) * (13 + i * 3), Math.sin(a) > 0 ? -1 : 1, s.calm ? 0.6 : Math.sin(s.t / 90 + i * 2));
  }
}

// ---------------------------------------------------------------- the lane

function drawCobbles(ctx: Ctx, s: WorkScene) {
  ctx.fillStyle = '#c4b393'; ctx.fillRect(40, 166, 720, 28);
  ctx.strokeStyle = 'rgba(43,33,24,0.55)'; ctx.lineWidth = 0.8;
  for (let row = 0; row < 4; row++) {
    for (let k = 0; k < 66; k++) {
      const j = (k * 13 + row * 7) % 11;
      oval(ctx, 44 + k * 11 + (row % 2) * 5, 169.5 + row * 7 + (j % 3) * 0.6, 4.4 + (j % 4) * 0.35, 3, ['#d8ccb0', '#c9bea6', '#b5ab98', '#d3c3a0'][j % 4], (j - 5) * 0.04);
    }
  }
  if (s.season === 3) for (let x = 56; x < 750; x += 37) oval(ctx, x, 170 + (x % 5) * 4, 9, 2.2, 'rgba(251,246,234,0.85)', 0, false);
}

/** At each end, two stone posts and a five-barred gate standing open against one of them. */
function drawGates(ctx: Ctx, s: WorkScene) {
  for (const [x, side] of [[28, 1], [772, -1]]) {
    ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
    for (const k of [0, 1, 2]) stroke(ctx, k % 2 ? '#8a6a46' : '#7a5634', 3, x, 164 + k * 5, x + side * 24, 157 + k * 5);
    stroke(ctx, '#5a3e28', 2, x, 175, x + side * 24, 157);
    stroke(ctx, '#5a3e28', 3, x + side * 24, 154, x + side * 24, 170);
    for (const y of [166, 200]) {
      ctx.strokeStyle = INK; ctx.lineWidth = 1.3;
      oval(ctx, x + 2, y + 2, 9, 3.5, 'rgba(52,40,28,0.2)', 0, false);
      shape(ctx, '#b5ab98', [[x - 7, y], [x - 6, y - 20], [x + 6, y - 20], [x + 7, y]]);
      stroke(ctx, 'rgba(43,33,24,0.5)', 0.8, x - 6, y - 12, x + 6, y - 11); stroke(ctx, 'rgba(43,33,24,0.5)', 0.8, x - 6, y - 5, x + 6, y - 6);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.3;
      oval(ctx, x, y - 22, 8, 4.5, '#c9bea6');
      oval(ctx, x - 3, y - 23.5, 3.5, 1.5, s.season === 3 ? SNOW : '#7d8f5a', 0, false);
    }
  }
}

const LAMPS = [216, 300, 440, 560, 712];
function lampHead(ctx: Ctx, x: number, lit: boolean) {
  ctx.strokeStyle = INK; ctx.lineWidth = 1;
  shape(ctx, lit ? '#ffd36b' : '#e6dcc0', [[x - 4, 139], [x + 4, 139], [x + 3, 148], [x - 3, 148]]);
  shape(ctx, '#3d3a38', [[x - 6, 139], [x, 133], [x + 6, 139]]);
}
function drawLamps(ctx: Ctx, s: WorkScene) {
  for (const x of LAMPS) {
    oval(ctx, x + 3, 166, 6, 2, 'rgba(52,40,28,0.2)', 0, false);
    stroke(ctx, INK, 3.4, x, 166, x, 148);
    stroke(ctx, '#55504a', 1.6, x, 165, x, 149);
    lampHead(ctx, x, false);
    if (s.season === 3) oval(ctx, x, 135, 4, 1.4, SNOW, 0, false);
  }
}
function lampGlow(ctx: Ctx, dusk: number, t: number, calm: boolean) {
  const flick = calm ? 1 : 0.92 + 0.08 * Math.sin(t / 90) * Math.sin(t / 230);
  for (const x of LAMPS) {
    const g = ctx.createRadialGradient(x, 144, 2, x, 144, 42);
    g.addColorStop(0, `rgba(255,205,110,${0.5 * dusk * flick})`); g.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 42, 102, 84, 84);
    ctx.save(); ctx.globalAlpha = Math.min(1, dusk * 1.5); lampHead(ctx, x, true); ctx.restore();
  }
}

// ---------------------------------------------------------------- the woodland edge

/** A crown of overlapping rounds on a flared trunk, the base of the trunk at (x, y). */
function broadleaf(ctx: Ctx, x: number, y: number, size: number, season: number, leaf: string, fleck: string) {
  ctx.strokeStyle = INK; ctx.lineWidth = 1.3;
  oval(ctx, x + 4 * size, y, 15 * size, 4 * size, 'rgba(52,40,28,0.2)', 0, false);
  shape(ctx, '#6b4a2e', [[x - 6 * size, y], [x - 2.5 * size, y - 5 * size], [x - 2.5 * size, y - 20 * size], [x + 2.5 * size, y - 20 * size], [x + 2.5 * size, y - 5 * size], [x + 6 * size, y]]);
  const crown = [[0, -26, 12], [-11, -21, 9], [11, -22, 9], [-6, -33, 9], [8, -32, 8]];
  if (season === 3) {
    ctx.lineCap = 'round';
    for (const [dx, dy] of crown) stroke(ctx, '#5a3e28', 1.8 * size, x, y - 18 * size, x + dx * size, y + dy * size);
  } else for (const [dx, dy, r] of crown) oval(ctx, x + dx * size, y + dy * size, r * size, r * 0.85 * size, leaf);
  for (let i = 0; i < 16; i++) {
    const [dx, dy, r] = crown[i % crown.length];
    oval(ctx, x + (dx + Math.cos(i * 2.4) * r * 0.7) * size, y + (dy + Math.sin(i * 2.4) * r * 0.55) * size, 1.7, 1.5, fleck, 0, false);
  }
}

const BLOSSOM_TREES: [number, number][] = [[300, 37], [388, 37], [18, 278], [18, 438], [782, 316], [780, 118], [186, 517], [466, 517], [624, 517]];
function drawBlossom(ctx: Ctx, s: WorkScene) {
  BLOSSOM_TREES.forEach(([x, y], i) => broadleaf(ctx, x, y, 0.95, s.season,
    [i % 2 ? '#f3d3d2' : '#eeb4bd', '#5d7a3e', i % 2 ? '#d9a531' : '#b0472a', ''][s.season],
    ['#fbf6ea', '#fbf6ea', i % 2 ? '#b0472a' : '#e8c33f', '#c3302c'][s.season]));
}

/** Two nests with small birds that hop, and an owl on a stump who blinks. */
function drawBirds(ctx: Ctx, s: WorkScene) {
  ctx.strokeStyle = INK; ctx.lineWidth = 1;
  for (const [x, y, n] of [[420, 20, 0], [20, 374, 1]]) {
    oval(ctx, x, y, 9, 4.5, '#8a6a46');
    stroke(ctx, '#d9b45a', 0.8, x - 7, y - 1, x + 7, y + 2); stroke(ctx, '#5a3e28', 0.8, x - 6, y + 2, x + 8, y - 1);
    for (const side of [-1, 1]) {
      const hop = !s.calm && Math.sin(s.t / 330 + n * 2 + side) > 0.8 ? 3 : 0;
      ctx.strokeStyle = INK; ctx.lineWidth = 0.9;
      oval(ctx, x + side * 4, y - 5 - hop, 3.6, 3.2, n ? '#34466b' : '#9c3b2a');
      shape(ctx, '#c08a2e', [[x + side * 7, y - 6 - hop], [x + side * 10, y - 5 - hop], [x + side * 7, y - 4 - hop]]);
      oval(ctx, x + side * 5, y - 6 - hop, 0.7, 0.7, INK, 0, false);
    }
  }
  const x = 776, y = 232;
  ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
  shape(ctx, '#6b4a2e', [[x - 9, y + 4], [x - 6, y - 8], [x + 6, y - 8], [x + 9, y + 4]]);
  oval(ctx, x, y - 8, 6.5, 2.4, '#b08a58');
  oval(ctx, x, y - 19, 8, 11, '#8a6a46');
  oval(ctx, x, y - 16, 4.5, 6.5, '#d9c08a', 0, false);
  shape(ctx, '#8a6a46', [[x - 7, y - 26], [x - 8, y - 33], [x - 2, y - 29]]);
  shape(ctx, '#8a6a46', [[x + 7, y - 26], [x + 8, y - 33], [x + 2, y - 29]]);
  const blink = !s.calm && s.t % 4300 < 160;
  for (const dx of [-3.2, 3.2]) {
    ctx.strokeStyle = INK; ctx.lineWidth = 0.8;
    oval(ctx, x + dx, y - 24, 2.9, blink ? 0.6 : 2.9, '#ffd36b');
    if (!blink) oval(ctx, x + dx, y - 24, 1.2, 1.2, INK, 0, false);
  }
  shape(ctx, '#c08a2e', [[x - 1.6, y - 21], [x + 1.6, y - 21], [x, y - 18]]);
}

const OAK_LEAF = ['#8fae5a', '#5f7d3f', '#a4642a', ''];
function drawOak(ctx: Ctx, s: WorkScene) {
  broadleaf(ctx, 500, 74, 1.75, s.season, OAK_LEAF[s.season], s.season === 3 ? SNOW : 'rgba(30,24,14,0.4)');
  stroke(ctx, INK, 5, 500, 45, 544, 36); stroke(ctx, '#6b4a2e', 3, 500, 45, 543, 36.3);
}
/** The swing hangs from the oak's long bough, over the grass. */
function drawSwing(ctx: Ctx, s: WorkScene) {
  ctx.translate(535, 37);
  ctx.rotate(s.calm ? 0.08 : Math.sin(s.t / 900) * 0.1 + wind(535, s.t) * 0.12);
  for (const x of [-6, 6]) stroke(ctx, '#8a7350', 1.4, x, 0, x, 38);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.1;
  shape(ctx, '#9a7246', [[-10, 37], [10, 37], [9, 41], [-9, 41]]);
}

// ---------------------------------------------------------------- the feast

/** A small pennant under the eave for every feast hosted, the newest dozen. */
export function drawPennants(ctx: Ctx, feasts: readonly { size: FeastId }[], t: number, calm: boolean) {
  feasts.slice(-12).forEach(({ size }, i) => {
    const x = 54 + i * 11, flap = calm ? 0 : wind(x, t) * 2;
    stroke(ctx, INK, 0.8, x - 1, 103, x + 10, 103);
    ctx.strokeStyle = INK; ctx.lineWidth = 0.8;
    shape(ctx, FEASTS[size].color, [[x, 103], [x + 8, 103], [x + 4 + flap, 113]]);
  });
}

/** A sagging cord from one point to the next, calling `hang` at spots along it. */
function swag(ctx: Ctx, pts: number[][], each: number, hang: (x: number, y: number, k: number) => void) {
  let k = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + 14;
    ctx.strokeStyle = INK; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();
    for (let n = 1; n <= each; n++, k++) {
      const u = n / (each + 1);
      hang((1 - u) * (1 - u) * x1 + 2 * u * (1 - u) * mx + u * u * x2, (1 - u) * (1 - u) * y1 + 2 * u * (1 - u) * my + u * u * y2, k);
    }
  }
}
const LANTERN_CORD = [[200, 100], [300, 94], [396, 102], [470, 92]];
const PAPER = ['#d9532a', '#e8c33f', '#c3302c', '#f1c84b'];
function lanterns(ctx: Ctx, s: WorkScene, lit: number) {
  swag(ctx, LANTERN_CORD, 4, (x, y, k) => {
    const sway = s.calm ? 0 : wind(x, s.t) * 2;
    if (lit) {
      const g = ctx.createRadialGradient(x + sway, y + 7, 1, x + sway, y + 7, 20);
      g.addColorStop(0, `rgba(255,200,100,${0.5 * lit})`); g.addColorStop(1, 'rgba(255,200,100,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 22, y - 15, 44, 44);
    }
    ctx.strokeStyle = INK; ctx.lineWidth = 0.9;
    oval(ctx, x + sway, y + 7, 4.2, 5.4, lit ? '#ffd36b' : PAPER[k % 4]);
    stroke(ctx, INK, 2, x + sway - 2, y + 1.8, x + sway + 2, y + 1.8);
  });
}
/** What stands on the farm while it is decked: posts and paper lanterns, and bunting for the larger. */
export function drawFestival(ctx: Ctx, size: FeastId, s: WorkScene) {
  for (const [x, y] of LANTERN_CORD.slice(1)) stroke(ctx, '#6b4a2e', 2.6, x, y - (size === 'supper' ? 0 : 26), x, y + 34);
  lanterns(ctx, s, 0);
  if (size === 'supper') return;
  swag(ctx, LANTERN_CORD.map(([x, y]) => [x, y - 26]), 7, (x, y, k) => {
    ctx.strokeStyle = INK; ctx.lineWidth = 0.8;
    shape(ctx, ['#9c3b2a', '#c08a2e', '#34466b', '#7d8f5a', '#efe3c8'][k % 5], [[x - 4, y], [x + 4, y], [x + (s.calm ? 0 : wind(x, s.t) * 2.5), y + 9]]);
  });
}
function fireworks(ctx: Ctx, t: number, calm: boolean) {
  for (let i = 0; i < (calm ? 1 : 4); i++) {
    const cycle = calm ? 0 : Math.floor(t / 1900 + i * 0.27), u = calm ? 0.55 : (t / 1900 + i * 0.27) % 1;
    const x = 250 + ((cycle * 173 + i * 211) % 420), y = 60 + ((cycle * 97 + i * 59) % 150);
    ctx.fillStyle = ['#ffd36b', '#ff8a6a', '#bcd4ff', '#d9a8ee'][(cycle + i) % 4];
    ctx.globalAlpha = Math.min(1, (1 - u) * 1.6);
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2, r = (k % 2 ? 46 : 30) * Math.sqrt(u);
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r + u * u * 16, 2.1 * (1 - u * 0.5), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- all of them

type Part = ((ctx: Ctx, s: WorkScene) => void) | null;
interface Stage {
  /** Painted once into the background, which changes only with the season and what is built. */
  still: Part;
  /** Painted every frame, over the water. */
  live: Part;
  /** The map square (left, top, size) that frames it on a Cart card. */
  frame: [number, number, number];
}
const stage = (still: Part, live: Part, ...frame: [number, number, number]): Stage => ({ still, live, frame });
const PICTURES: Record<WorkId, Stage[]> = {
  pond: [stage(null, drawDucks, 638, 56, 46), stage(null, drawJetty, 548, 26, 100), stage(null, drawWillow, 654, -8, 78)],
  house: [stage(drawRoses, null, 105, 100, 68), stage(drawThatch, null, 35, 0, 170), stage(drawDovecote, drawDoves, 72, 0, 52)],
  lane: [stage(drawCobbles, null, 200, 150, 60), stage(drawGates, null, 0, 140, 64), stage(drawLamps, null, 190, 126, 52)],
  woods: [stage(drawBlossom, null, 277, -6, 48), stage(null, drawBirds, 751, 194, 50), stage(drawOak, drawSwing, 434, -2, 130)],
};

type Built = Partial<Record<WorkId, number>>;
function paint(ctx: Ctx, works: Built, layer: 'still' | 'live', s: WorkScene) {
  // the lane's cobbles lie under everything, and the thatch goes on before the roses' neighbours
  for (const id of ['lane', 'house', 'woods', 'pond'] as WorkId[]) {
    for (const st of PICTURES[id].slice(0, works[id] ?? 0)) {
      const part = st[layer];
      if (part) { ctx.save(); part(ctx, s); ctx.restore(); }
    }
  }
}
/** The built parts that never move, for the background. */
export const drawWorkStill = (ctx: Ctx, works: Built, season: number) => paint(ctx, works, 'still', { season, t: 0, calm: true });
/** The moving parts, over the water and under whatever stands on the farm. */
export const drawWorks = (ctx: Ctx, works: Built, s: WorkScene) => paint(ctx, works, 'live', s);
/** Light that shows through the dusk. `day` runs from 0 at dawn to 1 at nightfall. */
export function drawWorkLights(ctx: Ctx, works: Built, day: number, t: number, calm: boolean, feast: FeastId | null = null) {
  const dusk = Math.min(1, (day - 0.68) / 0.3);
  if (dusk <= 0) return;
  if ((works.lane ?? 0) >= 3) lampGlow(ctx, dusk, t, calm);
  if (!feast) return;
  ctx.save(); lanterns(ctx, { season: 0, t, calm }, dusk); ctx.restore();
  if (feast === 'grand') fireworks(ctx, t, calm);
}
/**
 * The tiles the woodland edge's trees and the owl's stump stand on. Along the farm's open edges
 * there is no real tree under them, so they are solid in their own right. Returns the tile of a
 * thing at pixel (x, y), where its foot stands.
 */
const tileOf = (x: number, y: number): [number, number] => [Math.floor(x / 40), Math.floor((y - 1) / 40)];
const OWL_TILE = tileOf(776, 232);
export function decorSolid(works: Built, x: number, y: number) {
  const woods = works.woods ?? 0;
  if (woods >= 1 && BLOSSOM_TREES.some(([bx, by]) => { const [tx, ty] = tileOf(bx, by); return tx === x && ty === y; })) return true;
  return woods >= 2 && OWL_TILE[0] === x && OWL_TILE[1] === y;
}
/** The lane's ends, where a gate stands in place of a tree. */
export const gateAt = (works: Built, x: number, y: number) => (works.lane ?? 0) >= 2 && y === 4 && (x === 0 || x === 19);

/** One stage on its own, filling a square `size` across, for its card at the Cart. */
export function paintWork(ctx: Ctx, id: WorkId, n: number, size: number) {
  const { frame: [x, y, side], still, live } = PICTURES[id][n];
  ctx.scale(size / side, size / side); ctx.translate(-x, -y);
  for (const part of [still, live]) if (part) { ctx.save(); part(ctx, { season: 1, t: 0, calm: true }); ctx.restore(); }
}
