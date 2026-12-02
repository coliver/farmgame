// Canvas renderer: woodcut / almanac look, everything drawn procedurally.
import { ACT_MS, CROPS, LAND, type ActKind, type CropId, type Family, type FixtureId, type LandId, type WorkId } from './data';
import { drawFestival, drawPennants, drawWorkLights, drawWorkStill, drawWorks, gateAt, paintWork } from './works';
import { CHIMNEY, POND, WINDOWS, drawAir, drawDawn, drawAirElsewhere, pondPath, drawLights, drawWorld, drawWorldElsewhere, wind, type Ambience, type Season } from './ambient';
import { drawOrchardFruit, drawRuin } from './landmarks';
import { drawCottage, drawFountain, drawSign, drawStore, drawTownLights } from './town';
import {
  EAST_POND, FIELD, H, LANE_Y, SCREENS, W, facingTile, playerTile, screenAt, sunUp, STORE, type Screen, feastShowing, fixtureAt, isDormant, landAt, plotAt,
  type Cue, type Dir, type Game, type Growing, type Tile,
} from './game';
import { DEFAULT_LOOK, colorOf, type Look } from './farmer';
import { drawGrade, drawShadows, lampsAt, sunAt, type Caster } from './light';
export { ACT_MS, type ActKind };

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

/** The background is static, so it is painted once per render scale, season and cleared land, and reused. */
interface Plate { ground: HTMLCanvasElement; props: HTMLCanvasElement; casters: Caster[]; scale: number; season: number; built: string }
const plates = new Map<string, Plate>();
/**
 * Each screen in view keeps its own shadow layer, so the layer is repainted only when its shadows
 * move (see drawShadows), not every frame for every screen. Layers of screens out of view are dropped.
 */
const shadowLayers = new Map<string, HTMLCanvasElement>();
const shadowsSeen = new Set<string>();
function shadowLayer(id: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  shadowsSeen.add(id);
  let l = shadowLayers.get(id);
  if (!l) { l = document.createElement('canvas'); shadowLayers.set(id, l); }
  return l;
}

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

/**
 * The static plate, in two sheets: the ground, and what stands on it (house, trees, well...).
 * The sun's shadows fall between the two, and `casters` says what throws them.
 */
function buildBackground(scale: number, season: number, land: readonly LandId[], works: Game['works'], screen: Screen) {
  const pal = SEASON_PAL[season];
  const farm = screen.id === 'farm';
  const farmish = screen.region === 'farm';
  const wx = screen.sx * W, wy = screen.sy * H;
  /** The wild meadows that lie on this screen. */
  const here = Object.values(LAND).filter(l => Math.floor(l.x0 / W) === screen.sx && Math.floor(l.y0 / H) === screen.sy);
  const ground = (x: number, y: number): Tile => {
    const t = screen.tiles[y * W + x];
    return farmish && t === 'brush' && land.includes(landAt(x + wx, y + wy)!) ? 'field' : t;
  };
  const c = document.createElement('canvas');
  c.width = CW * scale; c.height = CH * scale;
  let ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = C.parchment; ctx.fillRect(0, 0, CW, CH);

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = ground(x, y);
    const px = x * TILE, py = y * TILE;
    if (t === 'grass' || t === 'brush' || t === 'tree' || t === 'house' || t === 'door' || t === 'pond' || t === 'bin' || t === 'compost' || t === 'well'
      || t === 'sign' || t === 'cottage' || t === 'fountain' || t === 'orchard' || t === 'ruin') {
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
    } else if (t === 'store' || t === 'storeDoor') {
      ctx.fillStyle = C.path; ctx.fillRect(px, py, TILE, TILE);
    } else if (t === 'path') {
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
    }
  }

  // Winter's snow, laid once all the ground is down: drawn tile by tile with the ground, each tile
  // would cut off the drifts of the ones before it. It keeps to the ground it falls on.
  if (season === 3) {
    const drifts = (kind: Tile, alpha: number, each: (x: number, y: number, k: number) => [number, number, number, number]) => {
      const tiles: [number, number][] = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ground(x, y) === kind) tiles.push([x, y]);
      if (!tiles.length) return;
      ctx.save();
      ctx.beginPath();
      for (const [x, y] of tiles) ctx.rect(x * TILE, y * TILE, TILE, TILE);
      ctx.clip();
      ctx.fillStyle = `rgba(244,246,250,${alpha})`;
      for (const [x, y] of tiles) for (let k = 0; k < 4; k++) {
        const [ex, ey, rx, ry] = each(x, y, k);
        ctx.beginPath(); ctx.ellipse(x * TILE + ex, y * TILE + ey, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    };
    // the lane keeps its ruts, but snow lies everywhere else on it
    drifts('path', 0.75, (x, y, k) => [hash(x, y, k + 190) * 40, hash(x, y, k + 195) * 40, 10 + hash(x, y, k + 200) * 8, 4 + hash(x, y, k + 205) * 3]);
    // the bare field, drifted in soft overlapping banks
    drifts('field', 0.82, (x, y, k) => [hash(x, y, k + 140) * 40, hash(x, y, k + 150) * 40, 12 + hash(x, y, k + 160) * 10, 6 + hash(x, y, k + 170) * 5]);
  }

  if (screen.id !== 'road' && screen.tiles.some((t, i) => t === 'path' && i >= LANE_Y * W && i < (LANE_Y + 1) * W)) { // the road is a winding trail, not the straight lane
    // the lane: worn wheel ruts, and grass nibbling at its edges so it reads as trodden, not ruled
    const laneTiles = Array.from({ length: W }, (_, x) => x).filter(x => screen.tiles[LANE_Y * W + x] === 'path');
    const ly0 = LANE_Y * TILE, ly1 = (LANE_Y + 1) * TILE;
    const lx0 = Math.min(...laneTiles) * TILE, lx1 = (Math.max(...laneTiles) + 1) * TILE;
    ctx.strokeStyle = 'rgba(140,110,70,0.3)'; ctx.lineWidth = 2;
    for (const ry of [ly0 + 14, ly0 + 27]) {
      ctx.beginPath(); ctx.moveTo(lx0, ry);
      for (let x = lx0; x <= lx1; x += 20) ctx.lineTo(x, ry + (hash(x, ry, 70) - 0.5) * 2);
      ctx.stroke();
    }
    ctx.fillStyle = pal.grass; ctx.strokeStyle = pal.ink; ctx.lineWidth = 1;
    for (const [edge, dir] of [[ly0, 1], [ly1, -1]] as const) {
      ctx.beginPath(); ctx.moveTo(lx0, edge);
      for (let x = lx0; x <= lx1; x += 8) ctx.lineTo(x, edge + dir * (1 + hash(x, edge, 71) * 4));
      ctx.lineTo(lx1, edge); ctx.closePath(); ctx.fill();
      for (let x = lx0 + 6; x < lx1; x += 11 + hash(x, edge, 72) * 14) {
        const gy = edge + dir * 3;
        line(ctx, x, gy, x - 2, gy - dir * 4); line(ctx, x, gy, x + 2, gy - dir * 5);
      }
    }

  }

  // the field's edge: a faint rule softened by grass leaning in over it, taking in any meadow cleared beside it
  if (farm) {
    const x0 = land.includes('west') ? LAND.west.x0 : FIELD.x0, x1 = land.includes('east') ? LAND.east.x1 : FIELD.x1;
    drawFieldRule(ctx, pal, x0 * TILE, FIELD.y0 * TILE, (x1 - x0 + 1) * TILE, (FIELD.y1 - FIELD.y0 + 1) * TILE);
  }
  // and round each large meadow once it is cleared
  for (const l of here) if (l.richness && land.includes(l.id)) {
    drawFieldRule(ctx, pal, (l.x0 - wx) * TILE, (l.y0 - wy) * TILE, (l.x1 - l.x0 + 1) * TILE, (l.y1 - l.y0 + 1) * TILE);
  }

  if (farm) drawPondBed(ctx, season);
  if (screen.id === 'farmE') { // the east screen's pond is the home pond's bed, moved over to its own tiles
    ctx.save(); ctx.translate((EAST_POND.x0 - 14) * TILE, (EAST_POND.y0 - 1) * TILE);
    drawPondBed(ctx, season, true);
    ctx.restore();
  }
  const props = document.createElement('canvas');
  props.width = c.width; props.height = c.height;
  ctx = props.getContext('2d')!;
  ctx.scale(scale, scale);
  const casters: Caster[] = [];
  if (farm) {
    casters.push({ kind: 'box', x0: 44, x1: 196, y: 160, depth: 50, h: 70 });
    drawHouse(ctx, season);
  } else if (screen.id === 'town') {
    drawStore(ctx);
    casters.push({ kind: 'box', x0: STORE.x0 * TILE, x1: (STORE.x1 + 1) * TILE, y: (STORE.y1 + 1) * TILE - 4, depth: 90, h: 80 });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (screen.tiles[y * W + x] !== 'cottage' || screen.tiles[y * W + x - 1] === 'cottage' || screen.tiles[(y - 1) * W + x] === 'cottage') continue;
      drawCottage(ctx, x * TILE, y * TILE, x + y);
      casters.push({ kind: 'box', x0: x * TILE + 4, x1: (x + 3) * TILE - 4, y: (y + 2) * TILE - 4, depth: 46, h: 46 });
    }
  }
  for (const l of here) if (!land.includes(l.id)) {
    ctx.save(); ctx.translate(-wx * TILE, -wy * TILE);
    drawThicket(ctx, l.id, season);
    ctx.restore();
  }
  // A ring of the neighbours' trees too, drawn as they draw them, so canopies run on over the
  // edge between two screens instead of being cut off on both sides of it.
  for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) {
    const inside = x >= 0 && y >= 0 && x < W && y < H;
    const n = inside ? null : neighbourTree(screen, x, y, works);
    if (n) {
      drawTree(ctx, x * TILE, y * TILE, n.x, n.y, pal.leaves, season);
      const c = treeCaster(n.x, n.y);
      if (c.kind === 'round') casters.push({ ...c, x: c.x + (x - n.x) * TILE, y: c.y + (y - n.y) * TILE });
    }
    if (!inside) continue;
    const t = ground(x, y);
    if (t === 'tree' && !gateAt(works, x, y)) {
      drawTree(ctx, x * TILE, y * TILE, x, y, pal.leaves, season);
      casters.push(treeCaster(x, y));
    }
    if (t === 'orchard') {
      drawTree(ctx, x * TILE, y * TILE, x, y, pal.leaves, season, true);
      casters.push(treeCaster(x, y, true));
    }
    if (t === 'ruin' && screen.tiles[y * W + x - 1] !== 'ruin' && screen.tiles[(y - 1) * W + x] !== 'ruin') {
      drawRuin(ctx, x * TILE, y * TILE, season);
      casters.push({ kind: 'box', x0: x * TILE + 6, x1: (x + 3) * TILE - 6, y: (y + 1) * TILE + 6, depth: 16, h: 30 });
    }
    if (t === 'sign') {
      if (screen.id === 'road') drawSign(ctx, x * TILE, y * TILE, 'Farm', 'Town');
      else drawSign(ctx, x * TILE, y * TILE, 'Farm', 'Store');
      casters.push({ kind: 'round', x: x * TILE + TILE / 2, y: y * TILE + TILE - 4, r: 6, h: 30 });
    }
    if (t === 'bin') drawBin(ctx, x * TILE, y * TILE);
    if (t === 'compost') drawCompost(ctx, x * TILE, y * TILE);
    if (t === 'well') drawWell(ctx, x * TILE, y * TILE);
    if (t === 'bin' || t === 'compost' || t === 'well') {
      casters.push({ kind: 'round', x: x * TILE + TILE / 2, y: y * TILE + TILE - 4, r: 13, h: t === 'well' ? 34 : 18 });
    }
  }
  if (farm) drawWorkStill(ctx, works, season);
  return { ground: c, props, casters };
}

