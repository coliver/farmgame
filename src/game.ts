// Run state and all rules that mutate it. No DOM here.
import { decorSolid } from './works';
import {
  CROPS, FEASTS, FEAST_ORDER, FIXTURES, FORECASTS, HEIRLOOMS, HOMESTEAD, KEEPSAKES, LAND, LAND_ORDER, QUALITY_NAME, SEASON_NAMES, SHED_ORDER, STARTING_POUCH, TUNING, WEATHER, WEATHER_ODDS, WORKS,
  WORK_ORDER,
  inSeason, packetPrice, seasonCrops,
  type CropId, type Edition, type FeastId, type FixtureId, type ForecastId, type HeirloomId, type KeepsakeId, type LandId, type Quality, type SeasonIdx,
  type WeatherId, type WorkId,
} from './data';
import {
  claim, cropEntries, entryTitle, heirloomEntry, newAlmanac, orderEntry, record, stampOf, yearOfSeason, type Almanac, type EntryId,
} from './almanac';
import { fills, makeOrders, orderTitle, salePrice, saleTotal, type Order, type Produce } from './orders';

// ---------------------------------------------------------------- map

export const W = 20;
export const H = 13;
/** The farm grows to a block of 2 × 2 screens (home, east, south, southeast); plots are indexed across all of it. */
export const FARM_COLS = 2 * W;
export const FARM_ROWS = 2 * H;
/** Where a world tile's plot is in `Game.plots`. */
export const plotIndex = (x: number, y: number) => y * FARM_COLS + x;
/** `brush` is the bramble on land not yet cleared: field once it is. */
export type Tile = 'grass' | 'field' | 'path' | 'tree' | 'house' | 'door' | 'bin' | 'compost' | 'well' | 'pond' | 'brush'
  | 'store' | 'storeDoor' | 'sign' | 'fountain' | 'cottage' | 'orchard' | 'ruin'
  | 'wall' | 'floor' | 'doorway' | 'hearth' | 'bed' | 'shelf' | 'rosettes';
export const FIELD = { x0: 4, x1: 15, y0: 6, y1: 11 };
export const SPAWN = { x: 3, y: 4 };

/** The sides of a screen that are walled by trees; the others are open to the screen beside. */
interface Walls { n?: boolean; e?: boolean; s?: boolean; w?: boolean }
const ALL_WALLS: Walls = { n: true, e: true, s: true, w: true };
/** A blank screen: grass ringed by trees, except on the open sides. */
function blank(walls: Walls = ALL_WALLS): Tile[] {
  const m: Tile[] = new Array(W * H).fill('grass');
  if (walls.n) for (let x = 0; x < W; x++) m[x] = 'tree';
  if (walls.s) for (let x = 0; x < W; x++) m[(H - 1) * W + x] = 'tree';
  if (walls.w) for (let y = 0; y < H; y++) m[y * W] = 'tree';
  if (walls.e) for (let y = 0; y < H; y++) m[y * W + W - 1] = 'tree';
  return m;
}
/**
 * One of the farm's outer screens: open grass where it joins the farm, a ring of woods where it
 * does not, with trees scattered thinly in from the walls. Its wild meadow is bramble until cleared.
 */
function buildFarmOuter(walls: Walls, sx: number, sy: number): Tile[] {
  const m = blank(walls);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const inWood = (walls.n && y <= 3) || (walls.s && y >= H - 4) || (walls.w && x <= 3) || (walls.e && x >= W - 4);
    if (inWood && (x * 7 + y * 13 + sx * 31 + sy * 17) % 5 === 0) m[y * W + x] = 'tree';
  }
  paintLand(m, sx, sy);
  paintLandmark(m, sx, sy);
  return m;
}
/** The pond on the east screen, in its own coordinates: four tiles by two, under the northern woods. */
export const EAST_POND = { x0: 4, x1: 7, y0: 1, y1: 2 };
/** The orchard on the south screen: eight trees in two staggered rows, east of the meadow. */
const ORCHARD: [number, number][] = [[17, 1], [17, 3], [17, 5], [17, 7], [18, 2], [18, 4], [18, 6], [18, 8]];
/** The fallen stone shed on the corner screen: its top-left tile, three wide and two deep. */
export const RUIN = { x: 7, y: 10 };
/** What gives each outer screen a place of its own. All of it is solid; none of it earns anything. */
function paintLandmark(m: Tile[], sx: number, sy: number) {
  const set = (x: number, y: number, t: Tile) => { m[y * W + x] = t; };
  if (sx === 1 && sy === 0) {
    for (let x = EAST_POND.x0 - 1; x <= EAST_POND.x1 + 1; x++) for (let y = 1; y <= EAST_POND.y1 + 1; y++) set(x, y, 'grass');
    for (let x = EAST_POND.x0; x <= EAST_POND.x1; x++) for (let y = EAST_POND.y0; y <= EAST_POND.y1; y++) set(x, y, 'pond');
  } else if (sx === 0 && sy === 1) {
    for (const [x, y] of ORCHARD) set(x, y, 'orchard');
  } else if (sx === 1 && sy === 1) {
    for (let x = RUIN.x; x < RUIN.x + 3; x++) for (let y = RUIN.y; y < RUIN.y + 2; y++) set(x, y, 'ruin');
  }
}
/** Lay bramble over the wild land that lies on the screen at (sx, sy), clearing any trees under it. */
function paintLand(m: Tile[], sx: number, sy: number) {
  for (const l of Object.values(LAND)) {
    for (let x = l.x0; x <= l.x1; x++) for (let y = l.y0; y <= l.y1; y++) {
      if (Math.floor(x / W) === sx && Math.floor(y / H) === sy) m[(y - sy * H) * W + (x - sx * W)] = 'brush';
    }
  }
}
/** The lane's row, which runs on through every screen. */
export const LANE_Y = 4;

function buildFarm(): Tile[] {
  const m = blank({ n: true, w: true }); // open to the east and south, where the farm goes on
  const set = (x: number, y: number, t: Tile) => { m[y * W + x] = t; };
  for (let x = 1; x <= 4; x++) for (let y = 1; y <= 3; y++) set(x, y, 'house');
  set(3, 3, 'door');
  for (let x = 0; x < W - 1; x++) set(x, LANE_Y, 'path'); // out to the west, towards town
  for (let x = 14; x <= 17; x++) for (let y = 1; y <= 2; y++) set(x, y, 'pond');
  set(6, 3, 'bin');
  set(8, 3, 'compost');
  set(16, 3, 'well');
  for (let x = FIELD.x0; x <= FIELD.x1; x++) for (let y = FIELD.y0; y <= FIELD.y1; y++) set(x, y, 'field');
  paintLand(m, 0, 0);
  set(11, 2, 'tree');
  return m;
}

/** The farm's map, in its own coordinates, which are also the world's. */
const MAP = buildFarm();

/**
 * The road's course, as the points its middle passes through, from the east edge to the west:
 * in and out at the lane's row, and between them four long legs up and down the screen with a
 * wobble in each, so the way across is far longer than the screen is wide.
 */
const ROAD_WAY: [number, number][] = [
  [19.5, 4.5], [17.3, 4.5], [16.4, 6.5], [16.6, 10.0], [14.7, 10.4], [13.0, 9.8], [12.6, 6.0], [12.9, 2.3], [11.0, 1.9], [9.3, 2.4],
  [9.4, 6.2], [9.1, 10.0], [7.4, 10.4], [5.7, 9.8], [5.4, 6.0], [5.7, 2.3], [4.0, 1.9], [2.3, 2.4], [2.4, 4.5], [1.0, 4.5], [-0.5, 4.5],
];
/** Round off the corners of a course, a few times over. */
function rounded(way: [number, number][], times: number): [number, number][] {
  let pts = way;
  for (let n = 0; n < times; n++) {
    const next: [number, number][] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      next.push([x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25], [x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75]);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts;
}
export const ROAD_COURSE = rounded(ROAD_WAY, 3);
/** How far from the middle of the way a tile's centre is dirt, and is grass; past that it is woods. */
const ROAD_PATH = 0.75, ROAD_VERGE = 1.05;

/** The distance from a point to a course. */
function awayFrom(course: [number, number][], x: number, y: number) {
  let best = Infinity;
  for (let i = 0; i < course.length - 1; i++) {
    const [x0, y0] = course[i], [x1, y1] = course[i + 1];
    const dx = x1 - x0, dy = y1 - y0;
    const k = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - (x0 + dx * k), y - (y0 + dy * k)));
  }
  return best;
}

/**
 * The road to town: a winding trail through thick woods, so the only way across is the long way
 * round. Dirt down the middle with grass at its edges, trees everywhere else, and a few meadows
 * deep in the woods that cannot be reached. A signpost stands at the farm end.
 */
function buildRoad(): Tile[] {
  const m: Tile[] = new Array(W * H).fill('tree');
  const set = (x: number, y: number, t: Tile) => { m[y * W + x] = t; };
  for (let y = 1; y < H - 1; y++) {
    for (let x = 0; x < W; x++) {
      const d = awayFrom(ROAD_COURSE, x + 0.5, y + 0.5);
      if (d <= ROAD_PATH) set(x, y, 'path');
      else if (d <= ROAD_VERGE) set(x, y, 'grass');
      else if (d > ROAD_VERGE + 1.6 && x > 0 && x < W - 1 && (x * 7 + y * 13) % 5 === 0) set(x, y, 'grass'); // a meadow among the trees
    }
  }
  // the signpost, on the verge beside the way in
  const sign = [[W - 3, LANE_Y - 1], [W - 3, LANE_Y + 2], [W - 4, LANE_Y - 1], [W - 4, LANE_Y + 2]].find(([x, y]) => m[y * W + x] === 'grass');
  if (sign) set(sign[0], sign[1], 'sign');
  return m;
}

