// Run state and all rules that mutate it. No DOM here.
import {
  CROPS, CHARMS, FIXTURES, FORECASTS, SEASON_NAMES, STARTING_POUCH, TUNING, WEATHER, WEATHER_ODDS,
  inSeason, seasonCrops,
  type CharmId, type CropId, type Edition, type FixtureId, type ForecastId, type Quality, type SeasonIdx, type WeatherId,
} from './data';
import { fills, makeOrders, orderTitle, salePrice, saleTotal, type Order, type Produce } from './orders';

// ---------------------------------------------------------------- map

export const W = 20;
export const H = 13;
export type Tile = 'grass' | 'field' | 'path' | 'tree' | 'house' | 'door' | 'bin' | 'compost' | 'well' | 'pond';
export const FIELD = { x0: 4, x1: 15, y0: 6, y1: 11 };
export const SPAWN = { x: 3, y: 4 };

function buildMap(): Tile[] {
  const m: Tile[] = new Array(W * H).fill('grass');
  const set = (x: number, y: number, t: Tile) => { m[y * W + x] = t; };
  for (let x = 0; x < W; x++) { set(x, 0, 'tree'); set(x, H - 1, 'tree'); }
  for (let y = 0; y < H; y++) { set(0, y, 'tree'); set(W - 1, y, 'tree'); }
  for (let x = 1; x <= 4; x++) for (let y = 1; y <= 3; y++) set(x, y, 'house');
  set(3, 3, 'door');
  for (let x = 1; x < W - 1; x++) set(x, 4, 'path');
  for (let x = 14; x <= 17; x++) for (let y = 1; y <= 2; y++) set(x, y, 'pond');
  set(6, 3, 'bin');
  set(8, 3, 'compost');
  set(16, 3, 'well');
  for (let x = FIELD.x0; x <= FIELD.x1; x++) for (let y = FIELD.y0; y <= FIELD.y1; y++) set(x, y, 'field');
  // a few decorative trees
  for (const [x, y] of [[1, 8], [2, 10], [17, 7], [18, 9], [11, 2], [1, 6]]) set(x, y, 'tree');
  return m;
}
export const MAP = buildMap();
export const tileAt = (x: number, y: number): Tile =>
  x < 0 || y < 0 || x >= W || y >= H ? 'tree' : MAP[y * W + x];

// ---------------------------------------------------------------- state

export interface Seed { uid: number; crop: CropId; edition: Edition }
export interface Growing { seed: Seed; age: number; target: number; ripe: boolean }
export interface Plot { tilled: boolean; richness: 0 | 1 | 2; watered: boolean; crop: Growing | null }
export interface PlacedFixture { id: FixtureId; x: number; y: number }

export type Phase = 'intro' | 'farm' | 'fair' | 'shop';
export type Modal = null | 'ship' | 'compost' | 'sleep' | 'help' | 'pouch' | 'restart' | 'farmer';
export type Dir = 'up' | 'down' | 'left' | 'right';

export interface ShopItem { kind: 'charm' | 'fixture' | 'pack'; id: string; cost: number; sold: boolean }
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
const freshYear = (): YearStats => ({ earned: 0, ordersFilled: 0, harvested: 0, kinds: [], best: null });

/** Something audible that happened. The rules only name it; the entry point plays and clears it. */
export type Cue =
  | 'step' | 'till' | 'untill' | 'plant' | 'water' | 'refill' | 'harvest' | 'fertilise' | 'place' | 'compost'
  | 'forecast' | 'rain' | 'select' | 'deselect' | 'open' | 'deny' | 'redraw'
  | 'newDay' | 'cart' | 'fair'
  | 'coin' | 'pack' | 'choose' | 'sell' | 'order';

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
  minutes: number;
  extraDaylight: number;

  weather: WeatherId;    // this week's weather
  orders: Order[];       // this week's board
  weekEarned: number;
  redraws: number;       // free hand redraws left today
  compostLeft: number;

  money: number;
  pouch: Seed[];
  drawPile: Seed[];
  hand: Seed[];
  selected: number;      // index into hand, -1 none
  basket: Produce[];
  shipSel: number[];     // produce uids selected for shipping, in click order
  charms: CharmId[];
  forecasts: ForecastId[];
  fixtureInv: FixtureId[];
  fixtures: PlacedFixture[];
  fertiliser: number;
  can: number;

  plots: Plot[];         // indexed y*W+x, only meaningful on field tiles
  player: { x: number; y: number; facing: Dir };

  shop: ShopItem[];
  pack: PackChoice | null;
  summary: WeekSummary | null;

  log: { text: string; tone: 'info' | 'good' | 'bad'; at: number }[];
  stats: { earned: number; ordersFilled: number };
  year: YearStats;
  /** The year just closed, while the harvest fair is on. */
  fair: (YearStats & { year: number }) | null;
  cues: Cue[];
}