/**
 * The tree, if any, on the tile at `x, y` in a screen's own coordinates when that tile lies just
 * past its edge: in the screen next door, or the woods where there is none. Returns the tile in
 * that screen's coordinates, which is what its tree's shape hangs on.
 */
function neighbourTree(screen: Screen, x: number, y: number, works: Game['works']) {
  const wx = screen.sx * W + x, wy = screen.sy * H + y;
  const next = screenAt(wx, wy);
  const lx = ((wx % W) + W) % W, ly = ((wy % H) + H) % H;
  const tree = !next || (next.tiles[ly * W + lx] === 'tree' && !(next.id === 'farm' && gateAt(works, lx, ly)));
  return tree ? { x: lx, y: ly } : null;
}

/** Circles as one path, for a canopy that fills and clips as a single shape. */
function blobPath(ctx: CanvasRenderingContext2D, blobs: number[][], grow = 0) {
  ctx.beginPath();
  for (const [x, y, r] of blobs) { ctx.moveTo(x + r + grow, y); ctx.arc(x, y, r + grow, 0, Math.PI * 2); }
}

/** The faint rule round a field, softened by grass leaning in over its top and bottom edges. */
function drawFieldRule(ctx: CanvasRenderingContext2D, pal: typeof SEASON_PAL[number], fx: number, fy: number, fw: number, fh: number) {
  ctx.strokeStyle = 'rgba(43,33,24,0.3)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(fx - 2, fy - 2, fw + 4, fh + 4, 10); ctx.stroke();
  ctx.fillStyle = pal.grass; ctx.strokeStyle = pal.ink; ctx.lineWidth = 1;
  for (const [edge, dir] of [[fy - 2, 1], [fy + fh + 2, -1]] as const) {
    ctx.beginPath(); ctx.moveTo(fx + 8, edge);
    for (let x = fx + 8; x <= fx + fw - 8; x += 7) ctx.lineTo(x, edge + dir * (1 + hash(x, edge, 73) * 4));
    ctx.lineTo(fx + fw - 8, edge); ctx.closePath(); ctx.fill();
    for (let x = fx + 10; x < fx + fw - 10; x += 9 + hash(x, edge, 74) * 16) {
      const gy = edge + dir * 3;
      line(ctx, x, gy, x - 2, gy - dir * 5); line(ctx, x, gy, x + 2, gy - dir * 6);
    }
  }
}

/** Where the wild meadows' own trees stand, among the bramble. They go when the land is cleared. */
const THICKET_TREES: Record<LandId, [number, number][]> = {
  west: [[1, 8], [2, 10]], east: [[17, 7], [18, 10]],
  farEast: [[26, 7], [30, 6], [31, 10], [27, 11]], south: [[8, 17], [13, 16], [10, 20], [14, 21]], corner: [[26, 17], [31, 16], [28, 20], [32, 19]],
};
const BRAMBLE = [
  { leaf: ['#5f7446', '#6f8350'], fruit: ['#fbf6ea', '#f0b8c0'], blossom: true },
  { leaf: ['#4f6a36', '#5d7a3e'], fruit: ['#9c3b2a', '#3a2238'], blossom: false },
  { leaf: ['#7a6a34', '#8b5a2a', '#6f7040'], fruit: ['#3a2238', '#5a2a48'], blossom: false },
  { leaf: [] as string[], fruit: [] as string[], blossom: false },
];

/**
 * A wild meadow not yet cleared: mounds of bramble with arching canes, tall grass between, a tree or
 * two, and the season's blossom or berries. Clumps are laid in rows so the lower ones overlap the
 * upper, and spill a little past the ground's edge so it reads as a thicket, not a block.
 */
