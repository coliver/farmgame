// Canvas renderer: woodcut / almanac look, everything drawn procedurally. This file paints the static plate and frames the
// view; the painters live beside it: scenery.ts, crops.ts, fixtures.ts, figure.ts (the farmer), with icons.ts for cards.
import { ACT_MS, LAND, type ActKind, type LandId } from './data';
import { drawFestival, drawPennants, drawWorkLights, drawWorkStill, drawWorks, gateAt } from './works';
import { drawAir, drawDawn, drawAirElsewhere, drawLights, drawWorld, drawWorldElsewhere, type Ambience, type Season } from './ambient';
import { drawRuin } from './landmarks';
import { ROOM_VOID, drawRoom, drawRoomLight, drawRoomLive, type RoomScene } from './interior';
import { drawCottage, drawFountain, drawSign, drawStore, drawTownLights } from './town';
import { C, TILE, hash, line, SEASON_PAL } from './pen';
import {
  EAST_POND, FIELD, H, LANE_Y, SCREENS, W, facingTile, playerTile, screenAt, sunUp, clockMinutes, STORE, type Screen, feastShowing, fixtureAt, isDormant, landAt,
  plotAt, rezaEdge, rezaWaiting, type Game, type Tile,
} from './game';
import type { Look } from './farmer';
import { cutout, drawGrade, drawShadows, lampsAt, sunAt, type Caster, type ShadowLayers } from './light';
import { type Act, DUST_MS, clamp01, ease, actProgress, drawPlayer, dust, drawEffects, footShadow } from './figure';
import { drawReza, drawRezaEyes, drawTracks } from './reza';
import { drawCrop, drawPlotDetail, type Joins, drawSoil, drawSoilEdge } from './crops';
import { FIXTURE_H, type FixtureScene, drawFixture, drawBees, drawLanternGlow } from './fixtures';
import { drawThicket, treeCutout, drawTree, drawPondBed, drawWildPond, drawHouse, drawBin, drawCompost, drawWell } from './scenery';
export { ACT_MS, type ActKind };

export { TILE };
export const CW = W * TILE;
export const CH = H * TILE;

/** The background is static, so it is painted once per render scale, season and cleared land, and reused. */
interface Plate { ground: HTMLCanvasElement; props: HTMLCanvasElement; casters: Caster[]; scale: number; season: number; built: string }
const plates = new Map<string, Plate>();
/**
 * Each screen in view keeps its own shadow layer, so the layer is repainted only when its shadows
 * move (see drawShadows), not every frame for every screen. Layers of screens out of view are dropped.
 */
const shadowLayers = new Map<string, ShadowLayers>();
const shadowsSeen = new Set<string>();
function shadowLayer(id: string): ShadowLayers | null {
  if (typeof document === 'undefined') return null;
  shadowsSeen.add(id);
  let l = shadowLayers.get(id);
  if (!l) { l = { still: document.createElement('canvas'), live: document.createElement('canvas') }; shadowLayers.set(id, l); }
  return l;
}

/** The silhouette of a thing standing on its tile (or `wide` tiles), with room above for its height. */
function propCutout(px: number, py: number, foot: number, draw: (ctx: CanvasRenderingContext2D) => void, wide = 1, lift = 1): Caster {
  return cutout(px - 16, py - 48, px + TILE * wide + 16, foot + 6, foot, draw, undefined, lift);
}

/** A building's drawing climbs its roof as well as its walls, so its shadow is cast shorter than its height on the page. */
const BUILDING_LIFT = 0.6;

