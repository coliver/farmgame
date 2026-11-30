// Run state and all rules that mutate it. No DOM here.
import {
  CROPS, CHARMS, FIXTURES, FORECASTS, OMENS, PATTERN_ORDER, STARTING_POUCH, TUNING, quotaFor,
  type CharmId, type CropId, type Edition, type FixtureId, type ForecastId,
  type OmenId, type PatternId, type Quality,
} from './data';
import { scoreShipment, type Produce, type ScoreResult } from './scoring';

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

export type Phase = 'intro' | 'farm' | 'shop' | 'victory' | 'gameover';
export type Modal = null | 'ship' | 'compost' | 'sleep' | 'help' | 'pouch' | 'restart' | 'farmer';
export type Dir = 'up' | 'down' | 'left' | 'right';

export interface ShopItem { kind: 'charm' | 'fixture' | 'pack'; id: string; cost: number; sold: boolean }
export type PackKind = 'seed' | 'almanac' | 'forecast';
export interface PackChoice { kind: PackKind; seeds?: Seed[]; patterns?: PatternId[]; forecasts?: ForecastId[] }

export interface Payout { base: number; shipments: number; interest: number }

/** Something audible that happened. The rules only name it; the entry point plays and clears it. */
export type Cue =
  | 'step' | 'till' | 'untill' | 'plant' | 'water' | 'refill' | 'harvest' | 'fertilise' | 'place' | 'compost'
  | 'forecast' | 'rain' | 'select' | 'deselect' | 'open' | 'deny'
  | 'newDay' | 'crows' | 'cart' | 'victory' | 'gameOver'
  | 'coin' | 'pack' | 'choose' | 'reroll' | 'ship';

export interface Game {
  seed: number;
  rngState: number;
  nextUid: number;
  phase: Phase;
  modal: Modal;

  season: number;
  week: number;          // 1..3, 3 is the Omen week
  dayInWeek: number;
  dayCount: number;
  minutes: number;
  extraDaylight: number;
  omen: OmenId;
  omenPool: OmenId[];

  quota: number;
  weekScore: number;
  weekCleared: boolean;
  shipmentsLeft: number;
  shipmentsToday: number;
  compostLeft: number;
  wateredToday: number;
  lastPattern: PatternId | null;
  lastResult: ScoreResult | null;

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
  levels: Record<PatternId, number>;
  compostedTotal: number;
  fertiliser: number;
  can: number;

  plots: Plot[];         // indexed y*W+x, only meaningful on field tiles
  player: { x: number; y: number; facing: Dir };

  shop: ShopItem[];
  rerollCost: number;
  pack: PackChoice | null;
  payout: Payout | null;

  log: { text: string; tone: 'info' | 'good' | 'bad'; at: number }[];
  stats: { bestShipment: number; totalShipped: number };
  cues: Cue[];
  doomed: boolean;       // out of shipments with the quota unmet; the run ends once the score is shown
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

export const isOmenWeek = (g: Game) => g.week === 3;
export const omenActive = (g: Game, o: OmenId) => isOmenWeek(g) && g.omen === o;
export const activeCharms = (g: Game): CharmId[] => (omenActive(g, 'taxCollector') ? [] : g.charms);
const hasCharm = (g: Game, c: CharmId) => activeCharms(g).includes(c);
export const dayLength = (g: Game) =>
  TUNING.dayMinutes + (hasCharm(g, 'earlyRiser') ? 120 : 0) + (hasCharm(g, 'crowsBargain') ? 180 : 0) + g.extraDaylight;
export const weekDays = (g: Game) => (omenActive(g, 'earlyFrost') ? 3 : TUNING.weekDays);
export const handSize = (g: Game) => TUNING.handSize + (hasCharm(g, 'bigBasket') ? 1 : 0);
export const basketSize = (g: Game) => TUNING.basketSize + (hasCharm(g, 'bigBasket') ? 4 : 0);
export const interestCap = (g: Game) => (hasCharm(g, 'speculator') ? 10 : 5);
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
    omen: 'drought', omenPool: [],
    quota: 0, weekScore: 0, weekCleared: false, shipmentsLeft: 0, shipmentsToday: 0,
    compostLeft: 0, wateredToday: 0, lastPattern: null, lastResult: null,
    money: TUNING.startMoney, pouch: [], drawPile: [], hand: [], selected: 0,
    basket: [], shipSel: [], charms: [], forecasts: [], fixtureInv: [], fixtures: [],
    levels: Object.fromEntries(PATTERN_ORDER.map(p => [p, 1])) as Record<PatternId, number>,
    compostedTotal: 0, fertiliser: 0, can: TUNING.canMax,
    plots: Array.from({ length: W * H }, () => ({ tilled: false, richness: 0 as const, watered: false, crop: null })),
    player: { ...SPAWN, facing: 'down' },
    shop: [], rerollCost: TUNING.rerollBase, pack: null, payout: null,
    log: [], stats: { bestShipment: 0, totalShipped: 0 }, doomed: false, cues: [],
  };
  g.pouch = STARTING_POUCH.map(crop => newSeed(g, crop, 'none'));
  g.forecasts = ['rain'];
  startSeason(g);
  startWeek(g);
  return g;
}
function newSeed(g: Game, crop: CropId, edition: Edition): Seed {
  return { uid: g.nextUid++, crop, edition };
}

