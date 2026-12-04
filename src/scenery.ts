// The farm's standing scenery: thickets, bramble, trees, the pond bed, the house, the bin, the compost heap and the well.
import { LAND, type LandId } from './data';
import { CHIMNEY, WINDOWS, pondPath, shorePath } from './ambient';
import { drawOrchardFruit } from './landmarks';
import { C, TILE, cutting, hash, line, SEASON_PAL } from './pen';
import { H, W } from './game';
import { cutout, type Caster } from './light';

/** Where the wild meadows' own trees stand, among the bramble. They go when the land is cleared. */
const THICKET_TREES: Record<LandId, [number, number][]> = {
  west: [[1, 8], [2, 10]], east: [[17, 7], [18, 10]],
  farEast: [[26, 7], [30, 6], [31, 10], [27, 11]], south: [[8, 17], [13, 16], [10, 20], [14, 21]], corner: [[26, 17], [31, 16], [28, 20], [32, 19]],
};
export const BRAMBLE = [
  { leaf: ['#5f7446', '#6f8350'], fruit: ['#fbf6ea', '#f0b8c0'], blossom: true },
  { leaf: ['#4f6a36', '#5d7a3e'], fruit: ['#9c3b2a', '#3a2238'], blossom: false },
  { leaf: ['#7a6a34', '#8b5a2a', '#6f7040'], fruit: ['#3a2238', '#5a2a48'], blossom: false },
  { leaf: [] as string[], fruit: [] as string[], blossom: false },
];

/** Circles as one path, for a canopy that fills and clips as a single shape. */
function blobPath(ctx: CanvasRenderingContext2D, blobs: number[][], grow = 0) {
  ctx.beginPath();
  for (const [x, y, r] of blobs) { ctx.moveTo(x + r + grow, y); ctx.arc(x, y, r + grow, 0, Math.PI * 2); }
}

/**
 * A wild meadow not yet cleared: mounds of bramble with arching canes, tall grass between, a tree or
 * two, and the season's blossom or berries. Clumps are laid in rows so the lower ones overlap the
 * upper, and spill a little past the ground's edge so it reads as a thicket, not a block.
 */

export function drawThicket(ctx: CanvasRenderingContext2D, id: LandId, season: number) {
  const l = LAND[id], pal = BRAMBLE[season];
  const x0 = l.x0 * TILE, x1 = (l.x1 + 1) * TILE, y0 = l.y0 * TILE, y1 = (l.y1 + 1) * TILE;
  // tall grass and dry stalks underneath
  ctx.lineCap = 'round';
  for (let i = 0, n = Math.round(70 * (l.x1 - l.x0 + 1) * (l.y1 - l.y0 + 1) / 18); i < n; i++) {
    const gx = x0 + hash(i, l.x0, 80) * (x1 - x0), gy = y0 + 6 + hash(i, l.x0, 81) * (y1 - y0 - 6);
    const h = 8 + hash(i, l.x0, 82) * 9, lean = (hash(i, l.x0, 83) - 0.5) * 8;
    ctx.strokeStyle = season === 3 ? '#b8a77a' : season === 2 ? '#a89150' : SEASON_PAL[season].ink; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + lean * 0.3, gy - h * 0.6, gx + lean, gy - h); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  // mounds of every size, scattered rather than set out in rows
  const STEP = 19;
  for (let y = y0 + 4; y <= y1 - 2; y += STEP) {
    for (let x = x0 + 2, k = 0; x <= x1 - 2; x += STEP, k++) {
      const jx = x + (hash(x, y, 84) - 0.5) * 14 + ((y / STEP) % 2) * 9, jy = y + (hash(x, y, 85) - 0.5) * 10;
      if (hash(x, y, 86) < 0.16) continue; // a gap now and then, where the grass shows
      const big = hash(x, y, 87);
      drawBramble(ctx, jx, jy, 8 + big * big * 11, x * 7 + y, pal, season);
    }
  }
  for (const [tx, ty] of THICKET_TREES[id]) drawTree(ctx, tx * TILE, ty * TILE, tx, ty, SEASON_PAL[season].leaves, season);
}