/** The town: the store on the lane, a fountain, a few cottages, and the road out east. */
function buildTown(): Tile[] {
  const m = blank();
  const set = (x: number, y: number, t: Tile) => { m[y * W + x] = t; };
  for (let x = 1; x < W; x++) set(x, LANE_Y, 'path');
  for (let x = STORE.x0; x <= STORE.x1; x++) for (let y = STORE.y0; y <= STORE.y1; y++) set(x, y, 'store');
  set(STORE.door.x, STORE.door.y, 'storeDoor');
  set(15, 2, 'fountain');
  for (const [x0, y0] of COTTAGES) for (let x = x0; x < x0 + 3; x++) for (let y = y0; y < y0 + 2; y++) set(x, y, 'cottage');
  for (const [x, y] of [[2, 8], [4, 10], [8, 8], [12, 9], [17, 8], [6, 7], [14, 7], [16, 10]] as const) set(x, y, 'tree');
  set(17, LANE_Y - 1, 'sign');
  return m;
}
/** The store's footprint on the town screen, and the door you face to go in. */
export const STORE = { x0: 7, x1: 12, y0: 1, y1: 3, door: { x: 9, y: 3 } };
/** Cottages along the town's south side, as top-left tiles. */
const COTTAGES: [number, number][] = [[2, 6], [15, 5]];

/**
 * Inside the farmhouse: one room, in the house screen's own coordinates. Walls ring the floor
 * (the back wall three tiles tall), and past them is nothing. The doorway is in the front wall.
 */
export const ROOM = {
  x0: 3, x1: 16, y0: 1, y1: 10, // the walls' outer edge
  floor: { x0: 4, x1: 15, y0: 4, y1: 9 },
  doorway: { x: 10, y: 10 },
  hearth: { x: 4, y: 4 }, // two wide, under the chimney breast
  bed: { x: 14, y: 4 },   // two wide and two long, its head to the back wall
  window: { x: 7 },       // in the back wall, as are the two below
  rosettes: { x: 9 },     // a board with a rosette for each harvest fair
  shelf: { x: 11 },       // two wide: shelves with the keepsakes on them
};
function buildHouse(): Tile[] {
  const m: Tile[] = new Array(W * H).fill('wall');
  const set = (x: number, y: number, t: Tile) => { m[y * W + x] = t; };
  const f = ROOM.floor;
  for (let x = f.x0; x <= f.x1; x++) for (let y = f.y0; y <= f.y1; y++) set(x, y, 'floor');
  set(ROOM.doorway.x, ROOM.doorway.y, 'doorway');
  for (let dx = 0; dx < 2; dx++) {
    set(ROOM.hearth.x + dx, ROOM.hearth.y, 'hearth');
    for (let dy = 0; dy < 2; dy++) set(ROOM.bed.x + dx, ROOM.bed.y + dy, 'bed');
  }
  set(ROOM.rosettes.x, ROOM.floor.y0 - 1, 'rosettes');
  set(ROOM.shelf.x, ROOM.floor.y0 - 1, 'shelf');
  set(ROOM.shelf.x + 1, ROOM.floor.y0 - 1, 'shelf');
  return m;
}

export type ScreenId = 'farm' | 'farmE' | 'farmS' | 'farmSE' | 'road' | 'town' | 'house';
/** One screen of the world: W × H tiles, at screen position (sx, sy). The farm is (0, 0). */
export interface Screen { id: ScreenId; name: string; sx: number; sy: number; tiles: Tile[]; region: 'farm' | ScreenId }
export const SCREENS: Screen[] = [
  { id: 'farm', name: 'The farm', sx: 0, sy: 0, tiles: MAP, region: 'farm' },
  { id: 'farmE', name: 'The east farm', sx: 1, sy: 0, tiles: buildFarmOuter({ n: true, e: true }, 1, 0), region: 'farm' },
  { id: 'farmS', name: 'The south farm', sx: 0, sy: 1, tiles: buildFarmOuter({ w: true, s: true }, 0, 1), region: 'farm' },
  { id: 'farmSE', name: 'The far corner of the farm', sx: 1, sy: 1, tiles: buildFarmOuter({ e: true, s: true }, 1, 1), region: 'farm' },
  { id: 'road', name: 'The road to town', sx: -1, sy: 0, tiles: buildRoad(), region: 'road' },
  { id: 'town', name: 'Town', sx: -2, sy: 0, tiles: buildTown(), region: 'town' },
  // Not beside anything: the farmhouse door leads in, and its doorway leads out.
  { id: 'house', name: 'The farmhouse', sx: 4, sy: 0, tiles: buildHouse(), region: 'house' },
];
const HOUSE = SCREENS.find(s => s.id === 'house')!;
/** Where the farmer stands just inside the door, facing in; and where they wake, by the bed. */
export const INDOORS = { x: HOUSE.sx * W + ROOM.doorway.x, y: HOUSE.sy * H + ROOM.doorway.y - 1 };
export const BEDSIDE = { x: HOUSE.sx * W + ROOM.bed.x, y: HOUSE.sy * H + ROOM.bed.y + 2 };
/** Is a world tile inside the farmhouse? */
export const inHouse = (x: number, y: number) => screenAt(x, y) === HOUSE;
/** The screen a world tile is on, if any. */
export function screenAt(x: number, y: number): Screen | null {
  const sx = Math.floor(x / W), sy = Math.floor(y / H);
  return SCREENS.find(s => s.sx === sx && s.sy === sy) ?? null;
}
/** On the farm, where things can be grown and placed: any of its four screens. */
export const onFarm = (x: number, y: number) => x >= 0 && y >= 0 && x < FARM_COLS && y < FARM_ROWS;
/** Do two world tiles lie in the same region? The view scrolls within one and slides between them. */
export const sameRegion = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  screenAt(a.x, a.y)?.region === screenAt(b.x, b.y)?.region;

/** The world as it was first laid out, before any land was cleared. Off every screen is woods. */
export function tileAt(x: number, y: number): Tile {
  const s = screenAt(x, y);
  return s ? s.tiles[(y - s.sy * H) * W + (x - s.sx * W)] : 'tree';
}
/** The meadow a tile belongs to, if any. */
export function landAt(x: number, y: number): LandId | null {
  for (const l of Object.values(LAND)) if (x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1) return l.id;
  return null;
}
/** The ground on this farm: cleared bramble is field. */
export function groundAt(g: Game, x: number, y: number): Tile {
  const t = tileAt(x, y);
  return t === 'brush' && g.land.includes(landAt(x, y)!) ? 'field' : t;
}

// ---------------------------------------------------------------- state

export interface Seed { uid: number; crop: CropId; edition: Edition }
export interface Growing { seed: Seed; age: number; target: number; ripe: boolean }
export interface Plot { tilled: boolean; richness: 0 | 1 | 2; watered: boolean; crop: Growing | null }
export interface PlacedFixture { id: FixtureId; x: number; y: number }

export type Phase = 'intro' | 'farm' | 'fair' | 'shop';
export type Modal = null | 'ship' | 'compost' | 'store' | 'sleep' | 'help' | 'pouch' | 'restart' | 'farmer' | 'almanac';
export type Dir = 'up' | 'down' | 'left' | 'right';

/** The Cart's changing shelf. Its homestead stock is always there, and is listed by `homestead`. */
export interface ShopItem { kind: 'heirloom' | 'pack'; id: string; cost: number; sold: boolean }
/** Something for the farm itself: land to clear, or a bundle of things to place. */
export interface HomesteadItem { kind: 'land'; id: string; cost: number }
export type PackKind = 'seed' | 'forecast';
export interface PackChoice { kind: PackKind; seeds?: Seed[]; forecasts?: ForecastId[] }

/** The week just ended, shown at the Traveling Cart. `bundle`: the seeds a new season brings. */
export interface WeekSummary { earned: number; filled: number; orders: number; bundle?: Seed[] }

/** The year so far, celebrated at the harvest fair. `best` is the finest produce harvested. */
export interface YearStats {
  earned: number;
  ordersFilled: number;
  harvested: number;
  kinds: CropId[];
  best: { crop: CropId; quality: Quality } | null;
}
/** A harvest fair that has been held. `best` is null for one held before fairs were recorded, or a year with no harvest. */
export interface Fair { year: number; best: YearStats['best'] }
const freshYear = (): YearStats => ({ earned: 0, ordersFilled: 0, harvested: 0, kinds: [], best: null });

/** Something audible that happened. The rules only name it; the entry point plays and clears it. */
export type Cue =
  | 'step' | 'till' | 'untill' | 'lift' | 'plant' | 'water' | 'refill' | 'harvest' | 'fertilise' | 'place' | 'compost'
  | 'forecast' | 'rain' | 'select' | 'deselect' | 'open' | 'deny' | 'redraw'
  | 'newDay' | 'cart' | 'fair'
  | 'coin' | 'pack' | 'choose' | 'sell' | 'order' | 'clear'
  | 'stamp' | 'keepsake' | 'build' | 'feast'
  | 'doorIn' | 'doorOut' | 'shopBell' | 'midnight';

export type Tone = 'info' | 'good' | 'bad' | 'stamp';

export interface Game {
  seed: number;
  rngState: number;
  nextUid: number;
  phase: Phase;
  modal: Modal;