function drawThicket(ctx: CanvasRenderingContext2D, id: LandId, season: number) {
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
function drawBramble(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, n: number, pal: typeof BRAMBLE[number], season: number) {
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

/** A tree's foot, crown and height, matching how `drawTree` places it. */
function treeCaster(tx: number, ty: number, orchard = false): Caster {
  const { s, dx, dy, pine } = treeShape(tx, ty, orchard);
  return { kind: 'round', x: tx * TILE + TILE / 2 + dx, y: ty * TILE + TILE - 3 + dy, r: (pine ? 11 : 15) * s, h: (pine ? 48 : 40) * s };
}

/** How tall each placed thing stands, for its shadow. */
const FIXTURE_H: Partial<Record<FixtureId, number>> = {
  stones: 0, flowerbed: 8, fence: 16, sprinkler: 10, bench: 14, chest: 14, skep: 18, sundial: 18, birdbath: 20,
  scarecrow: 36, lantern: 36, weathervane: 42,
};

/**
 * A tree on its tile: a broadleaf with a lumpy, shaded crown, or now and then a pine. Size, lean and
 * shape come from the tile, so the woods are varied but the same every visit. Broadleaves go bare
 * in winter; pines stay green under snow.
 */
function drawTree(ctx: CanvasRenderingContext2D, px: number, py: number, tx: number, ty: number, leaves: string[], season: number, orchard = false) {
  const { s, dx, dy, pine } = treeShape(tx, ty, orchard);
  const cx = px + TILE / 2 + dx, base = py + TILE - 3 + dy;
  ctx.fillStyle = 'rgba(52,40,28,0.2)';
  ctx.beginPath(); ctx.ellipse(cx + 4, base, 15 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill();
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
  if (season === 2 && hash(tx, ty, 50) < 0.5) {
    // a few fallen leaves at the foot
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = leaves[i % leaves.length];
      ctx.beginPath(); ctx.ellipse(cx - 10 + hash(tx, ty, 51 + i) * 20, base - 1 + hash(tx, ty, 54 + i) * 3, 2, 1, i, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** The pond: a muddy bank, deeper water in the middle, reeds, stones and lily pads. */
/** The pond's bed. `still` is a pond that is never animated, so its winter ice is painted in the bed itself. */
function drawPondBed(ctx: CanvasRenderingContext2D, season: number, still = false) {
  ctx.save();
  pondPath(ctx, -5); ctx.fillStyle = C.ink; ctx.fill();
  pondPath(ctx, -3.5); ctx.fillStyle = '#a8946a'; ctx.fill();
  pondPath(ctx); ctx.fillStyle = C.ink; ctx.fill();
  pondPath(ctx, 1); ctx.fillStyle = '#6f86a3'; ctx.fill();
  pondPath(ctx, 12); ctx.fillStyle = C.pond; ctx.fill();
  pondPath(ctx, 24); ctx.fillStyle = '#4e6383'; ctx.fill();
  if (still && season === 3) { // skinned over with ice, scored with a few cracks, as the home pond is
    pondPath(ctx, 1); ctx.clip();
    ctx.fillStyle = 'rgba(226,236,245,0.72)'; ctx.fillRect(POND.x, POND.y, POND.w, POND.h);
    ctx.strokeStyle = 'rgba(52,70,107,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(POND.x + 30, POND.y + 10); ctx.lineTo(POND.x + 52, POND.y + 34); ctx.lineTo(POND.x + 44, POND.y + 60);
    ctx.moveTo(POND.x + 52, POND.y + 34); ctx.lineTo(POND.x + 90, POND.y + 42); ctx.lineTo(POND.x + 120, POND.y + 30);
    ctx.stroke();
  }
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

/**
 * The farmhouse fills tiles (1,1)–(4,3) with its door on (3,3): a half-timbered cottage on a stone
 * footing under a shingled hip roof, two shuttered windows with flower boxes, a lantern by the door.
 */
function drawHouse(ctx: CanvasRenderingContext2D, season: number) {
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
function drawBin(ctx: CanvasRenderingContext2D, px: number, py: number) {
  const L = px + 3, R = px + 31, top = py + 17, bot = py + 36;
  ctx.fillStyle = 'rgba(52,40,28,0.2)';
  ctx.beginPath(); ctx.ellipse(px + 20, bot + 1, 19, 4, 0, 0, Math.PI * 2); ctx.fill();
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
function drawCompost(ctx: CanvasRenderingContext2D, px: number, py: number) {
  const L = px + 5, R = px + 35, top = py + 16, bot = py + 36;
  ctx.fillStyle = 'rgba(52,40,28,0.2)';
  ctx.beginPath(); ctx.ellipse(px + 23, bot + 1, 18, 4, 0, 0, Math.PI * 2); ctx.fill();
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
function drawWell(ctx: CanvasRenderingContext2D, px: number, py: number) {
  const cx = px + 20, rim = py + 22, bot = py + 36;
  ctx.fillStyle = 'rgba(52,40,28,0.2)';
  ctx.beginPath(); ctx.ellipse(cx + 4, bot + 1, 17, 4.5, 0, 0, Math.PI * 2); ctx.fill();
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

// ---------------------------------------------------------------- dynamic layer

/** A crop out of season sleeps: drawn faded under a bed of straw, with a moon to say it waits. */
function drawCrop(ctx: CanvasRenderingContext2D, px: number, py: number, g: Growing, t: number, asleep = false, calm = false) {
  const def = CROPS[g.seed.crop];
  const prog = g.ripe ? 1 : g.age / g.target;
  const cx = px + TILE / 2, base = py + TILE - 8;
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
  if (prog === 0) {
    ctx.fillStyle = '#4a3624';
    ctx.beginPath(); ctx.ellipse(cx, base - 2, 5, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    return;
  }
  if (g.seed.edition !== 'none') {
    // a special seed shows as a ring of colour in the earth round its stem
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = EDITION_INK[g.seed.edition]; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(cx, base, 11, 4, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  const s = 0.5 + 0.7 * prog;
  const sway = asleep ? 0 : wind(px, t) * (g.ripe ? 0.09 : 0.06) + (g.ripe ? Math.sin(t / 500 + px) * 0.02 : 0);
  ctx.save();
  if (asleep) ctx.globalAlpha = 0.5;
  ctx.translate(cx, base);
  ctx.rotate(sway);
  ctx.scale(s, s);
  drawPlant(ctx, def.family, def.id, def.color, g.ripe);
  ctx.restore();
  if (asleep) {
    // straw mulch tucked round the stem
    ctx.save();
    ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    for (let k = 0; k < 7; k++) {
      const a = (k / 6 - 0.5) * 2.4, r = 6 + (k % 3) * 2;
      line(ctx, cx + Math.sin(a) * 2, base - 1, cx + Math.sin(a) * r, base + 1 - Math.cos(a) * 3);
    }
    ctx.restore();
  }
  // Ripe crops catch the light now and then, each on its own beat, rather than all wearing a badge.
  if (g.ripe && !asleep) {
    const beat = 2600 + hash(px, py, 7) * 1800;
    const q = calm ? 0.5 : ((t + hash(px, py, 8) * beat) % beat) / 420;
    if (q < 1) {
      const a = Math.sin(q * Math.PI);
      const gx = cx + 7 - hash(px, py, 9) * 14, gy = base - 14 * s - hash(px, py, 10) * 6;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.moveTo(gx, gy - 6 * a); ctx.lineTo(gx + 1.3, gy - 1.3); ctx.lineTo(gx + 6 * a, gy); ctx.lineTo(gx + 1.3, gy + 1.3);
      ctx.lineTo(gx, gy + 6 * a); ctx.lineTo(gx - 1.3, gy + 1.3); ctx.lineTo(gx - 6 * a, gy); ctx.lineTo(gx - 1.3, gy - 1.3);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

/** The faced plot tells everything: its soil's richness, its seed's edition, and a sleeping crop's moon. */
function drawPlotDetail(ctx: CanvasRenderingContext2D, px: number, py: number, richness: number, g: Growing | null, asleep: boolean) {
  if (richness > 0) inkedGlyph(ctx, richness === 2 ? '★★' : '★', px + 4, py + TILE - 4, 11, richness === 2 ? '#ffd36b' : '#f2f2f2', 'left');
  if (!g) return;
  if (asleep) inkedGlyph(ctx, '☾', px + 8, py + 13, 12, '#dfe6f2', 'center');
  if (g.seed.edition !== 'none') {
    ctx.fillStyle = EDITION_INK[g.seed.edition];
    ctx.beginPath(); ctx.arc(px + TILE - 7, py + 7, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.stroke();
  }
}

const EDITION_INK = { gold: C.ochre, twin: C.indigo, iridium: '#7b4f8f', perennial: C.sage } as const;

/** Which sides of a tilled plot run on into another tilled plot. */
interface Joins { l: boolean; r: boolean; u: boolean; d: boolean }

/** A plot's soil shape: it reaches across joined sides and rounds only its open corners. */
function soilPath(ctx: CanvasRenderingContext2D, px: number, py: number, n: Joins, over = 0) {
  const x0 = px + (n.l ? -over : 2), x1 = px + TILE - (n.r ? -over : 2);
  const y0 = py + (n.u ? -over : 2), y1 = py + TILE - (n.d ? -over : 2);
  const r = (a: boolean, b: boolean) => (a || b ? 0 : 6);
  ctx.beginPath(); ctx.roundRect(x0, y0, x1 - x0, y1 - y0, [r(n.l, n.u), r(n.r, n.u), r(n.r, n.d), r(n.l, n.d)]);
}

/** Soil richness shows in the earth itself: darker, with flecks of compost worked in. */
const SOIL = ['#8a6a46', '#76573a', '#5f452e'];
const SOIL_WET = ['#5b4330', '#4d3828', '#3f2d20'];

/**
 * A tilled bed. Neighbouring plots join into one bed whose furrows run straight across, ridged
 * (lit on top, shadowed below) with a few clods. Water soaks in as `wet` rises from 0 to 1,
 * darkening the earth and leaving a glint or two.
 */
function drawSoil(ctx: CanvasRenderingContext2D, px: number, py: number, x: number, y: number, wet: number, rich: number, n: Joins, snowy = false) {
  soilPath(ctx, px, py, n);
  ctx.fillStyle = SOIL[rich]; ctx.fill();
  if (wet > 0) {
    ctx.save(); ctx.globalAlpha *= wet;
    ctx.fillStyle = SOIL_WET[rich]; ctx.fill();
    ctx.restore();
  }
  ctx.save(); ctx.clip();
  ctx.lineWidth = 1.6;
  const x0 = px + (n.l ? 0 : 3), x1 = px + TILE - (n.r ? 0 : 3);
  for (let k = 0; k < 4; k++) {
    // a furrow's line belongs to its row, so it runs on unbroken from plot to plot
    const ry = py + 9 + k * 8 + (hash(0, y, k + 80) - 0.5) * 1.5;
    ctx.strokeStyle = wet > 0.5 ? 'rgba(150,120,90,0.3)' : 'rgba(180,140,100,0.38)';
    line(ctx, x0, ry - 1, x1, ry - 1);
    ctx.strokeStyle = 'rgba(30,20,12,0.5)';
    line(ctx, x0, ry + 1.5, x1, ry + 1.5);
  }
  ctx.fillStyle = 'rgba(30,20,12,0.45)';
  for (let k = 0; k < 3; k++) {
    ctx.beginPath(); ctx.ellipse(px + 6 + hash(x, y, k + 90) * 28, py + 6 + hash(x, y, k + 93) * 28, 1.8, 1.2, 0, 0, Math.PI * 2); ctx.fill();
  }
  // compost worked into rich soil: pale flecks of straw and leaf
  for (let k = 0; k < rich * 4; k++) {
    ctx.fillStyle = k % 2 ? 'rgba(214,180,100,0.55)' : 'rgba(120,140,70,0.5)';
    ctx.fillRect(px + 4 + hash(x, y, k + 110) * 30, py + 5 + hash(x, y, k + 120) * 30, 2.2, 1.2);
  }
  if (snowy) {
    // snow settles along the ridges and in a few soft drifts
    ctx.strokeStyle = 'rgba(244,246,250,0.75)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const ry = py + 8 + k * 8 + (hash(0, y, k + 80) - 0.5) * 1.5;
      for (let sx = px; sx < px + TILE; sx += 8) {
        const a = hash(sx, ry, 181);
        if (a < 0.4) continue;
        line(ctx, Math.max(x0, sx + 1), ry, Math.min(x1, sx + 2 + a * 6), ry);
      }
    }
    ctx.fillStyle = 'rgba(244,246,250,0.7)';
    for (let k = 0; k < 2; k++) {
      ctx.beginPath(); ctx.ellipse(px + hash(x, y, k + 130) * 40, py + hash(x, y, k + 135) * 40, 9, 4, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (wet > 0.5 && !snowy) {
    ctx.fillStyle = `rgba(226,236,245,${0.5 * wet})`;
    for (let k = 0; k < 2; k++) ctx.fillRect(px + 6 + hash(x, y, k + 96) * 26, py + 8 + hash(x, y, k + 98) * 24, 3, 1);
  }
  ctx.restore();
}

/** The bed's inked rim, only along its open sides, so joined plots read as one bed. */
function drawSoilEdge(ctx: CanvasRenderingContext2D, px: number, py: number, n: Joins) {
  ctx.save();
  ctx.beginPath(); ctx.rect(px - (n.l ? 0 : 2), py - (n.u ? 0 : 2), TILE + (n.l ? 0 : 2) + (n.r ? 0 : 2), TILE + (n.u ? 0 : 2) + (n.d ? 0 : 2));
  ctx.clip();
  soilPath(ctx, px, py, n, 3);
  ctx.strokeStyle = 'rgba(43,33,24,0.75)'; ctx.lineWidth = 1.2; ctx.stroke();
  // the bed's lip catches the light along its top
  if (!n.u) {
    ctx.strokeStyle = 'rgba(200,165,120,0.45)'; ctx.lineWidth = 1;
    line(ctx, px + (n.l ? 0 : 7), py + 3.5, px + TILE - (n.r ? 0 : 7), py + 3.5);
  }
  ctx.restore();
}

const icons = new Map<CropId, string | null>();
/**
 * A crop's ripe plant drawn once into a small image, for the cards: the hand shows what each seed
 * will grow into. Null where the canvas cannot be read back (the tests' fake DOM).
 */
export function cropIcon(id: CropId): string | null {
  if (icons.has(id)) return icons.get(id)!;
  let url: string | null = null;
  try {
    const c = document.createElement('canvas');
    c.width = 96; c.height = 96;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'rgba(91,67,48,0.85)'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(48, 84, 26, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.translate(48, 84); ctx.scale(2.1, 2.1);
    const def = CROPS[id];
    drawPlant(ctx, def.family, def.id, def.color, true);
    url = c.toDataURL?.() || null;
    if (url && !url.startsWith('data:image/png')) url = null;
  } catch { url = null; }
  icons.set(id, url);
  return url;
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
      if (ripe && id === 'garlic') {
        // a papery bulb drawn to a point, its cloves marked
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.moveTo(0, -12);
        ctx.bezierCurveTo(4, -8, 9, -5, 7, 0); ctx.quadraticCurveTo(0, 4, -7, 0); ctx.bezierCurveTo(-9, -5, -4, -8, 0, -12);
        ctx.fill(); ctx.stroke();
        ctx.lineWidth = 0.8; line(ctx, -2.5, -7, -3, 0); line(ctx, 2.5, -7, 3, 0); ctx.lineWidth = 1.5;
      } else if (ripe) {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.ellipse(0, -2, id === 'potato' ? 9 : 7, id === 'beet' ? 7 : 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        hatch(ctx, -2, -6, 8, 8, 3, 'rgba(43,33,24,0.35)');
        if (id === 'beet') line(ctx, 0, 5, 1, 9); // the tap root
      }
      break;
    }
    case 'Greens': {
      if (id === 'leek') {
        // a pale shank, then a fan of flat blue-green leaves
        ctx.fillStyle = ripe ? '#f0ead2' : '#cfd8a8';
        ctx.beginPath(); ctx.roundRect(-3, -14, 6, 14, 2); ctx.fill(); ctx.stroke();
        const blade = ripe ? '#5f8a6a' : green;
        leaf(ctx, 0, -13, 16, -Math.PI / 2 - 0.45, blade);
        leaf(ctx, 0, -13, 19, -Math.PI / 2 + 0.05, blade);
        leaf(ctx, 0, -13, 15, -Math.PI / 2 + 0.55, blade);
        break;
      }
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
      if (ripe && (id === 'pumpkin' || id === 'melon')) {
        // a big fruit lying on the ground: a ribbed pumpkin with its stalk, or a striped melon
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.ellipse(0, -6, 12, id === 'pumpkin' ? 8.5 : 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.save(); ctx.clip();
        ctx.lineWidth = 1; ctx.strokeStyle = id === 'pumpkin' ? 'rgba(43,33,24,0.55)' : '#5f7d3f';
        for (const dx of [-6, 0, 6]) { ctx.beginPath(); ctx.ellipse(dx, -6, 3, 9, 0, 0, Math.PI * 2); ctx.stroke(); }
        ctx.restore();
        ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
        if (id === 'pumpkin') { ctx.fillStyle = '#6b5a2e'; ctx.fillRect(-1.5, -18, 3, 5); ctx.strokeRect(-1.5, -18, 3, 5); }
      } else if (ripe) {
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
        else if (id === 'sunflower') {
          // a broad head of petals round a dark seed disc, nodding a little
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            ctx.beginPath(); ctx.ellipse(Math.cos(a) * 7, -30 + Math.sin(a) * 7, 4, 2, a, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
          ctx.fillStyle = '#5a3a1e';
          ctx.beginPath(); ctx.arc(0, -30, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        } else if (id === 'rye') {
          // three bearded ears at the top
          for (const [x, a] of [[-4, -0.35], [0, 0], [4, 0.35]]) {
            ctx.save(); ctx.translate(x, -28); ctx.rotate(a);
            ctx.beginPath(); ctx.ellipse(0, -5, 2.2, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.lineWidth = 0.7; line(ctx, 0, -11, 0, -16); ctx.lineWidth = 1.5;
            ctx.restore();
          }
        } else for (const [x, y] of [[-6, -12], [6, -18], [-5, -24]]) {
          ctx.beginPath(); ctx.ellipse(x, y, 2.5, 6, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }
      break;
    }
  }
}

/** What a placed thing needs to know about its surroundings to be drawn. */
interface FixtureScene {
  season: number;
  t: number;
  calm: boolean;
  /** Fence neighbours, for the rails. */
  link?: { l: boolean; r: boolean; u: boolean; d: boolean };
  /** How far through the day it is, for the sundial: 0 at dawn, 1 at nightfall. */
  day?: number;
}

/** Anything placed on the farm, on its tile. */
function drawFixture(ctx: CanvasRenderingContext2D, id: FixtureId, px: number, py: number, scene: FixtureScene) {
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
function drawBees(ctx: CanvasRenderingContext2D, px: number, py: number, t: number, calm: boolean) {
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
function drawLanternGlow(ctx: CanvasRenderingContext2D, fixtures: Game['fixtures'], wx: number, wy: number, day: number, t: number, calm: boolean) {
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

const fixtureIcons = new Map<string, string | null>();
/** A picture drawn once into a small image, for cards and tiles. Null where the canvas can't be read back. */
function iconOf(key: string, paint: (ctx: CanvasRenderingContext2D) => void): string | null {
  if (fixtureIcons.has(key)) return fixtureIcons.get(key)!;
  let url: string | null = null;
  try {
    const c = document.createElement('canvas');
    c.width = 96; c.height = 96;
    const ctx = c.getContext('2d')!;
    paint(ctx);
    url = c.toDataURL?.() || null;
    if (url && !url.startsWith('data:image/png')) url = null;
  } catch { url = null; }
  fixtureIcons.set(key, url);
  return url;
}
/** A thing for the farm, as it stands on the ground, in summer. */
/** One stage of a work, for its card at the Cart. */
export const workIcon = (id: WorkId, stage: number) => iconOf(`work:${id}:${stage}`, ctx => paintWork(ctx, id, stage, 96));
export const fixtureIcon = (id: FixtureId) => iconOf(id, ctx => {
  ctx.translate(8, 8); ctx.scale(2, 2);
  drawFixture(ctx, id, 0, 0, { season: 1, t: 0, calm: true });
});
/** A meadow to clear: a clump of bramble in fruit. */
export const landIcon = () => iconOf('land', ctx => {
  ctx.translate(48, 60); ctx.scale(2.6, 2.6);
  drawBramble(ctx, -6, 2, 10, 3, BRAMBLE[1], 1);
  drawBramble(ctx, 7, 4, 9, 11, BRAMBLE[1], 1);
});

// ---------------------------------------------------------------- motion

/** An action pose: what was done, when, and to which tile. Harvest keeps the crop it lifted. */
export interface Act { kind: ActKind; at: number; x: number; y: number; crop?: CropId }

/** The pose a sound cue starts, if it starts one. */
export function actFor(c: Cue): ActKind | null {
  return c in ACT_MS ? (c as ActKind) : null;
}

const DUST_MS = 280;
const CROUCH: ReadonlySet<ActKind> = new Set(['plant', 'harvest', 'fertilise', 'refill', 'place', 'lift']);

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

/** The farmer's look as colours and shapes, resolved once per drawing. */
interface Palette { skin: string; hair: string; smock: string; trousers: string; style: string; hat: string }
function paletteOf(look: Look): Palette {
  return {
    skin: colorOf(look, 'skin'), hair: colorOf(look, 'hair'), smock: colorOf(look, 'smock'),
    trousers: colorOf(look, 'trousers'), style: look.hairStyle, hat: look.hat,
  };
}

function arm(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, pal: Palette) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.ink; ctx.lineWidth = 4.5; line(ctx, x1, y1, x2, y2);
  ctx.strokeStyle = pal.smock; ctx.lineWidth = 2.5; line(ctx, x1, y1, x2, y2);
  ctx.lineCap = 'butt';
  ctx.fillStyle = pal.skin; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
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
 * swings forward each step. `pose` is the action being played, if any. `look` is the farmer's
 * chosen skin, hair, hat and clothes.
 */
function drawPlayer(
  ctx: CanvasRenderingContext2D, px: number, py: number, facing: Dir, walk: number, lead: number,
  pose: Pose | null, t: number, calm: boolean, look: Look = DEFAULT_LOOK,
): Reach {
  const pal = paletteOf(look);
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
  for (const [i, x0] of [[-1, cx - 6], [1, cx + 1]]) {
    const dx = sideways ? swing * 3 * i : 0;
    const lift = sideways ? 0 : Math.max(0, swing * i) * 2.5;
    ctx.fillStyle = pal.trousers; ctx.lineWidth = 1.6;
    ctx.fillRect(x0 + dx, by - 11, 5, 8 - lift); ctx.strokeRect(x0 + dx, by - 11, 5, 8 - lift);
    // boots, toes pointing the way they walk
    const toe = sideways ? side * 2 : 0;
    ctx.fillStyle = '#4a3624';
    ctx.beginPath(); ctx.roundRect(x0 + dx - 0.5 + Math.min(0, toe), by - 4 - lift, 6 + Math.abs(toe), 4, 1.5); ctx.fill(); ctx.stroke();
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
  const tool = () => { if (tooled) drawTool(ctx, pose, hx, hy, side); arm(ctx, sx, sy, hx, hy, pal); };

  if (facing === 'up') tool(); // seen from behind, the body hides the tool
  // smock
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
  ctx.fillStyle = pal.smock;
  ctx.beginPath(); ctx.moveTo(cx - 9, by - 9); ctx.lineTo(cx - 8.5, by - 20);
  ctx.quadraticCurveTo(cx - 8, by - 25, cx - 3, by - 25); ctx.lineTo(cx + 3, by - 25);
  ctx.quadraticCurveTo(cx + 8, by - 25, cx + 8.5, by - 20); ctx.lineTo(cx + 9, by - 9); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.save(); ctx.clip();
  // shade the far side, then a belt and, from the front, a collar and buttons
  ctx.fillStyle = 'rgba(30,20,12,0.22)'; ctx.fillRect(sideways ? cx - side * 9 : cx + 3, by - 26, 7, 18);
  ctx.fillStyle = '#4a3624'; ctx.fillRect(cx - 10, by - 14, 20, 2.5);
  ctx.fillStyle = C.ochre; ctx.fillRect(cx - 1.5 + (sideways ? side * 4 : 0), by - 14.5, 3, 3.5);
  ctx.restore();
  if (facing === 'down') {
    ctx.fillStyle = '#efe3c8'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx - 4, by - 25); ctx.lineTo(cx, by - 21); ctx.lineTo(cx + 4, by - 25); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.ink; ctx.fillRect(cx - 0.6, by - 19, 1.2, 1.2); ctx.fillRect(cx - 0.6, by - 16.5, 1.2, 1.2);
  }
  // the other arm, only visible from the front or back
  if (!sideways) {
    const ox = cx - side * 9, oy = by - 13 - swing * 2;
    arm(ctx, cx - side * 7, sy, ox, oy, pal);
  }
  // head, with long hair or a braid falling past it
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
  const hy0 = by - 30;
  drawFallingHair(ctx, pal, facing, cx, hy0);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
  ctx.fillStyle = facing === 'up' ? pal.hair : pal.skin;
  ctx.beginPath(); ctx.arc(cx, hy0, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, hy0, 5.2, 0, Math.PI * 2); ctx.clip();
  drawHeadHair(ctx, pal, facing, cx, hy0);
  // a brim's or a peak's shadow across the brow
  if (pal.hat === 'straw' || pal.hat === 'cap') { ctx.fillStyle = 'rgba(43,33,24,0.25)'; ctx.fillRect(cx - 7, hy0 - 6, 14, 3); }
  ctx.restore();
  ctx.fillStyle = C.ink;
  if (facing === 'down') {
    ctx.fillRect(cx - 3, hy0, 1.6, 1.8); ctx.fillRect(cx + 1.5, hy0, 1.6, 1.8);
    ctx.fillStyle = 'rgba(200,90,70,0.45)';
    ctx.beginPath(); ctx.arc(cx - 3.5, hy0 + 3, 1.3, 0, Math.PI * 2); ctx.arc(cx + 3.5, hy0 + 3, 1.3, 0, Math.PI * 2); ctx.fill();
  }
  if (sideways) {
    ctx.fillRect(cx + side * 3 - 0.8, hy0, 1.6, 1.8);
    ctx.fillStyle = pal.skin; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx + side * 6, hy0 + 1.5, 1.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); // nose
    ctx.lineWidth = 1.8;
  }
  drawHat(ctx, pal, facing, cx, hy0);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
  if (facing !== 'up') tool();
  ctx.restore();

  // The spout tip in map coordinates, for the water to pour from. The body's squash is small
  // enough to leave out.
  const tilt = pose ? canTilt(pose.kind, p) : 0;
  const tipX = hx + side * (16 * Math.cos(tilt) + 3 * Math.sin(tilt));
  const tipY = hy - bob + 16 * Math.sin(tilt) - 3 * Math.cos(tilt);
  return { hx, hy: hy - bob, tipX, tipY, headX: cx, headY: by - 40 };
}

/**
 * Hair that falls past the head: long hair over the shoulders, or a braid down the back. Drawn
 * before the head, so the face sits in front of it.
 */
function drawFallingHair(ctx: CanvasRenderingContext2D, pal: Palette, facing: Dir, cx: number, hy0: number) {
  const sideways = facing === 'left' || facing === 'right';
  const side = facing === 'left' ? -1 : 1;
  ctx.fillStyle = pal.hair; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
  if (pal.style === 'long') {
    ctx.beginPath();
    if (facing === 'up') ctx.roundRect(cx - 6.5, hy0 - 2, 13, 13, [2, 2, 4, 4]);
    else if (sideways) ctx.roundRect(side > 0 ? cx - 7.5 : cx + 2, hy0 - 3, 5.5, 13, [2, 2, 3, 3]);
    else { ctx.roundRect(cx - 7.5, hy0 - 2, 4, 11, 2); ctx.roundRect(cx + 3.5, hy0 - 2, 4, 11, 2); }
    ctx.fill(); ctx.stroke();
  } else if (pal.style === 'braid' && facing !== 'down') {
    // three plaited lobes, tied off with a twist of cloth and a tuft below it
    const x = facing === 'up' ? cx : cx - side * 5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.ellipse(x + (i % 2 ? 0.6 : -0.6), hy0 + 5 + i * 3.6, 2.3, 2.1, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(x - 1.8, hy0 + 15.5); ctx.lineTo(x, hy0 + 19); ctx.lineTo(x + 1.8, hy0 + 15.5); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = pal.smock === C.madder ? C.ochre : C.madder;
    ctx.fillRect(x - 2, hy0 + 14, 4, 1.8); ctx.strokeRect(x - 2, hy0 + 14, 4, 1.8);
  }
}

/** Hair on the head itself, inside its outline: at the temples, behind the ear, over the crown when bare. */
function drawHeadHair(ctx: CanvasRenderingContext2D, pal: Palette, facing: Dir, cx: number, hy0: number) {
  if (facing === 'up') return; // seen from behind, the whole head is hair already
  const sideways = facing === 'left' || facing === 'right';
  const side = facing === 'left' ? -1 : 1;
  const shorn = pal.style === 'shorn', long = pal.style === 'long' || pal.style === 'braid';
  ctx.fillStyle = pal.hair;
  if (facing === 'down' && !shorn) {
    const h = long ? 9 : 6;
    ctx.fillRect(cx - 7, hy0 - 6, 3, h); ctx.fillRect(cx + 4, hy0 - 6, 3, h);
  }
  if (sideways) {
    const w = shorn ? 4 : 6, h = shorn ? 6 : long ? 11 : 9;
    ctx.fillRect(side > 0 ? cx - 7 : cx + 7 - w, hy0 - 6, w, h);
  }
  if (pal.hat === 'none') {
    // the crown, with a fringe across the brow unless it is cropped close
    ctx.beginPath(); ctx.ellipse(cx - (sideways ? side : 0), hy0 - 5.2, 7, shorn ? 2.2 : 3.9, 0, 0, Math.PI * 2); ctx.fill();
    if (!shorn && facing === 'down') {
      ctx.beginPath(); ctx.moveTo(cx - 4, hy0 - 3); ctx.lineTo(cx - 1, hy0 - 1.2); ctx.lineTo(cx + 2.5, hy0 - 2.8); ctx.lineTo(cx + 1, hy0 - 4); ctx.closePath(); ctx.fill();
    }
  }
}

const CAP = '#6d6250';
const KERCHIEF = '#3f5f86';

function drawHat(ctx: CanvasRenderingContext2D, pal: Palette, facing: Dir, cx: number, hy0: number) {
  const sideways = facing === 'left' || facing === 'right';
  const side = facing === 'left' ? -1 : 1;
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
  if (pal.hat === 'straw') {
    // a broad brim, a red band, a woven crown
    ctx.fillStyle = C.ochre;
    ctx.beginPath(); ctx.ellipse(cx, hy0 - 4, 12, 3.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, hy0 - 7, 6, 5, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = pal.smock === C.madder || pal.smock === C.ochre ? C.madder : pal.smock;
    ctx.fillRect(cx - 6, hy0 - 7.5, 12, 2.2);
    ctx.strokeStyle = 'rgba(43,33,24,0.45)'; ctx.lineWidth = 0.7;
    for (const d of [-3, 0, 3]) line(ctx, cx + d, hy0 - 8, cx + d * 0.6, hy0 - 11);
  } else if (pal.hat === 'cap') {
    // a soft woollen crown pulled forward, a stiff peak and a button on top
    const off = sideways ? side : 0;
    ctx.fillStyle = CAP; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(cx + off, hy0 - 4.5, 7, 5, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(239,227,200,0.35)'; ctx.lineWidth = 0.7;
    for (const d of [-3.5, 0, 3.5]) line(ctx, cx + off + d, hy0 - 5, cx + off + d * 0.7, hy0 - 8.5);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.3; ctx.fillStyle = CAP;
    if (facing === 'down') {
      ctx.beginPath(); ctx.ellipse(cx, hy0 - 4.5, 6.5, 2.6, 0, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (sideways) {
      ctx.beginPath(); ctx.moveTo(cx + side * 4, hy0 - 5.5);
      ctx.quadraticCurveTo(cx + side * 10, hy0 - 5.5, cx + side * 10.5, hy0 - 3.5); ctx.lineTo(cx + side * 4, hy0 - 3.8); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(cx + off, hy0 - 9.4, 1.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (pal.hat === 'kerchief') {
    // a spotted cloth over the crown, knotted at the nape with two loose tails
    ctx.fillStyle = KERCHIEF; ctx.lineWidth = 1.3;
    ctx.beginPath();
    if (facing === 'up') ctx.arc(cx, hy0, 6.4, Math.PI - 0.35, Math.PI * 2 + 0.35);
    else ctx.arc(cx - (sideways ? side * 0.6 : 0), hy0 - 1.2, 6.4, Math.PI + 0.08, Math.PI * 2 - 0.08);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.clip();
    ctx.fillStyle = C.parchment;
    for (const [dx, dy] of [[-3.5, -3], [0, -5.5], [3.5, -3], [-1.5, -2], [2, -2.2], [-4.5, 0.5], [4.5, 0.5]]) {
      ctx.beginPath(); ctx.arc(cx + dx, hy0 + dy, 0.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    if (facing !== 'down') {
      const kx = facing === 'up' ? cx : cx - side * 6.2, ky = facing === 'up' ? hy0 + 4.5 : hy0 - 2;
      const back = facing === 'up' ? 0 : -side;
      ctx.fillStyle = KERCHIEF; ctx.lineWidth = 1.1;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + back * 2 + s * 2.6, ky + 5); ctx.lineTo(kx + back * 3 + s * 0.6, ky + 5.5); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(kx, ky, 1.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
}

/** The farmer panel's portrait: the farmer from the front, the side and behind, side by side. */
export const PORTRAIT_W = 3 * 56;
export const PORTRAIT_H = 64;
const PORTRAIT_SIDES: Dir[] = ['down', 'right', 'up'];
const PORTRAIT_STEP_MS = 520;

/** Paints the portrait into `canvas`, which may be any multiple of PORTRAIT_W × PORTRAIT_H. They
 *  walk on the spot, or stand still for reduced motion. */
export function drawPortrait(canvas: HTMLCanvasElement, look: Look, t: number, calm: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const s = canvas.width / PORTRAIT_W;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(s, 0, 0, s, 0, 0);
  const walk = calm ? 0 : (t / PORTRAIT_STEP_MS) % 1;
  const lead = Math.floor(t / PORTRAIT_STEP_MS) % 2 ? -1 : 1;
  const slot = PORTRAIT_W / PORTRAIT_SIDES.length;
  PORTRAIT_SIDES.forEach((facing, i) => {
    drawPlayer(ctx, i * slot + (slot - TILE) / 2, PORTRAIT_H - TILE, facing, walk, lead, null, t, calm, look);
  });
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
    case 'lift':
      dust(ctx, tx, ty + 12, p);
      break;
  }
}

// ---------------------------------------------------------------- frame

export interface View {
  px?: number; py?: number;
  /** Where the farmer's last footfall was (as a position) and when, for its puff of dust. */
  fromX: number; fromY: number; movedAt: number;
  /** Strides taken, so alternate strides lead with alternate legs. */
  strides?: number;
  /** The farmer is walking, and how far through the stride (0 to 1) they are. */
  walking?: boolean;
  walkPhase?: number;
  /** The action pose playing now, if any. */
  act?: Act | null;
  /** Reduced motion: poses still play, but no particles, dust or idle breathing. */
  calm?: boolean;
  /** The farmer's chosen looks. The default farmer when absent. */
  look?: Look;
  /** When the last rain forecast fell, and when the current day dawned, for their transitions. */
  rainAt?: number;
  dawnAt?: number;
  crowsAt?: number;
  weather?: { id: string; at: number };
  /**
   * The camera. On the road and in town it holds one screen. On the farm it follows the farmer
   * across its four screens. Between regions it slides: `fx, fy` is where the slide began, `px, py` where the last frame was.
   */
  cam?: { fx: number; fy: number; px: number; py: number; at: number; day: number; region: string };
}

/** How long the view takes to slide from one region to the next. */
export const SLIDE_MS = 260;

const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * How much of the world the view shows, in world pixels. It takes the canvas's shape and always
 * holds at least one whole screen: a wide window sees further east and west, a tall one further
 * north and south. The farm's screens or the woods fill the rest.
 */
export const viewSize = { w: CW, h: CH };
function fitView(cw: number, ch: number) {
  const wide = cw / ch >= CW / CH;
  viewSize.w = wide ? CH * cw / ch : CW;
  viewSize.h = wide ? CH : CW * ch / cw;
}

/**
 * Where the camera wants to be, in world pixels: a single screen sits in the middle of the view;
 * on the farm the view follows the farmer, and stops at the farm's edges.
 */
function camTarget(g: Game) {
  const at = playerTile(g);
  const s = screenAt(at.x, at.y) ?? SCREENS[0];
  const { w: vw, h: vh } = viewSize;
  const centred = { x: s.sx * CW - (vw - CW) / 2, y: s.sy * CH - (vh - CH) / 2 };
  if (s.region !== 'farm') return { ...centred, region: s.region };
  const farm = SCREENS.filter(sc => sc.region === 'farm');
  const fw = (Math.max(...farm.map(sc => sc.sx)) + 1) * CW, fh = (Math.max(...farm.map(sc => sc.sy)) + 1) * CH;
  // the farthest corner a view can start at; a view wider than the farm sits in its middle
  const along = (p: number, v: number, size: number) => v >= size ? (size - v) / 2 : clampTo(p - v / 2, 0, size - v);
  return { x: along((g.player.x + 0.5) * TILE, vw, fw), y: along((g.player.y + 0.5) * TILE, vh, fh), region: s.region };
}

/** Where the view is, in world pixels. A new day starts on the farm at once, with no slide. */
export function camera(g: Game, view: View, t: number) {
  const target = camTarget(g);
  let c = view.cam;
  if (!c || c.day !== g.dayCount) c = view.cam = { fx: target.x, fy: target.y, px: target.x, py: target.y, at: -1e9, day: g.dayCount, region: target.region };
  else if (c.region !== target.region) { c.fx = c.px; c.fy = c.py; c.region = target.region; c.at = view.calm ? -1e9 : t; }
  const k = ease(Math.min(1, Math.max(0, (t - c.at) / SLIDE_MS)));
  c.px = c.fx + (target.x - c.fx) * k; c.py = c.fy + (target.y - c.fy) * k;
  return { x: c.px, y: c.py };
}

/** Where the view was in the last frame, in world pixels, for anything laid over the canvas. */
export const viewAt = { x: 0, y: 0 };

/**
 * Past the world's edge the woods go on: a plate of trees wherever no screen is. Each place has
 * its own, as the trees along its edges are its neighbours'.
 */
const woodsAt = (sx: number, sy: number) =>
  ({ id: `woods:${sx},${sy}`, name: 'The woods', sx, sy, tiles: new Array<Tile>(W * H).fill('tree'), region: 'woods' }) as unknown as Screen;

/**
 * Paint one frame. The view is `viewSize` world pixels, scaled to fill the canvas, so the canvas
 * can take any shape: the page sizes it to the window, the touch layout keeps it to one screen.
 */
export function draw(ctx: CanvasRenderingContext2D, g: Game, view: View, t: number) {
  fitView(ctx.canvas.width, ctx.canvas.height);
  const { w: vw, h: vh } = viewSize;
  const scale = ctx.canvas.width / vw;
  // the plates are painted at a rounded scale, so a window being resized doesn't repaint them every frame
  const plate = Math.max(1, Math.ceil(scale * 2) / 2);
  const cam = camera(g, view, t);
  viewAt.x = cam.x; viewAt.y = cam.y;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = C.parchment; ctx.fillRect(0, 0, vw, vh);
  for (let sy = Math.floor(cam.y / CH); sy * CH < cam.y + vh; sy++) {
    for (let sx = Math.floor(cam.x / CW); sx * CW < cam.x + vw; sx++) {
      const s = SCREENS.find(sc => sc.sx === sx && sc.sy === sy);
      // whole device pixels, so neighbouring screens meet without a hairline between them
      const px = (v: number) => Math.round(v * scale) / scale;
      const ox = px(sx * CW - cam.x), oy = px(sy * CH - cam.y);
      // and its far edges too, so the clip never ends partway across a pixel and lets a seam show
      const cw = px((sx + 1) * CW - cam.x) - ox, ch = px((sy + 1) * CH - cam.y) - oy;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.beginPath(); ctx.rect(0, 0, cw, ch); ctx.clip();
      if (s) drawScreen(ctx, g, view, t, scale, plate, s, cam);
      else drawWoods(ctx, g, scale, plate, sx, sy, cam);
      ctx.restore();
    }
  }
  for (const id of shadowLayers.keys()) if (!shadowsSeen.has(id)) shadowLayers.delete(id);
  shadowsSeen.clear();
  // the vignette darkens the edges of the view, not of each screen in it
  const grd = ctx.createRadialGradient(vw / 2, vh / 2, vh * 0.45, vw / 2, vh / 2, Math.max(vw, vh * CW / CH) * 0.65);
  grd.addColorStop(0, 'rgba(90,60,30,0)');
  grd.addColorStop(1, 'rgba(90,60,30,0.28)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, vw, vh);
}

/** The woods beyond the world: trees on grass, in the hour's light. Nothing moves there. */
function drawWoods(ctx: CanvasRenderingContext2D, g: Game, scale: number, plate: number, sx: number, sy: number, cam: { x: number; y: number }) {
  const season = (g.season - 1) % 4;
  const woods = woodsAt(sx, sy);
  let bg = plates.get(woods.id);
  if (!bg || bg.scale !== plate || bg.season !== season) {
    bg = { ...buildBackground(plate, season, g.land, g.works, woods), scale: plate, season, built: '' };
    plates.set(woods.id, bg);
  }
  const sky = g.phase === 'intro' ? undefined : g.weather;
  ctx.drawImage(bg.ground, 0, 0, CW, CH);
  // the trees cast the same shadows as those inside the world, so no seam shows at its edge
  const layer = shadowLayer(woods.id);
  if (layer) drawShadows(ctx, layer, scale, CW, CH, bg.casters, sunAt(sunUp(g), sky));
  ctx.drawImage(bg.props, 0, 0, CW, CH);
  drawGrade(ctx, sunUp(g), CW, CH, sky, { x: cam.x - sx * CW, y: cam.y - sy * CH, w: viewSize.w, h: viewSize.h });
}

/** One screen, in its own coordinates (its top-left is 0, 0). The farmer is drawn where they stand. */
function drawScreen(ctx: CanvasRenderingContext2D, g: Game, view: View, t: number, scale: number, plate: number, screen: Screen, cam: { x: number; y: number }) {
  const season = (g.season - 1) % 4;
  const farm = screen.id === 'farm';        // the home screen: house, pond, field, works
  const farmish = screen.region === 'farm'; // any of the four farm screens
  const built = `${[...g.land].sort().join()}|${JSON.stringify(g.works)}`;
  let bg = plates.get(screen.id);
  if (!bg || bg.scale !== plate || bg.season !== season || bg.built !== built) {
    bg = { ...buildBackground(plate, season, g.land, g.works, screen), scale: plate, season, built };
    plates.set(screen.id, bg);
  }
  const wx = screen.sx * W, wy = screen.sy * H; // this screen's top-left tile, in the world
  ctx.drawImage(bg.ground, 0, 0, CW, CH);
  const ap = actProgress(view, t);
  const act = ap === null ? null : view.act!;
  const acting = (kind: ActKind, x: number, y: number) => !!act && act.kind === kind && act.x === x && act.y === y;
  // tilled soil lies on the ground, so the shadows fall across it
  const tilled = (x: number, y: number) => !!plotAt(g, x, y)?.tilled && !acting('till', x, y);
  const joins = (x: number, y: number): Joins =>
    ({ l: tilled(x - 1, y), r: tilled(x + 1, y), u: tilled(x, y - 1), d: tilled(x, y + 1) });
  const rows = farm ? FIELD.y1 + 1 : 0; // only the farm has a field
  for (let y = FIELD.y0; y < rows; y++) for (let x = 0; x < W; x++) {
    const p = plotAt(g, x, y);
    if (!p) continue;
    const px = x * TILE, py = y * TILE;
    if (p.tilled) {
      ctx.save();
      // Fresh soil turns over when the hoe lands; watered soil darkens as the water soaks in.
      if (acting('till', x, y)) ctx.globalAlpha = clamp01((ap! - 0.55) / 0.15);
      const wet = !p.watered ? 0 : acting('water', x, y) ? clamp01((ap! - 0.3) / 0.5) : 1;
      drawSoil(ctx, px, py, x, y, wet, p.richness, joins(x, y), season === 3);
      ctx.restore();
    }
  }
  for (let y = FIELD.y0; y < rows; y++) for (let x = 0; x < W; x++) {
    if (!plotAt(g, x, y)?.tilled) continue;
    ctx.save();
    if (acting('till', x, y)) ctx.globalAlpha = clamp01((ap! - 0.55) / 0.15);
    drawSoilEdge(ctx, x * TILE, y * TILE, joins(x, y));
    ctx.restore();
  }
  // what has been placed on this screen
  const here = farmish ? g.fixtures.filter(f => f.x >= wx && f.x < wx + W && f.y >= wy && f.y < wy + H) : [];
  const day = sunUp(g);
  const sky = g.phase === 'intro' ? undefined : g.weather;
  // the sun's shadows: the plate's own casters, what has been placed, and the farmer
  const layer = shadowLayer(screen.id);
  if (layer) {
    const fx = (g.player.x - wx) * TILE, fy = (g.player.y - wy) * TILE;
    const casters: Caster[] = bg.casters.concat(
      here.filter(f => (FIXTURE_H[f.id] ?? 18) > 0)
        .map(f => ({ kind: 'round' as const, x: (f.x - wx) * TILE + TILE / 2, y: (f.y - wy) * TILE + TILE - 5, r: 10, h: FIXTURE_H[f.id] ?? 18 })),
      [{ kind: 'round', x: fx + TILE / 2, y: fy + TILE - 4, r: 7, h: 30 }],
    );
    // growing crops, taller as they come on
    for (let y = FIELD.y0; y < rows; y++) for (let x = 0; x < W; x++) {
      const c = plotAt(g, x, y)?.crop;
      if (!c) continue;
      const grown = Math.min(1, c.age / Math.max(1, c.target));
      const tall = c.seed.crop === 'sunflower' || c.seed.crop === 'corn' ? 30 : 14;
      casters.push({ kind: 'round', x: x * TILE + TILE / 2, y: y * TILE + TILE - 8, r: 4 + 5 * grown, h: 4 + tall * grown });
    }
    drawShadows(ctx, layer, scale, CW, CH, casters, sunAt(day, sky));
  }
  ctx.drawImage(bg.props, 0, 0, CW, CH);
  const amb: Ambience = {
    t, season: season as Season, day, calm: !!view.calm,
    w: CW, h: CH, rainAt: view.rainAt, dawnAt: view.dawnAt, crowsAt: view.crowsAt, weather: view.weather, sky,
  };
  const decked = farm ? feastShowing(g) : null;
  if (farm) {
    drawWorld(ctx, amb);
    drawWorks(ctx, g.works, { season, t, calm: !!view.calm });
    drawPennants(ctx, g.feasts, t, !!view.calm);
    if (decked) drawFestival(ctx, decked, { season, t, calm: !!view.calm });
  } else {
    drawWorldElsewhere(ctx, amb);
    if (screen.id === 'town') {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (screen.tiles[y * W + x] === 'fountain') drawFountain(ctx, x * TILE, y * TILE, t, !!view.calm);
      }
    }
  }


  // stepping stones lie flat, under everything else
  const scene: FixtureScene = { season, t, calm: !!view.calm, day: sunUp(g) };
  for (const f of here) if (f.id === 'stones') drawFixture(ctx, f.id, (f.x - wx) * TILE, (f.y - wy) * TILE, scene);

  // crops, over the soil and its shadows
  for (let y = FIELD.y0; y < rows; y++) for (let x = 0; x < W; x++) {
    const p = plotAt(g, x, y);
    if (!p) continue;
    const px = x * TILE, py = y * TILE;
    // A new seed shows once it has dropped from the hand.
    if (p.crop && !(acting('plant', x, y) && ap! < 0.55)) drawCrop(ctx, px, py, p.crop, t, isDormant(g, p.crop), !!view.calm);
  }
  // the rest, nearer ones over farther ones
  const fenceAt = (x: number, y: number) => fixtureAt(g, x, y)?.id === 'fence';
  const standing = here.filter(f => f.id !== 'stones').sort((a, b) => a.y - b.y || a.x - b.x);
  for (const f of standing) {
    const link = f.id === 'fence'
      ? { l: fenceAt(f.x - 1, f.y), r: fenceAt(f.x + 1, f.y), u: fenceAt(f.x, f.y - 1), d: fenceAt(f.x, f.y + 1) } : undefined;
    drawFixture(ctx, f.id, (f.x - wx) * TILE, (f.y - wy) * TILE, { ...scene, link });
  }
  if (season < 3 && sunUp(g) < 0.85) {
    for (const f of standing) if (f.id === 'skep') drawBees(ctx, (f.x - wx) * TILE, (f.y - wy) * TILE, t, !!view.calm);
  }

  // facing marker
  const ft = facingTile(g);
  if (g.phase === 'farm' && !g.modal && screenAt(ft.x, ft.y) === screen) {
    const fp = plotAt(g, ft.x, ft.y);
    if (fp) drawPlotDetail(ctx, ft.x * TILE, ft.y * TILE, fp.tilled ? fp.richness : 0, fp.crop, !!fp.crop && isDormant(g, fp.crop));
    ctx.save();
    ctx.strokeStyle = C.madder; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.lineDashOffset = -t / 60;
    ctx.strokeRect((ft.x - wx) * TILE + 1, (ft.y - wy) * TILE + 1, TILE - 2, TILE - 2);
    ctx.restore();
  }

  // player: where they stand, a puff of dust at each footfall, then any action pose
  const px = (g.player.x - wx) * TILE;
  const py = (g.player.y - wy) * TILE;
  const since = t - view.movedAt;
  if (!view.calm && since >= 0 && since < DUST_MS) {
    dust(ctx, (view.fromX - wx) * TILE + TILE / 2, (view.fromY - wy) * TILE + TILE - 4, since / DUST_MS);
  }
  const lead = (view.strides ?? 0) % 2 ? -1 : 1;
  const pose = act ? { kind: act.kind, p: ap! } : null;
  const stride = view.walking ? Math.max(0.02, view.walkPhase ?? 0) : 0;
  const reach = drawPlayer(ctx, px, py, g.player.facing, stride, lead, pose, t, !!view.calm, view.look);
  if (act && !view.calm && farm) drawEffects(ctx, act, ap!, reach);
  if (farm) drawAir(ctx, amb); else drawAirElsewhere(ctx, amb);

  // the colour of the hour: dawn haze, plain day, golden hour, rose, then blue dusk
  const f = day;
  // the grade's haze and sun wash are laid across the view, not each screen in it
  drawGrade(ctx, f, CW, CH, sky, { x: cam.x - screen.sx * CW, y: cam.y - screen.sy * CH, w: viewSize.w, h: viewSize.h });

  if (farmish) drawLanternGlow(ctx, here, wx, wy, f, t, !!view.calm);
  if (farm) {
    drawWorkLights(ctx, g.works, f, t, !!view.calm, decked);
    drawLights(ctx, amb);
  } else if (farmish) drawDawn(ctx, amb);
  else if (screen.id === 'town') drawTownLights(ctx, lampsAt(f), t, !!view.calm);
}