/** One bramble clump: a lumpy mound of leaves, thorny canes arching out of it, blossom or fruit. */
export function drawBramble(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, n: number, pal: typeof BRAMBLE[number], season: number) {
  if (season === 3) {
    // winter: a drift of snow, dead grass standing out of it, bare canes over the top
    ctx.fillStyle = '#fbf6ea'; ctx.strokeStyle = 'rgba(43,33,24,0.35)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.ellipse(cx, cy + 3, r * 1.1, r * 0.38, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineCap = 'round'; ctx.lineWidth = 1.1;
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i / 8 - 0.5) * 2.2 + (hash(n, i, 88) - 0.5) * 0.3, len = r * (0.9 + hash(n, i, 89) * 0.6);
      ctx.strokeStyle = i % 3 ? '#b8a77a' : '#9a8a5e';
      ctx.beginPath(); ctx.moveTo(cx, cy + 3);
      ctx.quadraticCurveTo(cx + Math.cos(a) * len * 0.4, cy + 3 + Math.sin(a) * len * 0.7, cx + Math.cos(a) * len, cy + 3 + Math.sin(a) * len * 0.8);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }
  // canes first, so the mound sits over their roots
  ctx.strokeStyle = season === 3 ? '#6b4a2e' : '#7a4a36'; ctx.lineWidth = 1.3;
  const canes = season === 3 ? 4 : 3;
  for (let i = 0; i < canes; i++) {
    const a = -Math.PI / 2 + (hash(n, i, 90) - 0.5) * 2.6, len = r * (1.3 + hash(n, i, 91) * 0.6);
    const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len * 0.6 + 4;
    const mx = cx + Math.cos(a) * len * 0.6, my = cy - r * 0.9 - hash(n, i, 92) * 4;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
    // a couple of thorns
    for (const q of [0.45, 0.75]) {
      const tx = (1 - q) * (1 - q) * cx + 2 * (1 - q) * q * mx + q * q * ex, ty = (1 - q) * (1 - q) * cy + 2 * (1 - q) * q * my + q * q * ey;
      line(ctx, tx, ty, tx + 1.5, ty - 2);
    }
    if (season === 3 && i < 2) { ctx.fillStyle = '#fbf6ea'; ctx.beginPath(); ctx.ellipse(mx, my + 2, 2.4, 1.1, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  if (!pal.leaf.length) return; // winter: no leaves
  const blobs: number[][] = [[cx, cy, r * 0.75]];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + hash(n, i, 93);
    blobs.push([cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.35, r * (0.42 + hash(n, i, 94) * 0.2)]);
  }
  ctx.fillStyle = C.ink; blobPath(ctx, blobs, 1.2); ctx.fill('nonzero');
  ctx.fillStyle = pal.leaf[Math.floor(hash(n, 0, 95) * pal.leaf.length)]; blobPath(ctx, blobs); ctx.fill('nonzero');
  ctx.save(); blobPath(ctx, blobs); ctx.clip('nonzero');
  ctx.fillStyle = 'rgba(30,24,14,0.3)';
  ctx.beginPath(); ctx.ellipse(cx + r * 0.4, cy + r * 0.5, r, r * 0.6, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,248,210,0.18)';
  ctx.beginPath(); ctx.ellipse(cx - r * 0.35, cy - r * 0.45, r * 0.5, r * 0.3, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(30,24,14,0.45)'; ctx.lineWidth = 0.9;
  for (let i = 0; i < 3; i++) {
    const lx = cx + (hash(n, i, 96) - 0.5) * r * 1.4, ly = cy + (hash(n, i, 97) - 0.5) * r * 0.9;
    ctx.beginPath(); ctx.arc(lx, ly, r * 0.22, 0.2, Math.PI - 0.2); ctx.stroke();
  }
  ctx.restore();
  // blossom in spring, berries in summer and fall
  if (!pal.fruit.length || hash(n, 0, 98) < 0.3) return;
  for (let i = 0; i < 3; i++) {
    const bx = cx + (hash(n, i, 99) - 0.5) * r * 1.3, by = cy + (hash(n, i, 100) - 0.6) * r * 0.9;
    ctx.fillStyle = pal.fruit[i % pal.fruit.length];
    if (pal.blossom) {
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(bx + Math.cos(a) * 1.6, by + Math.sin(a) * 1.6, 1.3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(bx, by, 0.8, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 0.6;
      for (const [dx, dy] of [[0, 0], [1.6, 0.8], [-0.6, 1.6]]) { ctx.beginPath(); ctx.arc(bx + dx, by + dy, 1.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    }
  }
}

/**
 * Where a tree stands on its tile and how big it is. Sizes range from saplings to old giants, and
 * trees on the map's rim lean out past it, so the woods read as going on rather than as a hedge.
 */
function treeShape(tx: number, ty: number, orchard = false) {
  if (orchard) return { s: 0.9 + hash(tx, ty, 1) * 0.12, dx: (hash(tx, ty, 2) - 0.5) * 4, dy: 0, pine: false };
  const s = 0.76 + hash(tx, ty, 1) * 0.5;
  const out = tx === 0 ? -1 : tx === W - 1 ? 1 : 0, up = ty === 0 ? -1 : ty === H - 1 ? 1 : 0;
  const dx = (hash(tx, ty, 2) - 0.5) * 14 + out * 6, dy = (hash(tx, ty, 6) - 0.5) * 6 + up * 4;
  return { s, dx, dy, pine: hash(tx, ty, 4) < 0.28 };
}

/** A tree's silhouette, for its sun shadow: crown, trunk, or in winter the bare boughs. */
export function treeCutout(px: number, py: number, tx: number, ty: number, leaves: string[], season: number, orchard = false): Caster {
  const { s, dx, dy } = treeShape(tx, ty, orchard);
  const cx = px + TILE / 2 + dx, base = py + TILE - 3 + dy;
  return cutout(cx - 34 * s, base - 54 * s, cx + 34 * s, base + 4, base,
    ctx => drawTree(ctx, px, py, tx, ty, leaves, season, orchard));
}

/**
 * A tree on its tile: a broadleaf with a lumpy, shaded crown, or now and then a pine. Size, lean and
 * shape come from the tile, so the woods are varied but the same every visit. Broadleaves go bare
 * in winter; pines stay green under snow.
 */
export function drawTree(ctx: CanvasRenderingContext2D, px: number, py: number, tx: number, ty: number, leaves: string[], season: number, orchard = false) {
  const { s, dx, dy, pine } = treeShape(tx, ty, orchard);
  const cx = px + TILE / 2 + dx, base = py + TILE - 3 + dy;
  if (!cutting.on) {
    if (!cutting.on) {
      ctx.fillStyle = 'rgba(52,40,28,0.2)';
      ctx.beginPath(); ctx.ellipse(cx + 4, base, 15 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.3;

  if (pine) {
    ctx.fillStyle = '#5a3e28'; ctx.fillRect(cx - 2, base - 8 * s, 4, 8 * s); ctx.strokeRect(cx - 2, base - 8 * s, 4, 8 * s);
    const green = season === 2 ? '#56704a' : '#4b6845';
    for (let i = 0; i < 3; i++) {
      const w = (15 - i * 4) * s, bot = base - (6 + i * 9) * s, top = bot - 15 * s;
      ctx.fillStyle = green;
      ctx.beginPath(); ctx.moveTo(cx - w, bot);
      ctx.quadraticCurveTo(cx - w / 2, bot - 3, cx, bot + 1); ctx.quadraticCurveTo(cx + w / 2, bot - 3, cx + w, bot);
      ctx.lineTo(cx, top); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.clip();
      ctx.fillStyle = 'rgba(20,30,18,0.28)'; ctx.fillRect(cx + 1, top, w, bot - top + 2);
      if (season === 3) { ctx.fillStyle = '#fbf6ea'; ctx.fillRect(cx - w, top, w * 2, 4 * s); }
      ctx.restore();
    }
    return;
  }

  // trunk, flared at the root
  const trunkTop = base - 16 * s;
  ctx.fillStyle = '#6b4a2e';
  ctx.beginPath();
  ctx.moveTo(cx - 5 * s, base); ctx.quadraticCurveTo(cx - 2 * s, base - 4, cx - 2.2 * s, trunkTop);
  ctx.lineTo(cx + 2.2 * s, trunkTop); ctx.quadraticCurveTo(cx + 2 * s, base - 4, cx + 5 * s, base);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  if (season === 3) {
    // bare boughs with a little snow
    ctx.lineCap = 'round';
    for (const [dx, dy, w] of [[-9, -16, 2.2], [8, -18, 2.2], [-3, -24, 1.8], [-14, -22, 1.2], [13, -25, 1.2], [3, -27, 1.2]]) {
      ctx.lineWidth = w * s;
      line(ctx, cx, trunkTop + 4, cx + dx * s, trunkTop + dy * s * 0.7);
    }
    ctx.lineCap = 'butt';
    ctx.fillStyle = '#fbf6ea';
    for (const [dx, dy] of [[-9, -16], [8, -18], [-3, -24]]) {
      ctx.beginPath(); ctx.ellipse(cx + dx * s, trunkTop + dy * s * 0.7, 3, 1.4, 0, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }

  // a crown of six lobes around a centre, each lobe a little different
  const ccx = cx, ccy = trunkTop - 6 * s;
  const blobs: number[][] = [[ccx, ccy, 11 * s]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + hash(tx, ty, 5) * 2;
    const d = (8 + hash(tx, ty, 10 + i) * 3) * s;
    blobs.push([ccx + Math.cos(a) * d * 1.1, ccy + Math.sin(a) * d * 0.8, (6.5 + hash(tx, ty, 20 + i) * 3) * s]);
  }
  const fill = leaves[Math.floor(hash(tx, ty, 3) * leaves.length)];
  ctx.fillStyle = C.ink; blobPath(ctx, blobs, 1.4); ctx.fill('nonzero');
  ctx.fillStyle = fill; blobPath(ctx, blobs); ctx.fill('nonzero');
  ctx.save();
  blobPath(ctx, blobs); ctx.clip('nonzero');
  // shade the lower right, light the upper left, and hatch the shadow like an engraving
  ctx.fillStyle = 'rgba(30,24,14,0.28)';
  ctx.beginPath(); ctx.ellipse(ccx + 8 * s, ccy + 8 * s, 15 * s, 11 * s, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,248,210,0.22)';
  ctx.beginPath(); ctx.ellipse(ccx - 6 * s, ccy - 7 * s, 8 * s, 5 * s, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(30,24,14,0.4)'; ctx.lineWidth = 0.8;
  for (let i = 0; i < 5; i++) line(ctx, ccx + (i * 4 - 2) * s, ccy + 14 * s, ccx + (i * 4 + 8) * s, ccy + 2 * s);
  // a few leaf ticks so the crown reads as foliage, not a cloud
  ctx.strokeStyle = 'rgba(30,24,14,0.45)'; ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    const lx = ccx + (hash(tx, ty, 30 + i) - 0.5) * 20 * s, ly = ccy + (hash(tx, ty, 40 + i) - 0.5) * 16 * s;
    ctx.beginPath(); ctx.arc(lx, ly, 2.5 * s, 0.2, Math.PI - 0.2); ctx.stroke();
  }
  ctx.restore();
  if (orchard) drawOrchardFruit(ctx, ccx, ccy, 13 * s, season, tx * 31 + ty);
  if (season === 2 && hash(tx, ty, 50) < 0.5 && !cutting.on) {
    // a few fallen leaves at the foot
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = leaves[i % leaves.length];
      ctx.beginPath(); ctx.ellipse(cx - 10 + hash(tx, ty, 51 + i) * 20, base - 1 + hash(tx, ty, 54 + i) * 3, 2, 1, i, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** The home pond's bed: a sandy bank, deeper water in the middle, reeds, stones and lily pads. */
export function drawPondBed(ctx: CanvasRenderingContext2D, season: number) {
  ctx.save();
  pondPath(ctx, -5); ctx.fillStyle = C.ink; ctx.fill();
  pondPath(ctx, -3.5); ctx.fillStyle = '#a8946a'; ctx.fill();
  pondPath(ctx); ctx.fillStyle = C.ink; ctx.fill();
  pondPath(ctx, 1); ctx.fillStyle = '#6f86a3'; ctx.fill();
  pondPath(ctx, 12); ctx.fillStyle = C.pond; ctx.fill();
  pondPath(ctx, 24); ctx.fillStyle = '#4e6383'; ctx.fill();
  ctx.restore();
  // stones on the bank
  for (const [x, y, r] of [[568, 96, 4], [575, 104, 3], [706, 54, 3.5], [690, 113, 3]]) {
    ctx.fillStyle = '#b5ab98'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // reeds and cattails at the shallow ends
  const reed = season === 3 ? '#a59a72' : season === 2 ? '#9a8a4a' : '#5f7446';
  for (const [rx, ry, n] of [[574, 62, 5], [712, 88, 4], [600, 114, 3]]) {
    for (let i = 0; i < n; i++) {
      const x = rx + (i - n / 2) * 3, h = 12 + hash(rx, i, 60) * 9, lean = (hash(rx, i, 61) - 0.5) * 5;
      ctx.strokeStyle = reed; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x, ry); ctx.quadraticCurveTo(x, ry - h / 2, x + lean, ry - h); ctx.stroke();
      if (i % 2 === 0) {
        ctx.fillStyle = '#6b4a2e'; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.ellipse(x + lean * 0.8, ry - h + 3, 1.8, 3.5, lean * 0.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
  }
  if (season === 3) return;
  // lily pads, one in flower
  for (const [lx, ly, r] of [[612, 92, 7], [624, 99, 5], [684, 62, 6], [660, 96, 4.5]]) {
    ctx.fillStyle = '#6f8350'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.arc(lx, ly, r, 0.5, Math.PI * 2 - 0.1); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#f0b8c0';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath(); ctx.ellipse(612 + Math.cos(a) * 2.5, 90 + Math.sin(a) * 1.6, 2.4, 1.3, a, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(612, 90, 1.3, 0, Math.PI * 2); ctx.fill();
}

/** The east pond's shore, in its own four-by-two tiles: a long kidney pinched in by a grassy point on the north. */
const WILD_SHORE = [[8, 46], [14, 22], [38, 10], [62, 14], [78, 28], [96, 16], [126, 8], [150, 20], [154, 46], [140, 64], [110, 72], [80, 64], [50, 74], [20, 66]];
const WILD_C = { x: 80, y: 42 };

/**
 * The east pond, drawn from its top-left tile and never animated: a wilder, weedier pool than the
 * home pond, with a mossy bank, green water, a plank jetty, a fallen log, a boulder and irises.
 */
export function drawWildPond(ctx: CanvasRenderingContext2D, season: number) {
  const path = (inset: number) => shorePath(ctx, WILD_SHORE, WILD_C, inset);
  ctx.save();
  path(-5); ctx.fillStyle = C.ink; ctx.fill();
  path(-3.5); ctx.fillStyle = season === 3 ? '#9c9a84' : '#7f8656'; ctx.fill();
  path(0); ctx.fillStyle = C.ink; ctx.fill();
  path(1); ctx.fillStyle = '#7d9c88'; ctx.fill();
  path(12); ctx.fillStyle = '#5c8174'; ctx.fill();
  path(26); ctx.fillStyle = '#44665d'; ctx.fill();
  path(1); ctx.clip();
  if (season === 3) { // skinned over with ice, scored with cracks
    ctx.fillStyle = 'rgba(226,238,240,0.74)'; ctx.fillRect(0, 0, 160, 80);
    ctx.strokeStyle = 'rgba(120,146,160,0.8)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(24, 30); ctx.lineTo(48, 44); ctx.lineTo(70, 40); ctx.lineTo(92, 54);
    ctx.moveTo(48, 44); ctx.lineTo(40, 64);
    ctx.moveTo(110, 22); ctx.lineTo(118, 42); ctx.lineTo(140, 48);
    ctx.stroke();
  } else {
    // still water: pale streaks of reflected sky
    ctx.strokeStyle = 'rgba(232,240,232,0.45)'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    for (const [x, y, w] of [[30, 30, 14], [44, 36, 8], [112, 28, 16], [124, 34, 9], [68, 56, 10]]) line(ctx, x, y, x + w, y);
    // duckweed drifted into the western bay
    ctx.fillStyle = season === 2 ? '#a59a4a' : '#9cb85a';
    for (let i = 0; i < 26; i++) {
      const a = hash(i, 3, 70) * Math.PI * 2, r = Math.sqrt(hash(i, 4, 70)) * 16;
      ctx.beginPath(); ctx.arc(30 + Math.cos(a) * r * 1.4, 52 + Math.sin(a) * r * 0.7, 1 + hash(i, 5, 70) * 0.8, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  // a fallen log, half sunk off the western bank
  ctx.save(); ctx.translate(26, 40); ctx.rotate(-0.35);
  ctx.fillStyle = '#6e5236'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(-20, -4, 36, 8, 4); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(43,33,24,0.5)'; ctx.lineWidth = 0.8;
  line(ctx, -14, -1, 6, -1); line(ctx, -8, 2, 10, 2);
  ctx.fillStyle = '#c9a674'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(16, 0, 2.6, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(43,33,24,0.5)'; ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.ellipse(16, 0, 1.2, 2, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  // a plank jetty out from the southern bank, on four posts
  const jx = 96, top = 50, foot = 84, jw = 14;
  ctx.fillStyle = 'rgba(30,44,40,0.28)'; ctx.fillRect(jx + 2, top + 3, jw, foot - top);
  ctx.fillStyle = '#a77c4f'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4;
  ctx.fillRect(jx, top, jw, foot - top); ctx.strokeRect(jx, top, jw, foot - top);
  ctx.strokeStyle = 'rgba(43,33,24,0.6)'; ctx.lineWidth = 0.8;
  for (let y = top + 5; y < foot; y += 5) line(ctx, jx, y, jx + jw, y);
  ctx.fillStyle = '#5b4128'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
  for (const [px, py] of [[jx - 1.5, top + 1], [jx + jw + 1.5, top + 1], [jx - 1.5, top + 20], [jx + jw + 1.5, top + 20]]) {
    ctx.beginPath(); ctx.arc(px, py, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // a mossy boulder on the eastern bank
  ctx.fillStyle = '#9a9483'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.ellipse(150, 58, 9, 7, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = season === 3 ? '#eef2f2' : '#7f9450';
  ctx.beginPath(); ctx.ellipse(148, 53.5, 6, 2.6, -0.2, 0, Math.PI * 2); ctx.fill();
  // irises in clumps on the bank: blades, with flowers in spring and summer
  const blade = season === 3 ? '#a59a72' : season === 2 ? '#a08c48' : '#5a7a48';
  for (const [rx, ry, n] of [[60, 16, 5], [136, 14, 4], [124, 70, 4]]) {
    for (let i = 0; i < n; i++) {
      const x = rx + (i - n / 2) * 2.6, h = 10 + hash(rx, i, 62) * 8, lean = (i - n / 2) * 1.6;
      ctx.strokeStyle = blade; ctx.lineWidth = 1.8;
      line(ctx, x, ry, x + lean, ry - h);
      if (season < 2 && i % 2 === 1) {
        ctx.fillStyle = '#7d6bb8';
        ctx.beginPath(); ctx.ellipse(x + lean - 1.6, ry - h - 1, 2, 1.3, -0.5, 0, Math.PI * 2); ctx.ellipse(x + lean + 1.6, ry - h - 1, 2, 1.3, 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(x + lean, ry - h - 0.5, 0.8, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

/**
 * The farmhouse fills tiles (1,1)–(4,3) with its door on (3,3): a half-timbered cottage on a stone
 * footing under a shingled hip roof, two shuttered windows with flower boxes, a lantern by the door.
 */
export function drawHouse(ctx: CanvasRenderingContext2D, season: number) {
  const L = 50, R = 190, eave = 98, sill = 148, foot = 160;
  // shadow cast to the lower right
  ctx.fillStyle = 'rgba(52,40,28,0.2)';
  ctx.beginPath(); ctx.moveTo(R, eave); ctx.lineTo(R + 12, eave + 10); ctx.lineTo(R + 12, foot + 4); ctx.lineTo(L + 10, foot + 4); ctx.lineTo(L, foot); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = C.ink;
  // stone footing
  ctx.fillStyle = '#b3a68c'; ctx.lineWidth = 1.5;
  ctx.fillRect(L - 2, sill, R - L + 4, foot - sill); ctx.strokeRect(L - 2, sill, R - L + 4, foot - sill);
  ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(43,33,24,0.55)';
  line(ctx, L - 2, sill + 6, R + 2, sill + 6);
  for (let x = L + 4, k = 0; x < R; x += 14, k++) {
    line(ctx, x + (k % 2) * 7, sill, x + (k % 2) * 7, sill + 6);
    line(ctx, x + 7 - (k % 2) * 7, sill + 6, x + 7 - (k % 2) * 7, foot);
  }
  // plaster walls and timber frame
  ctx.fillStyle = '#ead9b2'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
  ctx.fillRect(L, eave, R - L, sill - eave); ctx.strokeRect(L, eave, R - L, sill - eave);
  ctx.fillStyle = '#5a3e28';
  const beam = (x: number, y: number, w: number, h: number) => { ctx.fillRect(x, y, w, h); ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h); };
  beam(L, 110, R - L, 4);
  for (const x of [L, 96, 120, R - 4]) beam(x, eave, 4, sill - eave);
  ctx.lineWidth = 3; ctx.strokeStyle = '#5a3e28';
  line(ctx, 98, 112, 118, 146); line(ctx, 98, 146, 118, 112);
  ctx.lineWidth = 1; ctx.strokeStyle = C.ink;
  // windows: glass, mullions, shutters, a box of flowers
  for (const w of WINDOWS) {
    ctx.fillStyle = '#34466b'; ctx.fillRect(w.x, w.y, w.w, w.h);
    ctx.fillStyle = 'rgba(239,227,200,0.35)'; ctx.fillRect(w.x + 2, w.y + 2, 5, 5);
    ctx.lineWidth = 2; ctx.strokeRect(w.x, w.y, w.w, w.h);
    ctx.lineWidth = 1; line(ctx, w.x + w.w / 2, w.y, w.x + w.w / 2, w.y + w.h); line(ctx, w.x, w.y + w.h / 2, w.x + w.w, w.y + w.h / 2);
    ctx.fillStyle = '#5d7393';
    for (const sx of [w.x - 7, w.x + w.w + 1]) {
      ctx.fillRect(sx, w.y - 1, 6, w.h + 2); ctx.strokeRect(sx, w.y - 1, 6, w.h + 2);
      line(ctx, sx + 1, w.y + 5, sx + 5, w.y + 5); line(ctx, sx + 1, w.y + 12, sx + 5, w.y + 12);
    }
    ctx.fillStyle = '#6b4a2e'; ctx.fillRect(w.x - 2, w.y + w.h, w.w + 4, 5); ctx.strokeRect(w.x - 2, w.y + w.h, w.w + 4, 5);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#5f7446'; ctx.beginPath(); ctx.arc(w.x + 2 + i * 5.3, w.y + w.h - 1, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = i % 2 ? '#e9a6a0' : '#ffd36b'; ctx.beginPath(); ctx.arc(w.x + 2 + i * 5.3, w.y + w.h - 2.5, 1.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // door with an arched head, planks, a step and a lantern
  const dx = 128, dw = 24, dtop = 118;
  ctx.fillStyle = '#6b4a2e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(dx, sill); ctx.lineTo(dx, dtop + 8); ctx.arc(dx + dw / 2, dtop + 8, dw / 2, Math.PI, 0); ctx.lineTo(dx + dw, sill); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(20,14,8,0.6)';
  for (const x of [dx + 6, dx + 12, dx + 18]) line(ctx, x, dtop + 2, x, sill);
  ctx.strokeStyle = C.ink; ctx.fillStyle = C.ochre;
  ctx.beginPath(); ctx.arc(dx + 19, 134, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9bea6'; ctx.lineWidth = 1.2;
  ctx.fillRect(dx - 4, sill, dw + 8, 6); ctx.strokeRect(dx - 4, sill, dw + 8, 6);
  ctx.fillStyle = C.ink; ctx.fillRect(156, 118, 1.5, 6);
  ctx.fillStyle = '#ffd36b'; ctx.fillRect(154, 123, 6, 7); ctx.strokeRect(154, 123, 6, 7);
  // eave shadow on the wall
  ctx.fillStyle = 'rgba(43,33,24,0.25)'; ctx.fillRect(L, eave, R - L, 5);
  // chimney behind the ridge
  ctx.fillStyle = '#9a8a74'; ctx.lineWidth = 1.5;
  ctx.fillRect(CHIMNEY.x, CHIMNEY.y, CHIMNEY.w, 26); ctx.strokeRect(CHIMNEY.x, CHIMNEY.y, CHIMNEY.w, 26);
  ctx.lineWidth = 0.8; line(ctx, CHIMNEY.x, CHIMNEY.y + 8, CHIMNEY.x + CHIMNEY.w, CHIMNEY.y + 8);
  line(ctx, CHIMNEY.x + 6, CHIMNEY.y, CHIMNEY.x + 6, CHIMNEY.y + 8);
  ctx.fillStyle = C.ink; ctx.fillRect(CHIMNEY.x - 2, CHIMNEY.y - 3, CHIMNEY.w + 4, 4);
  // hip roof: a trapezoid of shingle rows, ridge on top, overhanging the walls
  const rl = 38, rr = 202, ridgeL = 66, ridgeR = 174, top = 46, bot = 102;
  ctx.fillStyle = C.madder; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(rl, bot); ctx.lineTo(ridgeL, top); ctx.lineTo(ridgeR, top); ctx.lineTo(rr, bot); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(43,33,24,0.55)'; ctx.lineWidth = 1;
  for (let row = 0, y = top + 8; y < bot + 6; y += 8, row++) {
    ctx.fillStyle = row % 2 ? '#a8432f' : '#93372a';
    ctx.fillRect(rl, y - 8, rr - rl, 8);
    ctx.beginPath();
    for (let x = rl + (row % 2) * 5; x < rr; x += 10) { ctx.moveTo(x + 10, y); ctx.arc(x + 5, y, 5, 0, Math.PI); }
    ctx.stroke();
  }
  // light falls on the left of the roof
  ctx.fillStyle = 'rgba(255,240,200,0.12)';
  ctx.beginPath(); ctx.moveTo(rl, bot); ctx.lineTo(ridgeL, top); ctx.lineTo(ridgeL + 30, top); ctx.lineTo(rl + 40, bot); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(rl, bot); ctx.lineTo(ridgeL, top); ctx.lineTo(ridgeR, top); ctx.lineTo(rr, bot); ctx.closePath(); ctx.stroke();
  if (season === 3) {
    // winter: snow lies on the upper roof and along the ridge
    ctx.save();
    ctx.beginPath(); ctx.moveTo(rl, bot); ctx.lineTo(ridgeL, top); ctx.lineTo(ridgeR, top); ctx.lineTo(rr, bot); ctx.closePath(); ctx.clip();
    ctx.fillStyle = '#fbf6ea'; ctx.strokeStyle = 'rgba(43,33,24,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(rl, top);
    for (let x = rl; x <= rr; x += 12) ctx.quadraticCurveTo(x + 6, top + 26 + hash(x, 0, 70) * 8, x + 12, top + 20);
    ctx.lineTo(rr, top); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.lineWidth = 4; ctx.strokeStyle = C.ink; line(ctx, ridgeL, top, ridgeR, top);
}

/**
 * The shipping chest: planked, iron-cornered, its lid propped ajar on a stick, with a slate on a
 * post that reads SHIP so the eye finds it from anywhere on the farm.
 */
export function drawBin(ctx: CanvasRenderingContext2D, px: number, py: number) {
  const L = px + 3, R = px + 31, top = py + 17, bot = py + 36;
  if (!cutting.on) {
    ctx.fillStyle = 'rgba(52,40,28,0.2)';
    ctx.beginPath(); ctx.ellipse(px + 20, bot + 1, 19, 4, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = C.ink;
  // body: three planks
  ctx.lineWidth = 1.6;
  ctx.fillStyle = '#9a7246'; ctx.fillRect(L, top, R - L, bot - top); ctx.strokeRect(L, top, R - L, bot - top);
  ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(43,33,24,0.6)';
  for (const y of [top + 6.5, top + 13]) line(ctx, L, y, R, y);
  ctx.fillStyle = 'rgba(30,24,14,0.18)'; ctx.fillRect(R - 6, top, 6, bot - top);
  // iron corners and a hasp
  ctx.fillStyle = '#4a4440'; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8;
  for (const [x, y] of [[L, top], [R - 5, top], [L, bot - 5], [R - 5, bot - 5]]) { ctx.fillRect(x, y, 5, 5); ctx.strokeRect(x, y, 5, 5); }
  ctx.fillStyle = C.ochre; ctx.fillRect((L + R) / 2 - 2, top + 1, 4, 6); ctx.strokeRect((L + R) / 2 - 2, top + 1, 4, 6);
  // the lid, tipped back on a prop stick, the dark inside showing
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.moveTo(L, top); ctx.lineTo(L + 2, top - 5); ctx.lineTo(R - 2, top - 5); ctx.lineTo(R, top); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7a5634'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(L - 1, top - 4); ctx.lineTo(L + 3, top - 12); ctx.lineTo(R - 3, top - 12); ctx.lineTo(R + 1, top - 4); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.lineWidth = 0.8; line(ctx, L + 1, top - 8, R - 1, top - 8);
  ctx.strokeStyle = '#6b4a2e'; ctx.lineWidth = 1.5; line(ctx, R - 6, top, R - 5, top - 5);
  // something golden glimpsed inside
  ctx.fillStyle = '#ffd36b'; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.arc(L + 8, top - 2, 2, Math.PI, 0); ctx.fill(); ctx.stroke();
  // signpost with a slate
  const sx = px + 35;
  ctx.fillStyle = '#6b4a2e'; ctx.fillRect(sx, py + 8, 2.5, bot - py - 8); ctx.strokeRect(sx, py + 8, 2.5, bot - py - 8);
  ctx.fillStyle = '#3d3a38'; ctx.lineWidth = 1.2;
  ctx.fillRect(sx - 12, py + 1, 20, 11); ctx.strokeRect(sx - 12, py + 1, 20, 11);
  ctx.fillStyle = '#efe3c8'; ctx.font = '8px "IM Fell English SC", serif'; ctx.textAlign = 'center';
  ctx.fillText('SHIP', sx - 2, py + 9.5);
}

/** A slatted compost bay heaped with dark, steaming tilth, scraps on top and a fork leaning on it. */
export function drawCompost(ctx: CanvasRenderingContext2D, px: number, py: number) {
  const L = px + 5, R = px + 35, top = py + 16, bot = py + 36;
  if (!cutting.on) {
    ctx.fillStyle = 'rgba(52,40,28,0.2)';
    ctx.beginPath(); ctx.ellipse(px + 23, bot + 1, 18, 4, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = C.ink;
  // the back boards show above the heap
  ctx.fillStyle = '#7a5634'; ctx.lineWidth = 1.4;
  ctx.fillRect(L + 2, top - 6, R - L - 4, 8); ctx.strokeRect(L + 2, top - 6, R - L - 4, 8);
  // the heap: a dark mound with lumps
  ctx.fillStyle = '#4a3624';
  ctx.beginPath(); ctx.moveTo(L, top + 4);
  ctx.quadraticCurveTo(L + 4, top - 8, px + 14, top - 6); ctx.quadraticCurveTo(px + 20, top - 12, px + 27, top - 6);
  ctx.quadraticCurveTo(R - 2, top - 7, R, top + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
  // scraps on the heap: a peel, a leaf, a shell
  ctx.lineWidth = 0.8;
  ctx.fillStyle = C.ochre; ctx.beginPath(); ctx.ellipse(px + 13, top - 3, 3, 1.4, 0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#6f8350'; ctx.beginPath(); ctx.ellipse(px + 24, top - 6, 3.2, 1.5, -0.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#efe3c8'; ctx.beginPath(); ctx.arc(px + 30, top - 1, 1.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#9c3b2a'; ctx.beginPath(); ctx.arc(px + 19, top - 1, 1.5, 0, Math.PI * 2); ctx.fill();
  // front slats with gaps, corner posts
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 3; i++) {
    const y = top + 1 + i * 7;
    ctx.fillStyle = i % 2 ? '#8a6a46' : '#9a7246';
    ctx.fillRect(L, y, R - L, 5); ctx.strokeRect(L, y, R - L, 5);
  }
  ctx.fillStyle = '#5a3e28';
  for (const x of [L - 1, R - 3]) { ctx.fillRect(x, top - 2, 4, bot - top + 2); ctx.strokeRect(x, top - 2, 4, bot - top + 2); }
  // a pitchfork leaning on the right
  ctx.strokeStyle = '#6b4a2e'; ctx.lineWidth = 2; line(ctx, R + 3, bot, R - 4, top - 14);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
  for (const d of [-2, 0, 2]) line(ctx, R - 4 + d, top - 14, R - 5 + d * 1.2, top - 21);
  line(ctx, R - 7, top - 14, R - 1, top - 14);
}

/** A stone well under a little shingled roof, with a windlass, rope and a bucket on the rim. */
export function drawWell(ctx: CanvasRenderingContext2D, px: number, py: number) {
  const cx = px + 20, rim = py + 22, bot = py + 36;
  if (!cutting.on) {
    ctx.fillStyle = 'rgba(52,40,28,0.2)';
    ctx.beginPath(); ctx.ellipse(cx + 4, bot + 1, 17, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = C.ink;
  // the stone drum: front face with courses of staggered stones
  ctx.fillStyle = '#b5ab98'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(cx - 14, rim); ctx.lineTo(cx - 14, bot - 3);
  ctx.ellipse(cx, bot - 3, 14, 4, 0, Math.PI, 0, true); ctx.lineTo(cx + 14, rim); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(43,33,24,0.5)'; ctx.lineWidth = 0.8;
  for (let r = 0; r < 3; r++) {
    const y = rim + 4 + r * 4.5;
    ctx.beginPath(); ctx.ellipse(cx, y, 14, 4, 0, 0, Math.PI); ctx.stroke();
    for (let k = 0; k < 4; k++) { const x = cx - 11 + k * 7 + (r % 2) * 3.5; line(ctx, x, y + 3, x, y + 7); }
  }
  ctx.fillStyle = 'rgba(30,24,14,0.2)'; ctx.fillRect(cx + 6, rim, 10, 20);
  ctx.restore();
  // rim and dark water
  ctx.fillStyle = '#c9bea6'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.ellipse(cx, rim, 14, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2c3a52'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(cx, rim, 10, 3.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // posts, windlass and crank
  ctx.fillStyle = '#6b4a2e';
  for (const x of [cx - 15, cx + 12]) { ctx.fillRect(x, py - 2, 3, rim - py + 3); ctx.strokeRect(x, py - 2, 3, rim - py + 3); }
  ctx.fillStyle = '#8a6a46'; ctx.fillRect(cx - 12, py + 5, 24, 4); ctx.strokeRect(cx - 12, py + 5, 24, 4);
  ctx.lineWidth = 1.4; line(ctx, cx + 15, py + 7, cx + 19, py + 7); line(ctx, cx + 19, py + 7, cx + 19, py + 12);
  // rope down to a bucket hanging just above the water
  ctx.strokeStyle = '#8a7350'; ctx.lineWidth = 1.2; line(ctx, cx - 2, py + 9, cx - 2, rim - 5);
  ctx.strokeStyle = C.ink; ctx.fillStyle = '#9a7246'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx - 6, rim - 6); ctx.lineTo(cx + 2, rim - 6); ctx.lineTo(cx + 1, rim - 1); ctx.lineTo(cx - 5, rim - 1); ctx.closePath(); ctx.fill(); ctx.stroke();
  line(ctx, cx - 6, rim - 4, cx + 2, rim - 4);
  // a little gable roof of shingles
  ctx.fillStyle = C.madder; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(cx - 20, py + 2); ctx.lineTo(cx, py - 12); ctx.lineTo(cx + 20, py + 2); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(43,33,24,0.5)'; ctx.lineWidth = 0.8;
  for (const y of [-7, -3, 1]) line(ctx, cx - 20, py + y, cx + 20, py + y);
  ctx.fillStyle = 'rgba(30,24,14,0.22)';
  ctx.beginPath(); ctx.moveTo(cx, py - 12); ctx.lineTo(cx + 20, py + 2); ctx.lineTo(cx, py + 2); ctx.closePath(); ctx.fill();
  ctx.restore();
}