function startSeason(g: Game) {
  if (g.omenPool.length === 0) g.omenPool = shuffle(g, Object.keys(OMENS) as OmenId[]);
  g.omen = g.omenPool.shift()!;
}

function startWeek(g: Game) {
  g.quota = quotaFor(g.season, g.week);
  g.weekScore = 0;
  g.weekCleared = false;
  g.shipmentsLeft = TUNING.shipments + (hasCharm(g, 'nightMarket') ? 1 : 0);
  g.compostLeft = TUNING.compostCharges;
  g.dayInWeek = 1;
  g.drawPile = shuffle(g, g.pouch);
  g.hand = [];
  g.lastResult = null;
  morning(g);
}

function morning(g: Game) {
  g.minutes = 0;
  g.extraDaylight = 0;
  g.shipmentsToday = 0;
  g.wateredToday = 0;
  g.player = { ...SPAWN, facing: 'down' };
  drawToHand(g);
  if (g.selected < 0 || g.selected >= g.hand.length) g.selected = g.hand.length ? 0 : -1;
}

function drawToHand(g: Game) {
  while (g.hand.length < handSize(g) && g.drawPile.length) g.hand.push(g.drawPile.shift()!);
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
    say(g, 'The sun sets. You stagger home, exhausted.', 'bad');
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
  if (t === 'bin') {
    if (g.weekCleared) { deny(g, 'The quota is met. Sleep to meet the Traveling Cart.', 'info'); return; }
    g.modal = 'ship'; g.shipSel = []; g.lastResult = null; cue(g, 'open'); return;
  }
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
  if (!plot.watered) {
    if (g.can <= 0) { deny(g, 'The can is empty. Refill it at the well.'); return; }
    const cost = TUNING.waterCost * (omenActive(g, 'drought') ? 2 : 1);
    spend(g, cost, () => { plot.watered = true; g.can--; g.wateredToday++; cue(g, 'water'); });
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
  if (t === 'bin') return g.weekCleared ? say('Quota met: sleep to meet the Cart') : say('Ship produce');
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
  if (!plot.watered) {
    return g.can <= 0 ? say('Can empty: refill at the well', 'blocked')
      : go(`Water ${name}`, TUNING.waterCost * (omenActive(g, 'drought') ? 2 : 1));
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
  const quality: Quality = crop.seed.edition === 'iridium' ? 3 : plot.richness;
  for (let i = 0; i < count; i++) g.basket.push({ uid: g.nextUid++, crop: def.id, quality });
  let msg = `Harvested ${count > 1 ? count + '× ' : ''}${def.name}.`;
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

/** Turn an empty tilled plot back to grass, so a fixture can go there. The soil keeps its richness. */
export function untill(g: Game) {
  const { x, y } = facingTile(g);
  const plot = plotAt(g, x, y);
  if (!plot || !plot.tilled) { deny(g, 'Face a tilled plot to un-till it.', 'info'); return; }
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
      if (omenActive(g, 'drought')) { deny(g, 'The Drought swallows the clouds. Nothing happens.'); g.forecasts.splice(slot, 1); return; }
      for (let i = 0; i < g.plots.length; i++) if (g.plots[i].tilled) g.plots[i].watered = true;
      return consume();
    case 'heatwave':
      for (const p of g.plots) if (p.crop && !p.crop.ripe) { p.crop.age++; p.crop.ripe = p.crop.age >= p.crop.target; }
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

// ---------------------------------------------------------------- shipping & compost

export function toggleShip(g: Game, uid: number) {
  const i = g.shipSel.indexOf(uid);
  if (i >= 0) { g.shipSel.splice(i, 1); cue(g, 'deselect'); }
  else if (g.shipSel.length < 5) { g.shipSel.push(uid); cue(g, 'select'); }
  else cue(g, 'deny');
  g.lastResult = null;
}

export function shipPreview(g: Game): ScoreResult | null {
  const sel = g.shipSel.map(u => g.basket.find(p => p.uid === u)!).filter(Boolean);
  return scoreShipment(sel, scoreCtx(g, true));
}

function scoreCtx(g: Game, preview: boolean) {
  return {
    charms: activeCharms(g), levels: g.levels, lastPattern: g.lastPattern,
    isLastShipment: g.shipmentsLeft === 1, compostedTotal: g.compostedTotal,
    wateredToday: g.wateredToday,
    zeroed: omenActive(g, 'locusts') && g.shipmentsToday === 0,
    rng: () => rand(g), preview,
  };
}

export function ship(g: Game): ScoreResult | null {
  if (g.shipmentsLeft <= 0 || g.weekCleared) return null;
  const sel = g.shipSel.map(u => g.basket.find(p => p.uid === u)!).filter(Boolean);
  const res = scoreShipment(sel, scoreCtx(g, false));
  if (!res) return null;
  g.basket = g.basket.filter(p => !g.shipSel.includes(p.uid));
  g.shipSel = [];
  g.shipmentsLeft--;
  g.shipmentsToday++;
  cue(g, 'ship');
  g.lastPattern = res.pattern;
  g.lastResult = res;
  g.weekScore += res.total;
  g.stats.bestShipment = Math.max(g.stats.bestShipment, res.total);
  g.stats.totalShipped += res.total;
  if (hasCharm(g, 'goldenHoe')) {
    const gold = sel.filter(p => p.quality >= 2).length;
    if (gold) { g.money += gold; say(g, `Golden Hoe: +$${gold}`, 'good'); }
  }
  if (g.weekScore >= g.quota) {
    g.weekCleared = true;
    say(g, 'Quota met! Keep farming, then sleep to meet the Traveling Cart.', 'good');
  } else if (g.shipmentsLeft === 0) {
    g.doomed = true;
    say(g, 'No shipments left this week, and the quota is unmet.', 'bad');
  }
  return res;
}

export function compostSeed(g: Game, i: number) {
  if (g.compostLeft <= 0) { deny(g, 'No compost charges left this week.'); return; }
  const s = g.hand[i];
  if (!s) return;
  g.hand.splice(i, 1);
  g.compostLeft--; g.compostedTotal++; g.fertiliser++;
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
  g.compostLeft--; g.compostedTotal++; g.fertiliser++;
  cue(g, 'compost');
  say(g, `Composted ${CROPS[p.crop].name}. +1 fertiliser.`, 'good');
}

// ---------------------------------------------------------------- night

export function sleep(g: Game) {
  g.modal = null;
  // growth
  for (const p of g.plots) {
    if (p.crop && !p.crop.ripe && p.watered) {
      p.crop.age++;
      if (p.crop.age >= p.crop.target) p.crop.ripe = true;
    }
  }
  // crows
  let eat = (omenActive(g, 'crows') ? 2 : 0) + (hasCharm(g, 'crowsBargain') ? 1 : 0);
  const exposed = g.plots
    .map((p, i) => ({ p, x: i % W, y: Math.floor(i / W) }))
    .filter(({ p, x, y }) => p.crop && !g.fixtures.some(f => f.id === 'scarecrow' && Math.max(Math.abs(f.x - x), Math.abs(f.y - y)) <= 2));
  const eaten: string[] = [];
  for (const { p } of shuffle(g, exposed)) {
    if (eat-- <= 0) break;
    eaten.push(CROPS[p.crop!.seed.crop].name);
    p.crop = null;
  }
  if (eaten.length) {
    cue(g, 'crows');
    say(g, `Crows ate your ${eaten.join(' and ')} in the night.`, 'bad');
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

  if (g.weekCleared) { endWeek(g); return; }
  if (g.dayInWeek >= weekDays(g)) { g.phase = 'gameover'; cue(g, 'gameOver'); return; }
  g.dayInWeek++;
  cue(g, 'newDay');
  morning(g);
}

function endWeek(g: Game) {
  const base = TUNING.weekReward[g.week - 1];
  const shipments = g.shipmentsLeft;
  const interest = Math.min(Math.floor(g.money / 5), interestCap(g));
  g.payout = { base, shipments, interest };
  g.money += base + shipments + interest;
  g.rerollCost = TUNING.rerollBase;
  rollShop(g);
  // Clearing the first season's Omen week wins the prototype; play continues endlessly after.
  g.phase = g.season === 1 && g.week === 3 ? 'victory' : 'shop';
  cue(g, g.phase === 'victory' ? 'victory' : 'cart');
}

export function continueFromVictory(g: Game) { g.phase = 'shop'; cue(g, 'cart'); }

// ---------------------------------------------------------------- the traveling cart

function rollShop(g: Game) {
  const ownedOrShown = new Set<string>(g.charms);
  const charms: ShopItem[] = [];
  const pool = (Object.keys(CHARMS) as CharmId[]).filter(c => !ownedOrShown.has(c));
  for (const c of shuffle(g, pool).slice(0, 2)) charms.push({ kind: 'charm', id: c, cost: CHARMS[c].cost, sold: false });
  const fx = pick(g, Object.keys(FIXTURES) as FixtureId[]);
  const packs = (['seed', 'almanac', 'forecast'] as PackKind[]);
  const p1 = pick(g, packs), p2 = pick(g, packs);
  g.shop = [
    ...charms,
    { kind: 'fixture', id: fx, cost: FIXTURES[fx].cost, sold: false },
    { kind: 'pack', id: p1, cost: TUNING.packCost[p1], sold: false },
    { kind: 'pack', id: p2, cost: TUNING.packCost[p2], sold: false },
  ];
}

export function reroll(g: Game) {
  if (g.money < g.rerollCost) return;
  cue(g, 'reroll');
  g.money -= g.rerollCost;
  g.rerollCost++;
  const keep = g.shop.filter(s => s.kind !== 'charm');
  const pool = (Object.keys(CHARMS) as CharmId[]).filter(c => !g.charms.includes(c));
  const charms = shuffle(g, pool).slice(0, 2).map(c => ({ kind: 'charm' as const, id: c, cost: CHARMS[c].cost, sold: false }));
  g.shop = [...charms, ...keep];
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

function openPack(g: Game, kind: PackKind): PackChoice {
  if (kind === 'seed') {
    const eds: Edition[] = ['gold', 'twin', 'iridium', 'perennial'];
    const seeds = Array.from({ length: 3 }, () =>
      newSeed(g, pick(g, Object.keys(CROPS) as CropId[]), rand(g) < 0.35 ? pick(g, eds) : 'none'));
    return { kind, seeds };
  }
  if (kind === 'almanac') return { kind, patterns: shuffle(g, PATTERN_ORDER).slice(0, 3) };
  return { kind, forecasts: shuffle(g, Object.keys(FORECASTS) as ForecastId[]).slice(0, 2) };
}

export function choosePack(g: Game, i: number): string | null {
  const pk = g.pack;
  if (!pk) return null;
  const options = pk.seeds ?? pk.patterns ?? pk.forecasts ?? [];
  if (i < 0 || i >= options.length) return null;
  if (pk.seeds) g.pouch.push(pk.seeds[i]);
  if (pk.patterns) g.levels[pk.patterns[i]]++;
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
  g.payout = null;
  g.week++;
  if (g.week > 3) {
    g.season++;
    g.week = 1;
    let withered = 0;
    for (const p of g.plots) if (p.crop) { p.crop = null; withered++; }
    if (withered) say(g, `The season turns. ${withered} crop${withered > 1 ? 's' : ''} withered.`, 'bad');
    startSeason(g);
  }
  g.phase = 'farm';
  cue(g, 'newDay');
  startWeek(g);
}