  season: number;
  week: number;          // 1..weeksPerSeason
  dayInWeek: number;
  dayCount: number;
  /** Game minutes since waking. The clock runs in real time while farming (see `tick`). */
  minutes: number;
  /** Game minutes the clock will stand still for, from a Long Day. The name predates the clock. */
  extraDaylight: number;

  weather: WeatherId;    // this week's weather
  orders: Order[];       // this week's board
  weekEarned: number;
  compostLeft: number;

  money: number;
  pouch: Seed[];
  /** The seeds to plant from: one of each crop and edition in the Pouch that grows this season. */
  hand: Seed[];
  selected: number;      // index into hand, -1 none
  basket: Produce[];
  shipSel: number[];     // produce uids selected for shipping, in click order
  heirlooms: HeirloomId[];
  forecasts: ForecastId[];
  /** Things bought for the farm and not yet placed, by kind. */
  shed: Partial<Record<FixtureId, number>>;
  /** The kind R places next. */
  placing: FixtureId | null;
  fixtures: PlacedFixture[];
  /** Land cleared of bramble. */
  land: LandId[];
  /** Feasts hosted, oldest first, each with the year whose fair it closed. */
  feasts: { year: number; size: FeastId }[];
  /** Every harvest fair so far, oldest first, with the year's best produce: a rosette each on the farmhouse wall. */
  fairs: Fair[];
  /** Stages bought of each work. */
  works: Partial<Record<WorkId, number>>;
  fertiliser: number;
  can: number;

  plots: Plot[];         // indexed by plotIndex, only meaningful on field tiles
  player: { x: number; y: number; facing: Dir };

  shop: ShopItem[];
  pack: PackChoice | null;
  summary: WeekSummary | null;

  /** A 'stamp' message is the Almanac's notice, shown apart from the toasts. */
  log: { text: string; tone: Tone; at: number }[];
  stats: { earned: number; ordersFilled: number };
  year: YearStats;
  /** The year just closed, while the harvest fair is on. */
  fair: (YearStats & { year: number }) | null;
  /** The collection book. */
  almanac: Almanac;
  cues: Cue[];
  /** The plot Reza the raccoon raided last night, where his tracks show for the day. Older saves lack it. */
  rezaTrack?: { x: number; y: number } | null;
}

// ---------------------------------------------------------------- rng