// ---------------------------------------------------------------- rng

export function rand(g: Game): number {
  // mulberry32
  let t = (g.rngState = (g.rngState + 0x6d2b79f5) | 0);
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

const hasCharm = (g: Game, c: CharmId) => g.charms.includes(c);
export const seasonIdx = (g: Game) => ((g.season - 1) % 4) as SeasonIdx;
export const yearOf = (g: Game) => Math.floor((g.season - 1) / 4) + 1;
/** The season the next week falls in: the Cart sells for it. */
const upcoming = (g: Game) => (g.week >= TUNING.weeksPerSeason ? (seasonIdx(g) + 1) % 4 : seasonIdx(g)) as SeasonIdx;
/** The Pouch's seeds that grow this season: the only ones drawn into the hand. */
const seasonSeeds = (g: Game) => g.pouch.filter(s => inSeason(s.crop, seasonIdx(g)));
/** An unripe crop out of its season sleeps: it neither grows nor needs water, and wakes when its season returns. */
export const isDormant = (g: Game, c: Growing) => !c.ripe && !inSeason(c.seed.crop, seasonIdx(g));
/** The name of the next season a crop grows in, counting from the one after now. */
export function wakesIn(g: Game, crop: CropId) {
  for (let k = 1; k <= 4; k++) {
    const s = ((seasonIdx(g) + k) % 4) as SeasonIdx;
    if (inSeason(crop, s)) return SEASON_NAMES[s];
  }
  return SEASON_NAMES[seasonIdx(g)];
}
/** Coins added to every produce sold this week. */
export const sellBonus = (g: Game) => (g.weather === 'market' ? 1 : 0);
/** What one produce fetches at the bin today. */
export const priceOf = (g: Game, p: Produce) => salePrice(p, g.charms, sellBonus(g));
export const dayLength = (g: Game) => TUNING.dayMinutes + (hasCharm(g, 'earlyRiser') ? 120 : 0)
  + (g.weather === 'long' ? TUNING.longDays : 0) + g.extraDaylight;
export const handSize = (g: Game) => TUNING.handSize + (hasCharm(g, 'bigBasket') ? 1 : 0);
export const basketSize = (g: Game) => TUNING.basketSize + (hasCharm(g, 'bigBasket') ? 4 : 0);
/** The produce picked at the bin, in the order it was picked. */
export const selectedProduce = (g: Game): Produce[] =>
  g.shipSel.map(u => g.basket.find(p => p.uid === u)).filter((p): p is Produce => !!p);
/** Orders the produce picked at the bin would fill, as indexes into the board. */
export const fillable = (g: Game): number[] => {
  const sel = selectedProduce(g);
  return g.orders.flatMap((o, i) => (fills(o, sel) ? [i] : []));
};
export const clockText = (g: Game) => {
  const m = 6 * 60 + g.minutes;
  const h = Math.floor(m / 60), mm = m % 60;
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 || h >= 24 ? 'am' : 'pm'}`;
};
export const plotAt = (g: Game, x: number, y: number): Plot | null =>
  tileAt(x, y) === 'field' ? g.plots[y * W + x] : null;
export const fixtureAt = (g: Game, x: number, y: number) => g.fixtures.find(f => f.x === x && f.y === y) ?? null;
export function facingTile(g: Game) {
  const { x, y, facing } = g.player;
  const d = DIRS[facing];
  return { x: x + d.dx, y: y + d.dy };
}
const DIRS: Record<Dir, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 }, down: { dx: 0, dy: 1 }, left: { dx: -1, dy: 0 }, right: { dx: 1, dy: 0 },
};
const SOLID: Tile[] = ['tree', 'house', 'door', 'bin', 'compost', 'well', 'pond'];
export const walkable = (g: Game, x: number, y: number) => !SOLID.includes(tileAt(x, y)) && !fixtureAt(g, x, y);

// ---------------------------------------------------------------- messages

export function say(g: Game, text: string, tone: 'info' | 'good' | 'bad' = 'info') {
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
    weather: 'fair', orders: [], weekEarned: 0, redraws: 0, compostLeft: 0,
    money: TUNING.startMoney, pouch: [], drawPile: [], hand: [], selected: 0,
    basket: [], shipSel: [], charms: [], forecasts: [], fixtureInv: [], fixtures: [],
    fertiliser: 0, can: TUNING.canMax,
    plots: Array.from({ length: W * H }, () => ({ tilled: false, richness: 0 as const, watered: false, crop: null })),
    player: { ...SPAWN, facing: 'down' },
    shop: [], pack: null, summary: null,
    log: [], stats: { earned: 0, ordersFilled: 0 }, year: freshYear(), fair: null, cues: [],
  };
  g.pouch = STARTING_POUCH.map(crop => newSeed(g, crop, 'none'));
  g.forecasts = ['rain'];
  startWeek(g);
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
  g.drawPile = shuffle(g, seasonSeeds(g));
  g.hand = [];
  morning(g);
  if (g.weather !== 'fair') say(g, `${WEATHER[g.weather].name} this week. ${WEATHER[g.weather].text}.`);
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
  g.redraws = TUNING.redraws;
  g.player = { ...SPAWN, facing: 'down' };
  if (wetWeather(g)) for (const p of g.plots) if (p.tilled) p.watered = true;
  drawToHand(g);
  if (g.selected < 0 || g.selected >= g.hand.length) g.selected = g.hand.length ? 0 : -1;
}

/**
 * Fill the hand. An empty pile is reshuffled from the Pouch's seeds for this season (less the seeds
 * in hand), so seeds never run out.
 */
function drawToHand(g: Game) {
  while (g.hand.length < handSize(g)) {
    if (!g.drawPile.length) {
      const inHand = new Set(g.hand.map(s => s.uid));
      g.drawPile = shuffle(g, seasonSeeds(g).filter(s => !inHand.has(s.uid)));
      if (!g.drawPile.length) return;
    }
    g.hand.push(g.drawPile.shift()!);
  }
}

/** Once a day, for free: the hand goes back into the pile and a fresh one is drawn. */
export function redrawHand(g: Game) {
  if (g.redraws <= 0) { deny(g, 'You have redrawn today already. A fresh redraw comes with the morning.', 'info'); return; }
  if (!g.hand.length) { deny(g, 'Your hand is empty.', 'info'); return; }
  g.drawPile = shuffle(g, [...g.drawPile, ...g.hand]);
  g.hand = [];
  g.redraws--;
  drawToHand(g);
  g.selected = g.hand.length ? 0 : -1;
  cue(g, 'redraw');
  say(g, 'You tip the seeds back into the pile and draw a fresh hand.');
}

// ---------------------------------------------------------------- time

/**
 * Spend daylight on an action. Its effect lands before any nightfall, so the night sees even the
 * day's last action. Does nothing if the day is already over.
 */
function spend(g: Game, minutes: number, effect: () => void) {
  if (g.minutes >= dayLength(g)) return;
  g.minutes += minutes;
  effect();
  if (g.minutes >= dayLength(g)) {
    g.minutes = dayLength(g);
    say(g, 'The sun sets, and you walk home to bed.');
    sleep(g);
  }
}

// ---------------------------------------------------------------- actions: movement

export function move(g: Game, dir: Dir): boolean {
  g.player.facing = dir;
  const d = DIRS[dir];
  const nx = g.player.x + d.dx, ny = g.player.y + d.dy;
  if (!walkable(g, nx, ny)) return false;
  spend(g, TUNING.stepCost, () => {
    g.player.x = nx; g.player.y = ny;
    cue(g, 'step');
  });
  return true;
}

// ---------------------------------------------------------------- actions: farming

export function interact(g: Game) {
  const { x, y } = facingTile(g);
  const t = tileAt(x, y);
  if (t === 'door') { g.modal = 'sleep'; cue(g, 'open'); return; }
  if (t === 'bin') { g.modal = 'ship'; g.shipSel = []; cue(g, 'open'); return; }
  if (t === 'compost') { g.modal = 'compost'; cue(g, 'open'); return; }
  if (t === 'well' || t === 'pond') {
    if (g.can >= TUNING.canMax) { deny(g, 'The watering can is already full.', 'info'); return; }
    spend(g, TUNING.refillCost, () => { g.can = TUNING.canMax; cue(g, 'refill'); say(g, 'Watering can refilled.'); });
    return;
  }
  const plot = plotAt(g, x, y);
  if (!plot) return;
  if (fixtureAt(g, x, y)) { deny(g, `A ${FIXTURES[fixtureAt(g, x, y)!.id].name} stands here.`, 'info'); return; }

  if (!plot.tilled) {
    const cost = hasCharm(g, 'goldenHoe') ? 0 : TUNING.tillCost;
    spend(g, cost, () => { plot.tilled = true; cue(g, 'till'); });
    return;
  }
  if (!plot.crop) {
    const seed = g.hand[g.selected];
    if (!seed) { deny(g, 'No seed selected. Your hand is empty.'); return; }
    spend(g, TUNING.plantCost, () => {
      plot.crop = { seed, age: 0, target: CROPS[seed.crop].days, ripe: false };
      g.hand.splice(g.selected, 1);
      g.selected = Math.min(g.selected, g.hand.length - 1);
      cue(g, 'plant');
    });
    return;
  }
  if (plot.crop.ripe) {
    if (g.basket.length >= basketSize(g)) deny(g, 'Your basket is full. Ship or compost something first.');
    else spend(g, TUNING.harvestCost, () => harvest(g, plot));
    return;
  }
  if (isDormant(g, plot.crop)) {
    cue(g, 'select');
    say(g, `${CROPS[plot.crop.seed.crop].name} sleeps until ${wakesIn(g, plot.crop.seed.crop)}. U pulls it up.`);
    return;
  }
  if (!plot.watered) {
    if (g.can <= 0) { deny(g, 'The can is empty. Refill it at the well.'); return; }
    spend(g, TUNING.waterCost, () => { plot.watered = true; g.can--; cue(g, 'water'); });
    return;
  }
  const left = plot.crop.target - plot.crop.age;
  cue(g, 'select');
  say(g, `${CROPS[plot.crop.seed.crop].name}: ripe in ${left} day${left === 1 ? '' : 's'}.`);
}

/** What E would do on the facing tile, before doing it. `minutes` is null when nothing is spent. */
export interface ActionPreview {
  label: string;
  minutes: number | null;
  /** 'go' does something; 'info' only tells you something; 'blocked' is refused and says why. */
  kind: 'go' | 'info' | 'blocked';
  /** The action would use up the last of the daylight, so the day ends with it. */
  endsDay: boolean;
}

/** Mirrors `interact` branch for branch, without changing anything. */
export function previewAction(g: Game): ActionPreview | null {
  const { x, y } = facingTile(g);
  const t = tileAt(x, y);
  const go = (label: string, minutes: number): ActionPreview =>
    ({ label, minutes, kind: 'go', endsDay: g.minutes + minutes >= dayLength(g) });
  const say = (label: string, kind: 'info' | 'blocked' = 'info'): ActionPreview =>
    ({ label, minutes: null, kind, endsDay: false });

  if (t === 'door') return say('Sleep');
  if (t === 'bin') return say('Sell produce');
  if (t === 'compost') return say('Compost');
  if (t === 'well' || t === 'pond') return g.can >= TUNING.canMax ? say('The can is full') : go('Refill the can', TUNING.refillCost);
  const plot = plotAt(g, x, y);
  if (!plot) return null;
  const fx = fixtureAt(g, x, y);
  if (fx) return say(FIXTURES[fx.id].name);
  if (!plot.tilled) return go('Till', hasCharm(g, 'goldenHoe') ? 0 : TUNING.tillCost);
  if (!plot.crop) {
    const seed = g.hand[g.selected];
    return seed ? go(`Plant ${CROPS[seed.crop].name}`, TUNING.plantCost) : say('No seed in hand', 'blocked');
  }
  const name = CROPS[plot.crop.seed.crop].name;
  if (plot.crop.ripe) {
    return g.basket.length >= basketSize(g) ? say('Basket full', 'blocked') : go(`Harvest ${name}`, TUNING.harvestCost);
  }
  if (isDormant(g, plot.crop)) return say(`${name} sleeps until ${wakesIn(g, plot.crop.seed.crop)}`);
  if (!plot.watered) {
    return g.can <= 0 ? say('Can empty: refill at the well', 'blocked')
      : go(`Water ${name}`, TUNING.waterCost);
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
  let quality: Quality = crop.seed.edition === 'iridium' ? 3 : plot.richness;
  const lucky = quality < 3 && hasCharm(g, 'luckyClover') && rand(g) < 0.25;
  if (lucky) quality = (quality + 1) as Quality;
  for (let i = 0; i < count; i++) g.basket.push({ uid: g.nextUid++, crop: def.id, quality });
  noteHarvest(g, def.id, quality, count);
  let msg = `Harvested ${count > 1 ? count + '× ' : ''}${def.name}.`;
  if (lucky) msg += ' Lucky Clover: a quality higher!';
  if (crop.seed.edition === 'gold') { g.money += 2; msg += ' +$2'; cue(g, 'coin'); }
  if (hasCharm(g, 'seedMaker') && rand(g) < 1 / 3) {
    g.pouch.push(newSeed(g, def.id, 'none'));
    msg += ' Seed Maker saved a seed.';
  }
  say(g, msg, 'good');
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

export function fertilise(g: Game) {
  const { x, y } = facingTile(g);
  const plot = plotAt(g, x, y);
  if (!plot || !plot.tilled) { deny(g, 'Face a tilled plot to fertilise it.', 'info'); return; }
  if (g.fertiliser <= 0) { deny(g, 'No fertiliser. Compost seeds or produce to make some.'); return; }
  if (plot.richness >= 2) { deny(g, 'This soil is as rich as it gets.', 'info'); return; }
  spend(g, TUNING.fertiliseCost, () => {
    plot.richness = (plot.richness + 1) as 1 | 2;
    g.fertiliser--;
    cue(g, 'fertilise');
    say(g, `Soil enriched: produce here will be ${plot.richness === 1 ? 'Silver' : 'Gold'}.`, 'good');
  });
}

/**
 * Turn an empty tilled plot back to grass, so a fixture can go there. The soil keeps its richness.
 * A crop sleeping out of season is pulled up first; its seed was never spent, so nothing is lost.
 */
export function untill(g: Game) {
  const { x, y } = facingTile(g);
  const plot = plotAt(g, x, y);
  if (!plot || !plot.tilled) { deny(g, 'Face a tilled plot to un-till it.', 'info'); return; }
  if (plot.crop && isDormant(g, plot.crop)) {
    const name = CROPS[plot.crop.seed.crop].name;
    spend(g, TUNING.pullCost, () => {
      plot.crop = null;
      cue(g, 'untill');
      say(g, `${name} pulled up. Its seed is still in your Pouch.`);
    });
    return;
  }
  if (plot.crop) { deny(g, 'Something is growing here. Only empty plots can be un-tilled.'); return; }
  spend(g, TUNING.untillCost, () => {
    plot.tilled = false;
    plot.watered = false;
    cue(g, 'untill');
  });
}

export function placeFixture(g: Game) {
  const id = g.fixtureInv[0];
  if (!id) { deny(g, 'No fixtures to place. Buy them at the Traveling Cart.', 'info'); return; }
  const { x, y } = facingTile(g);
  const plot = plotAt(g, x, y);
  if (!plot || plot.tilled || fixtureAt(g, x, y) || (g.player.x === x && g.player.y === y)) {
    deny(g, 'Fixtures go on untilled field ground.'); return;
  }
  g.fixtures.push({ id, x, y });
  g.fixtureInv.shift();
  cue(g, 'place');
  say(g, `${FIXTURES[id].name} placed.`, 'good');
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
      if (!seed) { deny(g, 'Select a seed in your hand first.'); return; }
      if (f === 'hardFrost') {
        g.pouch = g.pouch.filter(s => s.uid !== seed.uid);
        g.hand.splice(g.selected, 1);
        g.selected = Math.min(g.selected, g.hand.length - 1);
      } else seed.edition = f === 'lightning' ? 'gold' : 'twin';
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

function earn(g: Game, coins: number) {
  g.money += coins;
  g.weekEarned += coins;
  g.stats.earned += coins;
  g.year.earned += coins;
}

/** Sell the picked produce. Returns the coins it fetched, 0 if nothing was picked. */
export function sellSelected(g: Game): number {
  if (!g.shipSel.length) return 0;
  const sold = takeSelected(g);
  const coins = saleTotal(sold, g.charms, sellBonus(g));
  earn(g, coins);
  cue(g, 'sell');
  say(g, `Sold ${sold.length} produce for $${coins}.`, 'good');
  return coins;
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
  if (o.seed) g.pouch.push(newSeed(g, o.seed, 'none'));
  cue(g, 'order');
  say(g, `Order filled: ${orderTitle(o)}. +$${o.reward}${o.seed ? `, and a ${CROPS[o.seed].name} seed for your Pouch` : ''}.`, 'good');
  return true;
}

export function compostSeed(g: Game, i: number) {
  if (g.compostLeft <= 0) { deny(g, 'No compost charges left this week.'); return; }
  const s = g.hand[i];
  if (!s) return;
  g.hand.splice(i, 1);
  g.compostLeft--; g.fertiliser++;
  cue(g, 'compost');
  drawToHand(g);
  g.selected = Math.min(Math.max(g.selected, 0), g.hand.length - 1);
  say(g, `Composted ${CROPS[s.crop].name} seed. +1 fertiliser, drew a replacement.`, 'good');
}

export function compostProduce(g: Game, uid: number) {
  if (g.compostLeft <= 0) { deny(g, 'No compost charges left this week.'); return; }
  const i = g.basket.findIndex(p => p.uid === uid);
  if (i < 0) return;
  const [p] = g.basket.splice(i, 1);
  g.shipSel = g.shipSel.filter(u => u !== uid);
  g.compostLeft--; g.fertiliser++;
  cue(g, 'compost');
  say(g, `Composted ${CROPS[p.crop].name}. +1 fertiliser.`, 'good');
}

// ---------------------------------------------------------------- night

export function sleep(g: Game) {
  g.modal = null;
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

function rollShop(g: Game) {
  const ownedOrShown = new Set<string>(g.charms);
  const charms: ShopItem[] = [];
  const pool = (Object.keys(CHARMS) as CharmId[]).filter(c => !ownedOrShown.has(c));
  for (const c of shuffle(g, pool).slice(0, 2)) charms.push({ kind: 'charm', id: c, cost: CHARMS[c].cost, sold: false });
  const fx: FixtureId = 'sprinkler';
  const packs = (['seed', 'forecast'] as PackKind[]);
  const p1 = pick(g, packs), p2 = pick(g, packs);
  g.shop = [
    ...charms,
    { kind: 'fixture', id: fx, cost: FIXTURES[fx].cost, sold: false },
    { kind: 'pack', id: p1, cost: TUNING.packCost[p1], sold: false },
    { kind: 'pack', id: p2, cost: TUNING.packCost[p2], sold: false },
  ];
}

export function buy(g: Game, i: number): string | null {
  const item = g.shop[i];
  if (!item || item.sold) return null;
  if (g.money < item.cost) { cue(g, 'deny'); return 'Not enough money.'; }
  if (item.kind === 'charm' && g.charms.length >= TUNING.charmSlots) { cue(g, 'deny'); return 'Charm slots are full. Sell one first.'; }
  cue(g, item.kind === 'pack' ? 'pack' : 'coin');
  g.money -= item.cost;
  item.sold = true;
  if (item.kind === 'charm') g.charms.push(item.id as CharmId);
  if (item.kind === 'fixture') g.fixtureInv.push(item.id as FixtureId);
  if (item.kind === 'pack') g.pack = openPack(g, item.id as PackKind);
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

export function sellCharm(g: Game, i: number) {
  const c = g.charms[i];
  if (!c) return;
  g.charms.splice(i, 1);
  g.money += Math.floor(CHARMS[c].cost / 2);
  cue(g, 'coin');
}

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