/** Silhouettes of placed things, kept while the thing stays as it is; rebuilt each frame from those still in use. */
let fixtureCutouts = new Map<string, Caster>();
let keptCutouts = new Map<string, Caster>();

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
  if (screen.id === 'farmE') { // the east screen's pond, a wilder one of its own
    ctx.save(); ctx.translate(EAST_POND.x0 * TILE, EAST_POND.y0 * TILE);
    drawWildPond(ctx, season);
    ctx.restore();
  }
  const props = document.createElement('canvas');
  props.width = c.width; props.height = c.height;
  ctx = props.getContext('2d')!;
  ctx.scale(scale, scale);
  const casters: Caster[] = [];
  if (farm) {
    drawHouse(ctx, season);
    casters.push(cutout(30, 0, 210, 166, 160, c => drawHouse(c, season), undefined, BUILDING_LIFT));
  } else if (screen.id === 'town') {
    drawStore(ctx);
    const foot = (STORE.y1 + 1) * TILE - 4;
    casters.push(cutout(STORE.x0 * TILE - 16, 0, (STORE.x1 + 1) * TILE + 16, foot + 6, foot, drawStore, undefined, BUILDING_LIFT));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (screen.tiles[y * W + x] !== 'cottage' || screen.tiles[y * W + x - 1] === 'cottage' || screen.tiles[(y - 1) * W + x] === 'cottage') continue;
      drawCottage(ctx, x * TILE, y * TILE, x + y);
      casters.push(propCutout(x * TILE, y * TILE - TILE, (y + 2) * TILE - 4, c => drawCottage(c, x * TILE, y * TILE, x + y), 3, BUILDING_LIFT));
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
      casters.push(treeCutout(x * TILE, y * TILE, n.x, n.y, pal.leaves, season));
    }
    if (!inside) continue;
    const t = ground(x, y);
    if (t === 'tree' && !gateAt(works, x, y)) {
      drawTree(ctx, x * TILE, y * TILE, x, y, pal.leaves, season);
      casters.push(treeCutout(x * TILE, y * TILE, x, y, pal.leaves, season));
    }
    if (t === 'orchard') {
      drawTree(ctx, x * TILE, y * TILE, x, y, pal.leaves, season, true);
      casters.push(treeCutout(x * TILE, y * TILE, x, y, pal.leaves, season, true));
    }
    if (t === 'ruin' && screen.tiles[y * W + x - 1] !== 'ruin' && screen.tiles[(y - 1) * W + x] !== 'ruin') {
      drawRuin(ctx, x * TILE, y * TILE, season);
      casters.push(propCutout(x * TILE, y * TILE, y * TILE + 74, c => drawRuin(c, x * TILE, y * TILE, season), 3));
    }
    if (t === 'sign') {
      const sign = (c: CanvasRenderingContext2D) => screen.id === 'road'
        ? drawSign(c, x * TILE, y * TILE, 'Farm', 'Town') : drawSign(c, x * TILE, y * TILE, 'Farm', 'Store');
      sign(ctx);
      casters.push(propCutout(x * TILE, y * TILE, y * TILE + 37, sign));
    }
    const prop = t === 'bin' ? drawBin : t === 'compost' ? drawCompost : t === 'well' ? drawWell : null;
    if (prop) {
      prop(ctx, x * TILE, y * TILE);
      casters.push(propCutout(x * TILE, y * TILE, y * TILE + 36, c => prop(c, x * TILE, y * TILE)));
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
  /** When the farmer last went in or out of the farmhouse door: the view cuts, and fades up from dark. */
  doorAt?: number;
}