function rand(g: Game): number {
  // mulberry32
  let t = (g.rngState = (g.rngState + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** A roll of its own for each night and purpose, so the night's other luck is not moved by it. */
function nightRoll(g: Game, salt: number): number {
  let t = (g.seed ^ Math.imul(g.dayCount + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b)) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(g: Game, arr: readonly T[]): T => arr[Math.floor(rand(g) * arr.length)];
function shuffle<T>(g: Game, arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(g) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------- derived values

const has = (g: Game, h: HeirloomId) => g.heirlooms.includes(h);
export const seasonIdx = (g: Game) => ((g.season - 1) % 4) as SeasonIdx;
export const yearOf = (g: Game) => yearOfSeason(g.season);
/** The season the next week falls in: the Cart sells for it. */
const upcoming = (g: Game) => (g.week >= TUNING.weeksPerSeason ? (seasonIdx(g) + 1) % 4 : seasonIdx(g)) as SeasonIdx;
/** The Pouch's seeds that grow this season: the only ones on offer to plant. */
const seasonSeeds = (g: Game) => g.pouch.filter(s => inSeason(s.crop, seasonIdx(g)));
/** An unripe crop out of its season sleeps: it neither grows nor needs water, and wakes when its season returns. */
export const isDormant = (g: Game, c: Growing) => !c.ripe && !inSeason(c.seed.crop, seasonIdx(g));
/** The name of the next season a crop grows in, counting from the one after now. */
function wakesIn(g: Game, crop: CropId) {
  for (let k = 1; k <= 4; k++) {
    const s = ((seasonIdx(g) + k) % 4) as SeasonIdx;
    if (inSeason(crop, s)) return SEASON_NAMES[s];
  }
  return SEASON_NAMES[seasonIdx(g)];
}
/** Coins added to every produce sold this week. */
export const sellBonus = (g: Game) => (g.weather === 'market' ? 1 : 0);
/** What one produce fetches at the bin today. */
export const priceOf = (g: Game, p: Produce) => salePrice(p, g.heirlooms, sellBonus(g));
/** Game minutes from waking to 2 am: Early Riser wakes at 4 am. */
export const dayLength = (g: Game) => TUNING.dayMinutes + earlyHours(g);
const earlyHours = (g: Game) => (has(g, 'earlyRiser') ? 120 : 0);
/** Real ms per game minute: a week of Long days runs the clock slower. */
export const msPerMinute = (g: Game) =>
  TUNING.msPerMinute * (g.weather === 'long' ? (TUNING.dayMinutes + TUNING.longDays) / TUNING.dayMinutes : 1);
/** When the farmer wakes, in minutes after midnight: 6 am, or 4 am with Early Riser. */
export const wakeAt = (g: Game) => 6 * 60 - earlyHours(g);
/** Minutes after midnight on the clock face: 360 is 6 am, 1560 is 2 am. */
export const clockMinutes = (g: Game) => wakeAt(g) + g.minutes;
/** How far the sun has come: 0 at 6 am, 1 at sunset (8 pm) and after. Before 6 am it is still 0. */
export const sunUp = (g: Game) => Math.min(1, Math.max(0, (clockMinutes(g) - 6 * 60) / TUNING.sunsetMinutes));
export const basketSize = (g: Game) => TUNING.basketSize + (has(g, 'bigBasket') ? 4 : 0);
export const canSize = (g: Game) => (has(g, 'copperCan') ? TUNING.copperCanMax : TUNING.canMax);
/** The produce picked at the bin, in the order it was picked. */
export const selectedProduce = (g: Game): Produce[] =>
  g.shipSel.map(u => g.basket.find(p => p.uid === u)).filter((p): p is Produce => !!p);
/** Orders the produce picked at the bin would fill, as indexes into the board. */
export const fillable = (g: Game): number[] => {
  const sel = selectedProduce(g);
  return g.orders.flatMap((o, i) => (fills(o, sel) ? [i] : []));
};
/** The clock face, in ten-minute steps. */
export const clockText = (g: Game) => {
  const m = Math.floor(clockMinutes(g) / 10) * 10;
  const h = Math.floor(m / 60), mm = m % 60;
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 || h >= 24 ? 'am' : 'pm'}`;
};
export const plotAt = (g: Game, x: number, y: number): Plot | null =>
  groundAt(g, x, y) === 'field' ? g.plots[plotIndex(x, y)] ?? null : null;
export const fixtureAt = (g: Game, x: number, y: number) => g.fixtures.find(f => f.x === x && f.y === y) ?? null;
/** The lane and stepping stones: quicker underfoot. */
export const onPath = (g: Game, x: number, y: number) => tileAt(x, y) === 'path' || fixtureAt(g, x, y)?.id === 'stones';
/**
 * The farmer is at (x, y): the top-left of a figure one tile big, and free to stand anywhere, not
 * only on whole tiles. What bumps into things is their feet, a small box low in the figure.
 */
export const FEET = { x0: 0.2, x1: 0.8, y0: 0.6, y1: 0.95 };
/** The tile a position's feet are standing on. */
export const feetTile = (p: { x: number; y: number }) => ({ x: Math.floor(p.x + 0.5), y: Math.floor(p.y + (FEET.y0 + FEET.y1) / 2) });
export const playerTile = (g: Game) => feetTile(g.player);
/** The tile the farmer faces: the one beside the tile their feet are on. */
export function facingTile(g: Game) {
  const { x, y } = playerTile(g);
  const d = DIRS[g.player.facing];
  return { x: x + d.dx, y: y + d.dy };
}
const DIRS: Record<Dir, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 }, down: { dx: 0, dy: 1 }, left: { dx: -1, dy: 0 }, right: { dx: 1, dy: 0 },
};
const SOLID: Tile[] = ['tree', 'house', 'door', 'bin', 'compost', 'well', 'pond', 'brush', 'store', 'storeDoor', 'sign', 'fountain', 'cottage', 'orchard', 'ruin',
  'wall', 'hearth', 'bed', 'shelf', 'rosettes'];
export const walkable = (g: Game, x: number, y: number) => {
  const f = fixtureAt(g, x, y);
  return !SOLID.includes(groundAt(g, x, y)) && !(f && FIXTURES[f.id].solid) && !decorSolid(g.works, x, y);
};
/** Grass or untilled field on the farm, with nothing on it: where a fixture can go. */
export function buildable(g: Game, x: number, y: number) {
  if (!onFarm(x, y)) return false;
  const t = groundAt(g, x, y);
  if (t !== 'grass' && t !== 'field') return false;
  if (decorSolid(g.works, x, y)) return false;
  if (t === 'field' && plotAt(g, x, y)!.tilled) return false;
  return !fixtureAt(g, x, y) && !underFeet(g.player.x, g.player.y, x, y);
}
/** Do feet at (px, py) reach into tile (x, y)? */
function underFeet(px: number, py: number, x: number, y: number) {
  return px + FEET.x1 > x && px + FEET.x0 < x + 1 && py + FEET.y1 > y && py + FEET.y0 < y + 1;
}

// ---------------------------------------------------------------- messages

export function say(g: Game, text: string, tone: Tone = 'info') {
  g.log.push({ text, tone, at: performance.now() });
  if (g.log.length > 6) g.log.shift();
}

const cue = (g: Game, c: Cue) => { g.cues.push(c); };
/** An action was refused: say why and sound it. */
function deny(g: Game, text: string, tone: 'info' | 'bad' = 'bad') {
  say(g, text, tone);
  cue(g, 'deny');
}

// ---------------------------------------------------------------- run lifecycle

export function newRun(seed = Date.now() >>> 0): Game {
  const g: Game = {
    seed, rngState: seed, nextUid: 1, phase: 'intro', modal: null,
    season: 1, week: 1, dayInWeek: 1, dayCount: 1, minutes: 0, extraDaylight: 0,
    weather: 'fair', orders: [], weekEarned: 0, compostLeft: 0,
    money: TUNING.startMoney, pouch: [], hand: [], selected: 0,
    basket: [], shipSel: [], heirlooms: [], forecasts: [], shed: {}, placing: null, fixtures: [], land: [], works: {}, feasts: [], fairs: [],
    fertiliser: 0, can: TUNING.canMax,
    plots: Array.from({ length: FARM_COLS * FARM_ROWS }, () => ({ tilled: false, richness: 0 as const, watered: false, crop: null })),
    player: { ...SPAWN, facing: 'down' },
    shop: [], pack: null, summary: null,
    log: [], stats: { earned: 0, ordersFilled: 0 }, year: freshYear(), fair: null, almanac: newAlmanac(), cues: [],
  };
  g.pouch = STARTING_POUCH.map(crop => newSeed(g, crop, 'none'));
  g.forecasts = ['rain'];
  startWeek(g);
  g.player = { ...SPAWN, facing: 'down' }; // the very first morning starts outside, at the door
  return g;
}
function newSeed(g: Game, crop: CropId, edition: Edition): Seed {
  return { uid: g.nextUid++, crop, edition };
}

function startWeek(g: Game) {
  g.weather = g.dayCount <= 1 ? 'fair' : rollWeather(g);
  g.orders = makeOrders(g.pouch, seasonIdx(g), () => rand(g));
  g.weekEarned = 0;
  g.compostLeft = TUNING.compostCharges;
  g.dayInWeek = 1;
  morning(g);
  if (g.weather !== 'fair') say(g, `${WEATHER[g.weather].name} this week. ${WEATHER[g.weather].text}.`);
}

/** Dev menu switches. Not part of a run, so they are never saved. */
export const cheats = { freeTime: false };

/**
 * Dev menu: move the calendar to a day. That week starts afresh (weather, board, hand) and the
 * farm is on its morning; crops and money are left as they are.
 */
export function setCalendar(g: Game, season: number, week: number, day: number) {
  g.season = Math.max(1, Math.floor(season));
  g.week = Math.min(TUNING.weeksPerSeason, Math.max(1, Math.floor(week)));
  day = Math.min(TUNING.weekDays, Math.max(1, Math.floor(day)));
  g.dayCount = ((g.season - 1) * TUNING.weeksPerSeason + g.week - 1) * TUNING.weekDays + day;
  g.phase = 'farm'; g.modal = null; g.pack = null; g.summary = null; g.fair = null;
  startWeek(g);
  g.dayInWeek = day;
}

function rollWeather(g: Game): WeatherId {
  const odds = Object.entries(WEATHER_ODDS[seasonIdx(g)]) as [WeatherId, number][];
  let r = rand(g) * odds.reduce((sum, [, w]) => sum + w, 0);
  for (const [id, w] of odds) if ((r -= w) < 0) return id;
  return 'fair';
}

/** Showers and snow water the whole field each morning. */
const wetWeather = (g: Game) => g.weather === 'showers' || g.weather === 'snow';

function morning(g: Game) {
  g.minutes = 0;
  g.extraDaylight = 0;
  g.player = { ...BEDSIDE, facing: 'down' };
  if (wetWeather(g)) for (const p of g.plots) if (p.tilled) p.watered = true;
  refreshHand(g);
  lendSeeds(g);
}

/**
 * Lay out the seeds to pick from: one of each crop and edition in the Pouch that grows this season,
 * in the Almanac's order. Each planting spends one, so a kind drops out when its last is sown. The
 * pick stays on the same kind where it can.
 */
export function refreshHand(g: Game) {
  const kept = g.hand[g.selected];
  const order = Object.keys(CROPS);
  const seen = new Set<string>();
  g.hand = seasonSeeds(g)
    .filter(s => { const k = `${s.crop}/${s.edition}`; return !seen.has(k) && !!seen.add(k); })
    .sort((a, b) => order.indexOf(a.crop) - order.indexOf(b.crop));
  const at = kept ? g.hand.findIndex(s => s.uid === kept.uid || (s.crop === kept.crop && s.edition === kept.edition)) : -1;
  g.selected = at >= 0 ? at : g.hand.length ? Math.min(Math.max(g.selected, 0), g.hand.length - 1) : -1;
}

// ---------------------------------------------------------------- time

/** Is the clock running? Only while farming with no panel open, and not while the dev menu stops it. */
const clockRuns = (g: Game) => g.phase === 'farm' && !g.modal && !cheats.freeTime;

/**
 * Let `ms` of real time pass. A Long Day's still time is used first. Midnight brings a reminder,
 * and at 2 am the farmer goes home to bed.
 */
export function tick(g: Game, ms: number) {
  if (!clockRuns(g) || ms <= 0) return;
  let mins = ms / msPerMinute(g);
  const still = Math.min(g.extraDaylight, mins);
  g.extraDaylight -= still; mins -= still;
  if (mins <= 0) return;
  const midnight = 24 * 60 - wakeAt(g);
  const before = g.minutes;
  g.minutes = Math.min(dayLength(g), g.minutes + mins);
  if (before < midnight && g.minutes >= midnight && g.minutes < dayLength(g)) {
    cue(g, 'midnight');
    say(g, 'Midnight. Bed soon: the day ends at 2 am.');
  }
  if (g.minutes >= dayLength(g)) {
    say(g, 'It is 2 am. You head home to bed.');
    sleep(g);
  }
}

/** A farming action: it lands at once and costs no clock time, only the moment its pose takes. */
function spend(g: Game, effect: () => void) {
  if (g.minutes >= dayLength(g)) return;
  effect();
}

// ---------------------------------------------------------------- actions: movement

/**
 * Hop one whole tile, standing square on it. The farmer's own walking is `walkBy`; this is for
 * placing them, and for the simulated player, which plans its walks tile by tile.
 */
export function move(g: Game, dir: Dir): boolean {
  g.player.facing = dir;
  const d = DIRS[dir];
  const t = playerTile(g);
  const nx = t.x + d.dx, ny = t.y + d.dy;
  if (dir === 'up' && tileAt(nx, ny) === 'door') { goInside(g); return true; }
  if (!walkable(g, nx, ny)) return false;
  spend(g, () => {
    g.player.x = nx; g.player.y = ny;
    cue(g, 'step');
  });
  throughDoorway(g);
  return true;
}

/** What is on the keepsake shelf, and how many are still to earn. */
function shelfText(g: Game) {
  const have = KEEPSAKES.filter(k => g.almanac.keepsakes.includes(k));
  if (!have.length) return 'The keepsake shelf is empty. Complete a set in the Almanac to earn one.';
  const left = KEEPSAKES.length - have.length;
  const names = have.map(k => FIXTURES[k].name);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `On the shelf: ${list}. ${left ? `${left} more to earn in the Almanac.` : 'Every keepsake is here.'}`;
}
/** The newest rosettes on the board, and what won best in show. */
function rosettesText(g: Game) {
  if (!g.fairs.length) return 'No rosettes yet. One is pinned up after each harvest fair.';
  return g.fairs.slice(-3).reverse().map(f => f.best
    ? `Year ${f.year}: best in show, a ${QUALITY_NAME[f.best.quality]} ${CROPS[f.best.crop].name}.`
    : `Year ${f.year}: a rosette from the fair.`).join(' ');
}

/** Step in at the farmhouse door, facing into the room. */
function goInside(g: Game) {
  g.player = { ...INDOORS, facing: 'up' };
  cue(g, 'doorIn');
}
/** Feet on the farmhouse doorway: out onto the lane in front of the door, facing away from it. */
function throughDoorway(g: Game): boolean {
  const at = playerTile(g);
  if (tileAt(at.x, at.y) !== 'doorway') return false;
  g.player = { ...SPAWN, facing: 'down' };
  cue(g, 'doorOut');
  return true;
}

/** How fast the farmer walks where they stand, in tiles a second. */
export function walkSpeed(g: Game) {
  const t = playerTile(g);
  return TUNING.walkSpeed * (onPath(g, t.x, t.y) ? TUNING.pathBoost : 1);
}

/** Would feet at (x, y) be standing in anything solid? */
function blockedAt(g: Game, x: number, y: number) {
  // touching a tile's edge is not being in it
  const e = 1e-6;
  for (let ty = Math.floor(y + FEET.y0 + e); ty <= Math.floor(y + FEET.y1 - e); ty++) {
    for (let tx = Math.floor(x + FEET.x0 + e); tx <= Math.floor(x + FEET.x1 - e); tx++) {
      if (!walkable(g, tx, ty)) return true;
    }
  }
  return false;
}

/** The farthest the farmer moves in one small step, so nothing is walked through. */
const SUBSTEP = 0.1;
/** How far off a gap's middle the farmer may be and still be nudged into it. */
const NUDGE = 0.34;

/**
 * Walk in the direction (vx, vy) for `ms` of real time, at the farmer's walking speed whatever
 * the push (a diagonal is no quicker). They slide along walls, and are nudged into a gap whose
 * edge they just clip, as at a door. They turn to face the way they go. Returns the distance
 * walked, in tiles, which is less than the speed allows when something is in the way.
 */
export function walkBy(g: Game, vx: number, vy: number, ms: number): number {
  const len = Math.hypot(vx, vy);
  if (!len || ms <= 0) return 0;
  const ux = vx / len, uy = vy / len;
  const p = g.player;
  if (Math.abs(ux) > Math.abs(uy) + 1e-6) p.facing = ux < 0 ? 'left' : 'right';
  else if (Math.abs(uy) > Math.abs(ux) + 1e-6) p.facing = uy < 0 ? 'up' : 'down';
  else if (p.facing !== (ux < 0 ? 'left' : 'right') && p.facing !== (uy < 0 ? 'up' : 'down')) p.facing = ux < 0 ? 'left' : 'right';

  let left = walkSpeed(g) * ms / 1000, walked = 0;
  while (left > 1e-9) {
    const s = Math.min(SUBSTEP, left);
    left -= s;
    const x0 = p.x, y0 = p.y;
    if (ux) {
      if (!slide(g, 'x', ux * s) && !uy) nudge(g, 'y', s, ux);
    }
    if (uy) {
      if (!slide(g, 'y', uy * s) && !ux) nudge(g, 'x', s, uy);
    }
    walked += Math.hypot(p.x - x0, p.y - y0);
    if (throughDoorway(g)) return walked; // out of the door: the walk ends there
  }
  // pressing on into the farmhouse door opens it
  const ahead = facingTile(g);
  if (walked < 1e-3 && p.facing === 'up' && uy < 0 && tileAt(ahead.x, ahead.y) === 'door') goInside(g);
  return walked;
}

/**
 * Move along one axis by `d`, or as far as is clear, so they stop against a wall, not short of it.
 * Returns whether they moved at all.
 */
function slide(g: Game, axis: 'x' | 'y', d: number): boolean {
  const p = g.player;
  for (let k = 0; k < 6; k++, d /= 2) {
    const x = axis === 'x' ? p.x + d : p.x, y = axis === 'y' ? p.y + d : p.y;
    if (!blockedAt(g, x, y)) { p.x = x; p.y = y; return true; }
  }
  return false;
}

/** Blocked going along one axis, with a gap just to one side: slide towards its middle. */
function nudge(g: Game, axis: 'x' | 'y', s: number, dir: number) {
  const p = g.player;
  const here = axis === 'x' ? p.x : p.y;
  const edge = Math.round(here); // the tile line the figure is nearest
  const off = edge - here;
  if (Math.abs(off) > NUDGE || Math.abs(off) < 1e-6) return;
  const step = Math.sign(off) * Math.min(s, Math.abs(off));
  const tx = axis === 'x' ? p.x + step : p.x, ty = axis === 'y' ? p.y + step : p.y;
  // only if, squared up, the way ahead is clear
  const ax = axis === 'x' ? edge : p.x, ay = axis === 'y' ? edge : p.y;
  const ahead = axis === 'x' ? blockedAt(g, ax, p.y + dir * s) : blockedAt(g, p.x + dir * s, ay);
  if (!blockedAt(g, tx, ty) && !ahead) { p.x = tx; p.y = ty; }
}

// ---------------------------------------------------------------- actions: farming

/** The meadow that the Cart clears next, if any is left. */
const nextLand = (g: Game) => LAND_ORDER.find(l => !g.land.includes(l)) ?? null;

export function interact(g: Game) {
  const { x, y } = facingTile(g);
  const t = tileAt(x, y);
  if (t === 'door') { goInside(g); return; }
  if (t === 'bed') { g.modal = 'sleep'; cue(g, 'open'); return; }
  if (t === 'shelf') { cue(g, 'select'); say(g, shelfText(g)); return; }
  if (t === 'rosettes') { cue(g, 'select'); say(g, rosettesText(g)); return; }
  if (t === 'bin') { g.modal = 'ship'; g.shipSel = []; cue(g, 'open'); return; }
  if (t === 'storeDoor') { g.modal = 'store'; cue(g, 'shopBell'); return; }
  if (t === 'compost') { g.modal = 'compost'; cue(g, 'open'); return; }
  if (t === 'well' || t === 'pond') {
    if (g.can >= canSize(g)) { deny(g, 'The watering can is already full.', 'info'); return; }
    spend(g, () => { g.can = canSize(g); cue(g, 'refill'); say(g, 'Watering can refilled.'); });
    return;
  }
  if (t === 'orchard') {
    cue(g, 'select');
    say(g, ['Apple blossom.', 'Small green apples.', 'Ripe apples, only for looking at.', 'Bare boughs.'][seasonIdx(g)]);
    return;
  }
  if (t === 'ruin') { cue(g, 'select'); say(g, 'A stone shed, long fallen in.'); return; }
  if (groundAt(g, x, y) === 'brush') {
    cue(g, 'select');
    say(g, `Bramble. The Traveling Cart can have the ${LAND[landAt(x, y)!].name.toLowerCase()} cleared.`);
    return;
  }
  const fx = fixtureAt(g, x, y);
  if (fx) { cue(g, 'select'); say(g, `${FIXTURES[fx.id].name}. U lifts it, to place again.`); return; }
  const plot = plotAt(g, x, y);
  if (!plot) return;

  if (!plot.tilled) {
    spend(g, () => {
      plot.tilled = true;
      // the Golden Hoe turns the two plots beyond as well
      if (has(g, 'goldenHoe')) {
        const d = DIRS[g.player.facing];
        for (let i = 1; i <= 2; i++) {
          const p = plotAt(g, x + d.dx * i, y + d.dy * i);
          if (p && !p.tilled && !fixtureAt(g, x + d.dx * i, y + d.dy * i)) p.tilled = true;
        }
      }
      cue(g, 'till');
    });
    return;
  }
  if (!plot.crop) {
    const seed = g.hand[g.selected];
    if (!seed) { deny(g, 'No seed to plant. Buy a packet at the store in town, or save a seed from produce at the compost heap.'); return; }
    spend(g, () => {
      plot.crop = { seed, age: 0, target: CROPS[seed.crop].days, ripe: false };
      g.pouch = g.pouch.filter(x => x !== seed);
      refreshHand(g);
      cue(g, 'plant');
    });
    return;
  }
  if (plot.crop.ripe) {
    if (g.basket.length >= basketSize(g)) deny(g, 'Your basket is full. Ship or compost something first.');
    else spend(g, () => harvest(g, plot));
    return;
  }
  if (isDormant(g, plot.crop)) {
    cue(g, 'select');
    say(g, `${CROPS[plot.crop.seed.crop].name} sleeps until ${wakesIn(g, plot.crop.seed.crop)}. U pulls it up.`);
    return;
  }
  if (!plot.watered) {
    if (g.can <= 0) { deny(g, 'The can is empty. Refill it at the well.'); return; }
    spend(g, () => { plot.watered = true; g.can--; cue(g, 'water'); });
    return;
  }
  const left = plot.crop.target - plot.crop.age;
  cue(g, 'select');
  say(g, `${CROPS[plot.crop.seed.crop].name}: ripe in ${left} day${left === 1 ? '' : 's'}.`);
}

/** What E would do on the facing tile, before doing it. */
export interface ActionPreview {
  label: string;
  /** 'go' does something; 'info' only tells you something; 'blocked' is refused and says why. */
  kind: 'go' | 'info' | 'blocked';
}

/** Mirrors `interact` branch for branch, without changing anything. */
export function previewAction(g: Game): ActionPreview | null {
  const { x, y } = facingTile(g);
  const t = tileAt(x, y);
  const go = (label: string): ActionPreview => ({ label, kind: 'go' });
  const say = (label: string, kind: 'info' | 'blocked' = 'info'): ActionPreview => ({ label, kind });

  if (t === 'door') return say('Go inside');
  if (t === 'bed') return say('Sleep');
  if (t === 'shelf') return say(`Keepsakes, ${g.almanac.keepsakes.length} of ${KEEPSAKES.length}`);
  if (t === 'rosettes') return say(g.fairs.length ? `Fair rosettes, ${g.fairs.length}` : 'No rosettes yet');
  if (t === 'bin') return say('Sell produce');
  if (t === 'storeDoor') return say('Go into the store');
  if (t === 'compost') return say('Compost');
  if (t === 'well' || t === 'pond') return g.can >= canSize(g) ? say('The can is full') : go('Refill the can');
  if (groundAt(g, x, y) === 'brush') return say('Bramble');
  const fx = fixtureAt(g, x, y);
  if (fx) return say(FIXTURES[fx.id].name);
  const plot = plotAt(g, x, y);
  if (!plot) return null;
  if (!plot.tilled) return go('Till');
  if (!plot.crop) {
    const seed = g.hand[g.selected];
    return seed ? go(`Plant ${CROPS[seed.crop].name}`) : say('No seed in hand', 'blocked');
  }
  const name = CROPS[plot.crop.seed.crop].name;
  if (plot.crop.ripe) {
    return g.basket.length >= basketSize(g) ? say('Basket full', 'blocked') : go(`Harvest ${name}`);
  }
  if (isDormant(g, plot.crop)) return say(`${name} sleeps until ${wakesIn(g, plot.crop.seed.crop)}`);
  if (!plot.watered) {
    return g.can <= 0 ? say('Can empty: refill at the well', 'blocked')
      : go(`Water ${name}`);
  }
  const left = plot.crop.target - plot.crop.age;
  return say(`${name}: ripe in ${left} day${left === 1 ? '' : 's'}`);
}

function harvest(g: Game, plot: Plot) {
  const crop = plot.crop!;
  const def = CROPS[crop.seed.crop];
  const room = basketSize(g) - g.basket.length;
  cue(g, 'harvest');
  let count = 1;
  if (crop.seed.edition === 'twin') count++;
  if (def.id === 'potato' && rand(g) < 0.25) count++;
  count = Math.min(count, room);
  const plenty = has(g, 'hornOfPlenty') && rand(g) < TUNING.plentyChance && count < room;
  if (plenty) count++;
  let quality: Quality = crop.seed.edition === 'iridium' ? 3 : plot.richness;
  const lucky = quality < 3 && has(g, 'luckyClover') && rand(g) < 0.25;
  if (lucky) quality = (quality + 1) as Quality;
  for (let i = 0; i < count; i++) g.basket.push({ uid: g.nextUid++, crop: def.id, quality });
  noteHarvest(g, def.id, quality, count);
  let msg = `Harvested ${count > 1 ? count + '× ' : ''}${def.name}.`;
  if (lucky) msg += ' Lucky Clover: a quality higher!';
  if (plenty) msg += ' Horn of Plenty: one more!';
  if (crop.seed.edition === 'gold') { bank(g, 2); msg += ' +$2'; cue(g, 'coin'); }
  say(g, msg, 'good');
  g.almanac.harvested[def.id] = (g.almanac.harvested[def.id] ?? 0) + count;
  enter(g, cropEntries(def.id, quality));
  const regrow = crop.seed.edition === 'perennial' ? 2 : def.regrow;
  if (regrow) { crop.age = 0; crop.target = regrow; crop.ripe = false; }
  else plot.crop = null;
}

function noteHarvest(g: Game, crop: CropId, quality: Quality, count: number) {
  const y = g.year;
  y.harvested += count;
  if (!y.kinds.includes(crop)) y.kinds.push(crop);
  const worth = (c: CropId, q: Quality) => salePrice({ uid: 0, crop: c, quality: q }, []);
  if (!y.best || worth(crop, quality) > worth(y.best.crop, y.best.quality)) y.best = { crop, quality };
}

// ---------------------------------------------------------------- the almanac

/** Write what was just found into the book, with a notice if any of it is new, and hand over any
 *  keepsake it completes. */
function enter(g: Game, entries: EntryId[]) {
  const added = record(g.almanac, entries, g.season);
  if (!added.length) return;
  cue(g, 'stamp');
  // the last of a crop's new marks is its highest quality
  say(g, `Almanac: ${entryTitle(added[added.length - 1])} written in.`, 'stamp');
  for (const set of claim(g.almanac)) {
    giveKeepsake(g, set.keepsake);
    cue(g, 'keepsake');
    say(g, `${set.goal}: the ${FIXTURES[set.keepsake].name} waits in your shed.`, 'stamp');
  }
}

function giveKeepsake(g: Game, id: KeepsakeId) {
  g.shed[id] = (g.shed[id] ?? 0) + 1;
  g.placing ??= id;
}

/**
 * Begin the book of a farm that kept none, from what the farm can still show: its heirlooms, the
 * produce in its Basket, this year's crops and best in show (and the year at the fair, if one is
 * on), and the orders filled this week. These entries carry no date. Older finds were never noted.
 */
export function beginAlmanac(g: Game) {
  const years = [g.year, g.fair].flatMap(y => (y ? [y] : []));
  record(g.almanac, [
    ...g.heirlooms.map(heirloomEntry),
    ...g.basket.flatMap(p => cropEntries(p.crop, p.quality)),
    ...years.flatMap(y => [
      ...y.kinds.flatMap(c => cropEntries(c, 0)),
      ...(y.best ? cropEntries(y.best.crop, y.best.quality) : []),
    ]),
    ...g.orders.filter(o => o.filled).map(o => orderEntry(stampOf(o))),
  ], 0);
  for (const set of claim(g.almanac)) giveKeepsake(g, set.keepsake);
}

/** The book has been read: nothing in it is new any more. */
export function seeAlmanac(g: Game) { g.almanac.fresh = []; }

export function fertilise(g: Game) {
  const { x, y } = facingTile(g);
  const plot = plotAt(g, x, y);
  if (!plot || !plot.tilled) { deny(g, 'Face a tilled plot to fertilise it.', 'info'); return; }
  if (g.fertiliser <= 0) { deny(g, 'No fertiliser. Compost seeds or produce to make some.'); return; }
  if (plot.richness >= 2) { deny(g, 'This soil is as rich as it gets.', 'info'); return; }
  spend(g, () => {
    plot.richness = (plot.richness + 1) as 1 | 2;
    g.fertiliser--;
    cue(g, 'fertilise');
    say(g, `Soil enriched: produce here will be ${plot.richness === 1 ? 'Silver' : 'Gold'}.`, 'good');
  });
}

/**
 * U on the facing tile. A fixture is lifted back into the shed, for nothing. An empty tilled plot
 * turns back to grass, so a fixture can go there; the soil keeps its richness. A crop sleeping out
 * of season is pulled up; its seed was never spent, so nothing is lost.
 */
export function untill(g: Game) {
  const { x, y } = facingTile(g);
  const fx = fixtureAt(g, x, y);
  if (fx) { lift(g, fx); return; }
  const plot = plotAt(g, x, y);
  if (!plot || !plot.tilled) { deny(g, 'Face a tilled plot to un-till it, or something you placed to lift it.', 'info'); return; }
  if (plot.crop && isDormant(g, plot.crop)) {
    const name = CROPS[plot.crop.seed.crop].name;
    spend(g, () => {
      plot.crop = null;
      cue(g, 'untill');
      say(g, `${name} pulled up. Its seed is still in your Pouch.`);
    });
    return;
  }
  if (plot.crop) { deny(g, 'Something is growing here. Only empty plots can be un-tilled.'); return; }
  spend(g, () => {
    plot.tilled = false;
    plot.watered = false;
    cue(g, 'untill');
  });
}

/** Kinds in the shed: the Cart's, in its order, then keepsakes. */
export const shedKinds = (g: Game) => SHED_ORDER.filter(id => (g.shed[id] ?? 0) > 0);

export function placeFixture(g: Game) {
  const id = g.placing;
  if (!id || !g.shed[id]) { deny(g, 'Nothing to place. The store in town sells things for the farm.', 'info'); return; }
  const { x, y } = facingTile(g);
  if (!buildable(g, x, y)) { deny(g, 'Things go on grass or untilled field, with nothing on it.', 'info'); return; }
  g.fixtures.push({ id, x, y });
  g.shed[id]!--;
  if (!g.shed[id]) { delete g.shed[id]; g.placing = shedKinds(g)[0] ?? null; }
  cue(g, 'place');
}

/** Back into the shed, and chosen, so R puts it straight down somewhere else. It costs no daylight. */
function lift(g: Game, f: PlacedFixture) {
  g.fixtures = g.fixtures.filter(o => o !== f);
  g.shed[f.id] = (g.shed[f.id] ?? 0) + 1;
  g.placing = f.id;
  cue(g, 'lift');
}

/** Choose what R places: a kind by name, or step through the shed's kinds. */
export function choosePlacing(g: Game, id: FixtureId) {
  if (g.shed[id]) { g.placing = id; cue(g, 'select'); }
}
export function cyclePlacing(g: Game, step = 1) {
  const kinds = shedKinds(g);
  if (kinds.length < 2) return;
  const i = g.placing ? kinds.indexOf(g.placing) : -1;
  g.placing = kinds[(i + step + kinds.length) % kinds.length];
  cue(g, 'select');
}

export function selectSeed(g: Game, i: number) {
  if (i >= 0 && i < g.hand.length) { g.selected = i; cue(g, 'select'); }
}

export function useForecast(g: Game, slot: number) {
  const f = g.forecasts[slot];
  if (!f) return;
  const seed = g.hand[g.selected];
  const consume = () => { g.forecasts.splice(slot, 1); cue(g, f === 'rain' ? 'rain' : 'forecast'); say(g, `${FORECASTS[f].name} used.`, 'good'); };
  switch (f) {
    case 'rain':
      for (let i = 0; i < g.plots.length; i++) if (g.plots[i].tilled) g.plots[i].watered = true;
      return consume();
    case 'heatwave':
      for (const p of g.plots) if (p.crop && !p.crop.ripe && !isDormant(g, p.crop)) { p.crop.age++; p.crop.ripe = p.crop.age >= p.crop.target; }
      return consume();
    case 'longDay':
      g.extraDaylight += 180; return consume();
    case 'lightning':
    case 'twinMoon':
    case 'hardFrost':
      if (!seed) { deny(g, 'Select a seed first.'); return; }
      if (f === 'hardFrost') {
        g.pouch = g.pouch.filter(s => s.uid !== seed.uid);
      } else seed.edition = f === 'lightning' ? 'gold' : 'twin';
      refreshHand(g);
      return consume();
  }
}

// ---------------------------------------------------------------- the shipping bin & compost

export function toggleShip(g: Game, uid: number) {
  const i = g.shipSel.indexOf(uid);
  if (i >= 0) { g.shipSel.splice(i, 1); cue(g, 'deselect'); }
  else if (g.basket.some(p => p.uid === uid)) { g.shipSel.push(uid); cue(g, 'select'); }
}

/** Take the picked produce out of the basket. */
function takeSelected(g: Game): Produce[] {
  const sel = selectedProduce(g);
  g.basket = g.basket.filter(p => !g.shipSel.includes(p.uid));
  g.shipSel = [];
  return sel;
}

/** Coins into the purse, counted in the farm's and the year's earnings. */
function bank(g: Game, coins: number) {
  g.money += coins;
  g.stats.earned += coins;
  g.year.earned += coins;
}

/** Coins from a sale or an order, which the week's tally counts too. */
function earn(g: Game, coins: number) {
  bank(g, coins);
  g.weekEarned += coins;
}

/** Sell the picked produce. Returns the coins it fetched, 0 if nothing was picked. */
export function sellSelected(g: Game): number {
  if (!g.shipSel.length) return 0;
  const sold = takeSelected(g);
  const coins = saleTotal(sold, g.heirlooms, sellBonus(g));
  earn(g, coins);
  cue(g, 'sell');
  say(g, `Sold ${sold.length} produce for $${coins}.`, 'good');
  return coins;
}

/** Sell the whole basket, whatever is picked. Returns the coins it fetched. */
export function sellAll(g: Game): number {
  g.shipSel = g.basket.map(p => p.uid);
  return sellSelected(g);
}

/** Fill order `i` with the picked produce, if it fills it exactly. */
export function fillOrder(g: Game, i: number): boolean {
  const o = g.orders[i];
  if (!o || !fills(o, selectedProduce(g))) { deny(g, 'That produce does not fill this order.', 'info'); return false; }
  takeSelected(g);
  o.filled = true;
  earn(g, o.reward);
  g.stats.ordersFilled++;
  g.year.ordersFilled++;
  if (o.seed) { g.pouch.push(newSeed(g, o.seed, 'none')); refreshHand(g); }
  cue(g, 'order');
  say(g, `Order filled: ${orderTitle(o)}. +$${o.reward}${o.seed ? `, and a ${CROPS[o.seed].name} seed for your Pouch` : ''}.`, 'good');
  enter(g, [orderEntry(stampOf(o))]);
  return true;
}

export function compostSeed(g: Game, i: number) {
  if (g.compostLeft <= 0) { deny(g, 'No compost charges left this week.'); return; }
  const s = g.hand[i];
  if (!s) return;
  g.pouch = g.pouch.filter(x => x !== s);
  g.compostLeft--; g.fertiliser++;
  cue(g, 'compost');
  refreshHand(g);
  say(g, `Composted a ${CROPS[s.crop].name} seed. +1 fertiliser.`, 'good');
}

/** Takes one produce out of the basket, and out of the shipping selection with it. */
function takeFromBasket(g: Game, uid: number) {
  const i = g.basket.findIndex(p => p.uid === uid);
  if (i < 0) return null;
  g.shipSel = g.shipSel.filter(u => u !== uid);
  return g.basket.splice(i, 1)[0];
}

export function compostProduce(g: Game, uid: number) {
  if (g.compostLeft <= 0) { deny(g, 'No compost charges left this week.'); return; }
  const p = takeFromBasket(g, uid);
  if (!p) return;
  g.compostLeft--; g.fertiliser++;
  cue(g, 'compost');
  say(g, `Composted ${CROPS[p.crop].name}. +1 fertiliser.`, 'good');
}

/** Buy a packet from the store's shelf: only seeds that grow this season. */
export function buySeeds(g: Game, crop: CropId): boolean {
  if (!CROPS[crop] || !inSeason(crop, seasonIdx(g))) { deny(g, 'That does not grow this season.', 'info'); return false; }
  const cost = packetPrice(crop);
  if (g.money < cost) { deny(g, `A packet of ${CROPS[crop].name} seed costs $${cost}.`, 'info'); return false; }
  g.money -= cost;
  for (let i = 0; i < TUNING.packet; i++) g.pouch.push(newSeed(g, crop, 'none'));
  refreshHand(g);
  cue(g, 'coin');
  say(g, `A packet of ${CROPS[crop].name} seed: ${TUNING.packet} seeds for $${cost}.`, 'good');
  return true;
}

/** At the compost heap, one produce goes back to being one seed. It uses no charge, but it is a poor price for the crop. */
export function saveSeed(g: Game, uid: number) {
  const p = takeFromBasket(g, uid);
  if (!p) return;
  g.pouch.push(newSeed(g, p.crop, 'none'));
  refreshHand(g);
  cue(g, 'harvest');
  say(g, `Saved a ${CROPS[p.crop].name} seed from the harvest.`, 'good');
}

/**
 * The cozy floor: with nothing to plant, nothing growing, nothing to sell and too little for the
 * cheapest packet, a neighbour leaves a packet by the gate, so a farm can never run dry for good.
 */
function lendSeeds(g: Game) {
  if (g.hand.length || g.basket.length || g.plots.some(p => p.crop && !isDormant(g, p.crop))) return;
  const cheapest = seasonCrops(seasonIdx(g)).reduce((a, b) => (packetPrice(b) < packetPrice(a) ? b : a));
  if (g.money >= packetPrice(cheapest)) return;
  for (let i = 0; i < TUNING.packet; i++) g.pouch.push(newSeed(g, cheapest, 'none'));
  refreshHand(g);
  say(g, `A neighbour has left a packet of ${CROPS[cheapest].name} seed by the gate.`, 'good');
}

// ---------------------------------------------------------------- night

/**
 * The plots Reza the raccoon can reach: he comes out of the woods at the farm's edge and goes
 * anywhere but through a fence, slipping between two fences that touch only at a corner, as no
 * rail joins them.
 */
export function rezaReaches(g: Game): boolean[] {
  const seen: boolean[] = new Array(FARM_COLS * FARM_ROWS).fill(false);
  const fenced = (x: number, y: number) => fixtureAt(g, x, y)?.id === 'fence';
  const todo: [number, number][] = [];
  const visit = (x: number, y: number) => {
    if (!onFarm(x, y) || seen[plotIndex(x, y)] || fenced(x, y)) return;
    seen[plotIndex(x, y)] = true;
    todo.push([x, y]);
  };
  for (let x = 0; x < FARM_COLS; x++) { visit(x, 0); visit(x, FARM_ROWS - 1); }
  for (let y = 0; y < FARM_ROWS; y++) { visit(0, y); visit(FARM_COLS - 1, y); }
  while (todo.length) {
    const [x, y] = todo.pop()!;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) visit(x + dx, y + dy);
  }
  return seen;
}

/**
 * The plot Reza the raccoon will raid tonight, if he comes: one ripe crop no fence closes in. The
 * roll is the night's own, so it is known all evening and he can be seen waiting at the woods.
 */
export function rezaTarget(g: Game): { x: number; y: number } | null {
  if (nightRoll(g, 1) >= TUNING.rezaChance) return null;
  const reach = rezaReaches(g);
  const open = g.plots.flatMap((p, i) => (p.crop?.ripe && reach[i] ? [i] : []));
  if (!open.length) return null;
  const i = open[Math.floor(nightRoll(g, 2) * open.length)];
  return { x: i % FARM_COLS, y: Math.floor(i / FARM_COLS) };
}

/** Reza the raccoon, now and then: one ripe crop left out overnight and not fenced in goes with him. */
function rezaVisits(g: Game) {
  const at = rezaTarget(g);
  g.rezaTrack = at;
  if (!at) return;
  const plot = plotAt(g, at.x, at.y)!;
  const crop = plot.crop!;
  const regrow = crop.seed.edition === 'perennial' ? 2 : CROPS[crop.seed.crop].regrow;
  if (regrow) { crop.age = 0; crop.target = regrow; crop.ripe = false; }
  else plot.crop = null;
  say(g, `Reza the raccoon took a ripe ${CROPS[crop.seed.crop].name} in the night. A fence all round keeps him out.`, 'bad');
}

/**
 * Where Reza waits at the woods' edge on a night he will come: the edge of the farm nearest his
 * plot, from 10 pm. Null by day, on nights he stays away, and once the crop is safe.
 */
export function rezaWaiting(g: Game): { x: number; y: number } | null {
  if (g.phase !== 'farm' || clockMinutes(g) < 22 * 60) return null;
  const at = rezaTarget(g);
  return at && rezaEdge(at);
}

/** The edge of the farm nearest a plot, just inside the woods, and which way it lies from the plot. */
export function rezaEdge(at: { x: number; y: number }): { x: number; y: number; side: Dir } {
  const sides: { d: number; x: number; y: number; side: Dir }[] = [
    { d: at.y, x: at.x, y: 1, side: 'up' }, { d: FARM_ROWS - 1 - at.y, x: at.x, y: FARM_ROWS - 2, side: 'down' },
    { d: at.x, x: 1, y: at.y, side: 'left' }, { d: FARM_COLS - 1 - at.x, x: FARM_COLS - 2, y: at.y, side: 'right' },
  ];
  const { x, y, side } = sides.reduce((a, b) => (b.d < a.d ? b : a));
  return { x, y, side };
}

export function sleep(g: Game) {
  g.modal = null;
  // Reza comes first, so he only finds what was left ripe through the day
  rezaVisits(g);
  // growth: two days a night in a warm spell; sleeping crops wait for their season
  const grow = g.weather === 'warm' ? 2 : 1;
  for (const p of g.plots) {
    if (p.crop && !p.crop.ripe && p.watered && !isDormant(g, p.crop)) {
      p.crop.age = Math.min(p.crop.target, p.crop.age + grow);
      if (p.crop.age >= p.crop.target) p.crop.ripe = true;
    }
  }
  // dry out, then sprinklers
  for (const p of g.plots) p.watered = false;
  for (const f of g.fixtures) {
    if (f.id !== 'sprinkler') continue;
    for (const d of Object.values(DIRS)) {
      const p = plotAt(g, f.x + d.dx, f.y + d.dy);
      if (p && p.tilled) p.watered = true;
    }
  }
  g.dayCount++;

  if (g.dayInWeek >= TUNING.weekDays) { endWeek(g); return; }
  g.dayInWeek++;
  cue(g, 'newDay');
  morning(g);
}

function endWeek(g: Game) {
  const seasonEnds = g.week >= TUNING.weeksPerSeason;
  g.summary = {
    earned: g.weekEarned, filled: g.orders.filter(o => o.filled).length, orders: g.orders.length,
    bundle: seasonEnds ? giveBundle(g, upcoming(g)) : undefined,
  };
  rollShop(g);
  if (seasonEnds && seasonIdx(g) === 3) {
    // The year closes with the harvest fair: a look back, a prize, and then the farm carries on.
    g.fair = { ...g.year, year: yearOf(g) };
    g.fairs.push({ year: g.fair.year, best: g.year.best });
    g.year = freshYear();
    g.pack = openPack(g, 'seed', true);
    g.phase = 'fair';
    cue(g, 'fair');
    return;
  }
  g.phase = 'shop';
  cue(g, 'cart');
}

/**
 * A new season's seeds, so its hand is full and varied: one of each of its crops the Pouch lacks,
 * then more of them until the Pouch holds `bundleTarget` seeds for the season, and never fewer
 * than `bundleMin` in all.
 */
function giveBundle(g: Game, s: SeasonIdx): Seed[] {
  const crops = seasonCrops(s);
  const held = g.pouch.filter(x => inSeason(x.crop, s)).length;
  const gift = crops.filter(c => !g.pouch.some(x => x.crop === c));
  while (gift.length < TUNING.bundleMin || held + gift.length < TUNING.bundleTarget) gift.push(pick(g, crops));
  const seeds = gift.map(c => newSeed(g, c, 'none'));
  g.pouch.push(...seeds);
  return seeds;
}

/** Leave the harvest fair for the Cart. A prize not yet chosen is still waiting there. */
export function leaveFair(g: Game) {
  g.fair = null;
  g.phase = 'shop';
  cue(g, 'cart');
}

// ---------------------------------------------------------------- the traveling cart

/** Two heirlooms you don't have yet, while any are left, and two packs. */
function rollShop(g: Game) {
  const pool = (Object.keys(HEIRLOOMS) as HeirloomId[]).filter(h => !has(g, h));
  const heirlooms: ShopItem[] = shuffle(g, pool).slice(0, 2).map(h => ({ kind: 'heirloom', id: h, cost: HEIRLOOMS[h].cost, sold: false }));
  const packs = (['seed', 'forecast'] as PackKind[]);
  const p1 = pick(g, packs), p2 = pick(g, packs);
  g.shop = [
    ...heirlooms,
    { kind: 'pack', id: p1, cost: TUNING.packCost[p1], sold: false },
    { kind: 'pack', id: p2, cost: TUNING.packCost[p2], sold: false },
  ];
}

export function buy(g: Game, i: number): string | null {
  const item = g.shop[i];
  if (!item || item.sold) return null;
  if (g.money < item.cost) { cue(g, 'deny'); return 'Not enough money.'; }
  cue(g, item.kind === 'pack' ? 'pack' : 'coin');
  g.money -= item.cost;
  item.sold = true;
  if (item.kind === 'heirloom') {
    g.heirlooms.push(item.id as HeirloomId);
    if (item.id === 'copperCan') g.can = canSize(g);
    enter(g, [heirloomEntry(item.id as HeirloomId)]);
  }
  if (item.kind === 'pack') g.pack = openPack(g, item.id as PackKind);
  return null;
}

/** The Cart's land for the farm, always on offer: the next meadow to clear, if any is left. */
export function homestead(g: Game): HomesteadItem[] {
  const land = nextLand(g);
  return land ? [{ kind: 'land' as const, id: land, cost: LAND[land].cost }] : [];
}

/** Clear a meadow of bramble: it is field now, and the soil is as rich as the meadow's own. */
export function clearLand(g: Game, id: LandId) {
  g.land.push(id);
  const l = LAND[id];
  if (l.richness) for (let y = l.y0; y <= l.y1; y++) for (let x = l.x0; x <= l.x1; x++) g.plots[plotIndex(x, y)].richness = l.richness;
}

/** Buy homestead item `i` from the Cart: the meadow is cleared at once. */
export function buyHomestead(g: Game, i: number): string | null {
  const item = homestead(g)[i];
  if (!item) return null;
  if (g.money < item.cost) { cue(g, 'deny'); return 'Not enough money.'; }
  g.money -= item.cost;
  clearLand(g, item.id as LandId);
  cue(g, 'clear');
  return null;
}

/** What the store keeps in stock for the farm, always: things to place, in the order they are shown. */
export const storeStock = (): { id: FixtureId; cost: number }[] => HOMESTEAD.map(id => ({ id, cost: FIXTURES[id].cost }));

/** Buy a thing for the farm at the store. It goes to the shed, ready to place. */
export function buyFixture(g: Game, id: FixtureId): string | null {
  if (!HOMESTEAD.includes(id)) return null;
  const cost = FIXTURES[id].cost;
  if (g.money < cost) { cue(g, 'deny'); return 'Not enough money.'; }
  g.money -= cost;
  g.shed[id] = (g.shed[id] ?? 0) + FIXTURES[id].per;
  g.placing ??= id;
  cue(g, 'coin');
  return null;
}

/** The feast hosted at this fair, if there is a fair and one was. */
export const feastHosted = (g: Game) => (g.fair ? g.feasts.find(f => f.year === g.fair!.year)?.size ?? null : null);
/** The feast the farm is still decked for: last year's, through the first week of Spring. */
export const feastShowing = (g: Game) =>
  (seasonIdx(g) === 0 && g.week === 1 ? g.feasts.find(f => f.year === yearOf(g) - 1)?.size ?? null : null);

/** Host feast `i` at the fair: one a year. */
export function hostFeast(g: Game, i: number): string | null {
  const id = FEAST_ORDER[i];
  if (!id || !g.fair || feastHosted(g)) return null;
  const feast = FEASTS[id];
  if (g.money < feast.cost) { cue(g, 'deny'); return 'Not enough money.'; }
  g.money -= feast.cost;
  g.feasts.push({ year: g.fair.year, size: id });
  cue(g, 'feast');
  say(g, `The ${feast.name.toLowerCase()} is laid. The farm stays decked for the first week of Spring.`, 'good');
  return null;
}

export const workStage = (g: Game, id: WorkId) => g.works[id] ?? 0;
/** The stage a work gets next, or null once it is finished. */
export const nextStage = (g: Game, id: WorkId) => WORKS[id].stages[workStage(g, id)] ?? null;

/** Buy the next stage of the work in Cart place `i`. It appears on the farm at once. */
export function buyWork(g: Game, i: number): string | null {
  const id = WORK_ORDER[i];
  const stage = id && nextStage(g, id);
  if (!stage) return null;
  if (g.money < stage.cost) { cue(g, 'deny'); return 'Not enough money.'; }
  g.money -= stage.cost;
  g.works[id] = workStage(g, id) + 1;
  cue(g, 'build');
  say(g, `${stage.name}: ${stage.text}.`, 'good');
  return null;
}

/** A Seed Packet holds crops of the season ahead. The fair's prize packet always carries editions. */
function openPack(g: Game, kind: PackKind, prize = false): PackChoice {
  if (kind === 'seed') {
    const eds: Edition[] = ['gold', 'twin', 'iridium', 'perennial'];
    const crops = seasonCrops(upcoming(g));
    const seeds = Array.from({ length: 3 }, () =>
      newSeed(g, pick(g, crops), prize || rand(g) < 0.35 ? pick(g, eds) : 'none'));
    return { kind, seeds };
  }
  return { kind, forecasts: shuffle(g, Object.keys(FORECASTS) as ForecastId[]).slice(0, 2) };
}

export function choosePack(g: Game, i: number): string | null {
  const pk = g.pack;
  if (!pk) return null;
  const options = pk.seeds ?? pk.forecasts ?? [];
  if (i < 0 || i >= options.length) return null;
  if (pk.seeds) g.pouch.push(pk.seeds[i]);
  if (pk.forecasts) {
    if (g.forecasts.length >= TUNING.forecastSlots) { cue(g, 'deny'); return 'Forecast slots are full.'; }
    g.forecasts.push(pk.forecasts[i]);
  }
  g.pack = null;
  cue(g, 'choose');
  return null;
}
export function skipPack(g: Game) { g.pack = null; }

export function leaveShop(g: Game) {
  g.pack = null;
  g.summary = null;
  g.week++;
  let turned = false;
  if (g.week > TUNING.weeksPerSeason) {
    g.season++;
    g.week = 1;
    turned = true;
  }
  g.phase = 'farm';
  cue(g, 'newDay');
  startWeek(g);
  if (turned) {
    const sleeping = g.plots.filter(p => p.crop && isDormant(g, p.crop)).length;
    say(g, `${SEASON_NAMES[seasonIdx(g)]} arrives.${sleeping
      ? ` ${sleeping} crop${sleeping > 1 ? 's' : ''} sleep${sleeping > 1 ? '' : 's'} until ${sleeping > 1 ? 'their' : 'its'} season comes round.` : ''}`);
  }
}