/** How long the view takes to come up from dark through the farmhouse door. */
const DOOR_MS = 240;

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
  else if (c.region !== target.region) {
    // through the farmhouse door the view cuts, as it is not beside anything
    const door = c.region === 'house' || target.region === 'house';
    c.fx = c.px; c.fy = c.py; c.region = target.region; c.at = view.calm || door ? -1e9 : t;
    if (door && !view.calm) view.doorAt = t;
  }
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
  // Indoors, the room is all there is: dark past its walls. Outdoors the house is just more woods.
  const indoors = view.cam?.region === 'house';
  for (let sy = Math.floor(cam.y / CH); sy * CH < cam.y + vh; sy++) {
    for (let sx = Math.floor(cam.x / CW); sx * CW < cam.x + vw; sx++) {
      const found = SCREENS.find(sc => sc.sx === sx && sc.sy === sy);
      const s = found && (found.region === 'house') === indoors ? found : null;
      // whole device pixels, so neighbouring screens meet without a hairline between them
      const px = (v: number) => Math.round(v * scale) / scale;
      const ox = px(sx * CW - cam.x), oy = px(sy * CH - cam.y);
      // and its far edges too, so the clip never ends partway across a pixel and lets a seam show
      const cw = px((sx + 1) * CW - cam.x) - ox, ch = px((sy + 1) * CH - cam.y) - oy;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.beginPath(); ctx.rect(0, 0, cw, ch); ctx.clip();
      if (s) drawScreen(ctx, g, view, t, scale, plate, s, cam);
      else if (indoors) { ctx.fillStyle = ROOM_VOID; ctx.fillRect(0, 0, cw, ch); }
      else drawWoods(ctx, g, scale, plate, sx, sy, cam);
      ctx.restore();
    }
  }
  for (const id of shadowLayers.keys()) if (!shadowsSeen.has(id)) shadowLayers.delete(id);
  shadowsSeen.clear();
  fixtureCutouts = keptCutouts; keptCutouts = new Map();
  // the vignette darkens the edges of the view, not of each screen in it
  const grd = ctx.createRadialGradient(vw / 2, vh / 2, vh * 0.45, vw / 2, vh / 2, Math.max(vw, vh * CW / CH) * 0.65);
  grd.addColorStop(0, 'rgba(90,60,30,0)');
  grd.addColorStop(1, 'rgba(90,60,30,0.28)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, vw, vh);
  const door = view.doorAt === undefined ? 1 : (t - view.doorAt) / DOOR_MS;
  if (door >= 0 && door < 1) { ctx.fillStyle = `rgba(29,24,19,${1 - ease(door)})`; ctx.fillRect(0, 0, vw, vh); }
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
  if (screen.id === 'house') { drawIndoors(ctx, g, view, t, plate, screen); return; }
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
  // Reza's tracks, the day after he came
  const track = farmish ? g.rezaTrack : null;
  if (track && screenAt(track.x, track.y) === screen) drawTracks(ctx, (track.x - wx) * TILE, (track.y - wy) * TILE, rezaEdge(track).side);
  // what has been placed on this screen
  const here = farmish ? g.fixtures.filter(f => f.x >= wx && f.x < wx + W && f.y >= wy && f.y < wy + H) : [];
  const day = sunUp(g);
  const sky = g.phase === 'intro' ? undefined : g.weather;
  // the sun's shadows: the plate's own casters, what has been placed, and the farmer
  const layer = shadowLayer(screen.id);
  if (layer) {
    const fx = (g.player.x - wx) * TILE, fy = (g.player.y - wy) * TILE;
    const casters: Caster[] = bg.casters.slice();
    const fenceAt = (x: number, y: number) => fixtureAt(g, x, y)?.id === 'fence';
    for (const f of here) {
      if ((FIXTURE_H[f.id] ?? 18) <= 0) continue;
      const px = (f.x - wx) * TILE, py = (f.y - wy) * TILE;
      const link = f.id === 'fence'
        ? { l: fenceAt(f.x - 1, f.y), r: fenceAt(f.x + 1, f.y), u: fenceAt(f.x, f.y - 1), d: fenceAt(f.x, f.y + 1) } : undefined;
      const key = `${screen.id} ${f.id} ${px},${py} ${season} ${link ? +link.l + 2 * +link.r + 4 * +link.u + 8 * +link.d : ''}`;
      let c = fixtureCutouts.get(key) ?? keptCutouts.get(key);
      if (!c) c = propCutout(px, py, py + TILE - 5, k => drawFixture(k, f.id, px, py, { season, t: 0, calm: true, day: 0.35, link }));
      keptCutouts.set(key, c);
      casters.push(c);
    }
    const onScreen = fx > -TILE * 2 && fy > -TILE * 2 && fx < CW + TILE && fy < CH + TILE;
    const movers: Caster[] = onScreen ? [farmerCutout(g, view, fx, fy, act ? { kind: act.kind, p: ap! } : null)] : [];
    // growing crops, taller as they come on
    for (let y = FIELD.y0; y < rows; y++) for (let x = 0; x < W; x++) {
      const c = plotAt(g, x, y)?.crop;
      if (!c) continue;
      const grown = Math.min(1, c.age / Math.max(1, c.target));
      const tall = c.seed.crop === 'sunflower' || c.seed.crop === 'corn' ? 30 : 14;
      casters.push({ kind: 'round', x: x * TILE + TILE / 2, y: y * TILE + TILE - 8, r: 4 + 5 * grown, h: 4 + tall * grown });
    }
    drawShadows(ctx, layer, scale, CW, CH, casters, sunAt(day, sky), movers);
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

  // Reza at the woods' edge, on a night he will come
  const reza = farmish ? rezaWaiting(g) : null;
  const rezaHere = reza && screenAt(reza.x, reza.y) === screen ? { px: (reza.x - wx) * TILE, py: (reza.y - wy) * TILE } : null;
  if (rezaHere) drawReza(ctx, rezaHere.px, rezaHere.py, t, !!view.calm);

  drawFacing(ctx, g, t, screen);
  const reach = drawFarmer(ctx, g, view, t, screen, act ? { kind: act.kind, p: ap! } : null);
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
  if (rezaHere) drawRezaEyes(ctx, rezaHere.px, rezaHere.py, t, !!view.calm);
}

/** The dashed square on the tile the farmer faces, and what a faced plot holds. */
function drawFacing(ctx: CanvasRenderingContext2D, g: Game, t: number, screen: Screen) {
  const ft = facingTile(g);
  if (g.phase !== 'farm' || g.modal || screenAt(ft.x, ft.y) !== screen) return;
  const wx = screen.sx * W, wy = screen.sy * H;
  const fp = plotAt(g, ft.x, ft.y);
  if (fp) drawPlotDetail(ctx, ft.x * TILE, ft.y * TILE, fp.tilled ? fp.richness : 0, fp.crop, !!fp.crop && isDormant(g, fp.crop));
  ctx.save();
  ctx.strokeStyle = C.madder; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
  ctx.lineDashOffset = -t / 60;
  ctx.strokeRect((ft.x - wx) * TILE + 1, (ft.y - wy) * TILE + 1, TILE - 2, TILE - 2);
  ctx.restore();
}

/** The farmer's silhouette, for their sun shadow: retaken only when the pose or the place changes. */
const farmerShadow = { key: '', caster: null as Caster | null, img: null as HTMLCanvasElement | null };
function farmerCutout(g: Game, view: View, px: number, py: number, pose: { kind: ActKind; p: number } | null): Caster {
  const { stride, lead } = farmerStep(view);
  const look = view.look;
  const key = `${px},${py} ${g.player.facing} ${stride} ${lead} ${pose?.kind} ${pose?.p} ${JSON.stringify(look ?? null)}`;
  if (farmerShadow.caster && farmerShadow.key === key) return farmerShadow.caster;
  farmerShadow.img ??= document.createElement('canvas');
  const foot = py + TILE - 4;
  farmerShadow.key = key;
  farmerShadow.caster = cutout(px - 24, py - 36, px + TILE + 24, foot + 4, foot,
    c => drawPlayer(c, px, py, g.player.facing, stride, lead, pose, 0, true, look), farmerShadow.img);
  return farmerShadow.caster;
}

const farmerStep = (view: View) => ({
  lead: (view.strides ?? 0) % 2 ? -1 : 1,
  stride: view.walking ? Math.max(0.02, view.walkPhase ?? 0) : 0,
});

/**
 * The farmer where they stand, a puff of dust at each footfall, then any action pose. Returns where
 * the hands reach. Outdoors the sun gives them their shadow; indoors (`indoors`) a soft one is laid at their feet.
 */
function drawFarmer(ctx: CanvasRenderingContext2D, g: Game, view: View, t: number, screen: Screen, pose: { kind: ActKind; p: number } | null, indoors = false) {
  const wx = screen.sx * W, wy = screen.sy * H;
  const px = (g.player.x - wx) * TILE;
  const py = (g.player.y - wy) * TILE;
  const since = t - view.movedAt;
  if (!view.calm && since >= 0 && since < DUST_MS) {
    dust(ctx, (view.fromX - wx) * TILE + TILE / 2, (view.fromY - wy) * TILE + TILE - 4, since / DUST_MS);
  }
  if (indoors) footShadow(ctx, px, py);
  const { stride, lead } = farmerStep(view);
  return drawPlayer(ctx, px, py, g.player.facing, stride, lead, pose, t, !!view.calm, view.look);
}

/** Inside the farmhouse: the room, its fire and window, the farmer, then the light of the hour. */
function drawIndoors(ctx: CanvasRenderingContext2D, g: Game, view: View, t: number, plate: number, screen: Screen) {
  const scene: RoomScene = {
    day: sunUp(g), sky: g.weather === 'showers' || g.weather === 'snow' ? g.weather : undefined, t, calm: !!view.calm, season: (g.season - 1) % 4,
    keepsakes: g.almanac.keepsakes, fairs: g.fairs, hour: clockMinutes(g) / 60,
  };
  drawRoom(ctx, plate);
  drawRoomLive(ctx, scene);
  drawFacing(ctx, g, t, screen);
  drawFarmer(ctx, g, view, t, screen, null, true);
  drawRoomLight(ctx, scene);
  drawDawn(ctx, { t, season: scene.season as Season, day: scene.day, calm: scene.calm, w: CW, h: CH, dawnAt: view.dawnAt });
}
