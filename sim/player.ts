// A simulated player, used to check prices and balance. It farms through the real rules in
// src/game.ts, so its figures follow any change to them. It is greedy and simple: it buys as soon as
// it can, never decorates, and buys the seed that pays most a day and plants it. Read its results as
// comparisons between settings more than as predictions of what a person will do.
import {
  BEDSIDE, EAST_POND, FARM_COLS, FARM_ROWS, INDOORS, SPAWN, W, inHouse, STORE, SCREENS, clearLand, basketSize, buy, buyFixture, buyHomestead, canSize, choosePack, compostSeed, dayLength, fertilise, fillOrder, fixtureAt, msPerMinute, tick, walkSpeed,
  buySeeds, buyWork, homestead, hostFeast, interact, nextStage, isDormant, leaveFair, leaveShop, move, newRun, placeFixture, plotAt,
  sellSelected, skipPack, sleep, untill, useForecast, walkable,
  type Dir, type Game, type Phase, type Seed,
} from '../src/game';
import { ACT_MS, CROPS, FEASTS, HOLDS, packetPrice, seasonCrops, FEAST_ORDER, WORK_ORDER, FIXTURES, HEIRLOOMS, HOME_LAND, LAND, LAND_ORDER, TUNING, type CropId, type Family, type HeirloomId, type KeepsakeId, type LandId } from '../src/data';
import { SISTERS, fills } from '../src/orders';

export interface Options {
  /** Buy at the Cart. */
  buying: boolean;
  /** What it buys after heirlooms: `land` clears the two meadows beside the field before it buys any Sprinkler. */
  order: 'land' | 'sprinklers';
  /** The most Sprinklers it will own. */
  sprinklers: number;
  /** It stops planting while this many growing crops need watering by hand; 0 plants whenever it can. */
  waterCap: number;
  /** Once everything lasting is owned, build the cheapest work it can, and when all are built, host
   *  the largest feast it can at each fair. */
  works: boolean;
  /** Real minutes from 6 am to 2 am. */
  dayLength: number;
}
export const DEFAULTS: Options = { buying: true, order: 'land', sprinklers: 12, waterCap: 28, works: true, dayLength: 14 };

/** What a farm owns from its first morning, for measuring what a purchase is worth. */
export interface Kit { heirlooms: HeirloomId[]; land: LandId[]; sprinklers: number }

export interface Spend { heirloom: number; land: number; sprinkler: number; pack: number; work: number; feast: number; items: number }
export interface Tally {
  orderCoins: number;
  /** Produce sold at the bin, by family, and how much of it was Gold or better. */
  sold: Record<Family, number>;
  goldSold: number;
  planted: number;
  days: number;
  /** Days that ran out of clock with work left. */
  outOfTime: number;
  /** Growing crops at each day's end, and those among them left dry. */
  growing: number;
  dry: number;
}
export interface Week {
  earned: number;
  /** The purse before and after the Cart. */
  purseBefore: number;
  money: number;
  spend: Spend;
  heirlooms: number;
  land: number;
  sprinklers: number;
  /** Stages of works built, and feasts hosted, so far. */
  works: number;
  feasts: number;
  grand: number;
  /** Almanac entries written so far, and the keepsakes they have earned. */
  book: number;
  keepsakes: KeepsakeId[];
  /** Lasting things on offer that the purse could cover: shelf heirlooms and the next meadow. */
  affordable: number;
  empties: number;
  tally: Tally;
}

// ---------------------------------------------------------------- time

/**
 * A person's moment to see what to do next and press the key, on top of the action's own pose. The
 * clock runs in real time, so the simulated player spends it as a person would.
 */
const REACT_MS = 250;

/** One step, taking the real time a step takes. */
function walk(g: Game, d: Dir) {
  const ok = move(g, d);
  tick(g, ok ? 1000 / walkSpeed(g) : 0);
  return ok;
}
/** Do something at the facing tile, then let the clock run for its pose and the player's pause. */
function use(g: Game, fn: () => void) {
  const from = g.cues.length;
  fn();
  const ms = g.cues.slice(from).reduce((sum, c) => sum + (HOLDS.has(c as never) ? ACT_MS[c as keyof typeof ACT_MS] : 0), 0);
  tick(g, ms + REACT_MS);
}

// ---------------------------------------------------------------- walking

const DIRS: [Dir, [number, number]][] = [['up', [0, -1]], ['down', [0, 1]], ['left', [-1, 0]], ['right', [1, 0]]];
type XY = [number, number];
const BIN: XY = [6, 3];
/** The well, two tiles of the home pond, and the two ends of the east screen's pond. */
const WATER: XY[] = [[16, 3], [14, 2], [17, 2], [W + EAST_POND.x0, 2], [W + EAST_POND.x1, 2]];

// The sim walks the whole farm, the road and the town. The farm's own outer walls are woods, which are solid.
/** The world's tiles are keyed along one row: the screens run west of the farm, so x starts negative. */
const MIN_X = Math.min(...SCREENS.map(s => s.sx)) * W, WORLD_W = (Math.max(...SCREENS.map(s => s.sx)) + 1) * W - MIN_X;
const keyOf = (x: number, y: number) => y * WORLD_W + (x - MIN_X);
const unkey = (k: number): XY => [(k % WORLD_W) + MIN_X, Math.floor(k / WORLD_W)];

/** Breadth-first from the farmer. With a target, it stops once every tile beside it that is as near as any has been reached. */
function paths(g: Game, target?: XY) {
  const goals = target && new Set(DIRS.map(([, [dx, dy]]) => keyOf(target[0] - dx, target[1] - dy)));
  let near = Infinity;
  const start = keyOf(g.player.x, g.player.y);
  const seen = new Map<number, { d: number; prev: number; dir: Dir | null }>([[start, { d: 0, prev: -1, dir: null }]]);
  const queue = [start];
  if (goals?.has(start)) near = 0;
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head]; const [cx, cy] = unkey(c);
    if (seen.get(c)!.d >= near) break;
    for (const [dir, [dx, dy]] of DIRS) {
      const nx = cx + dx, ny = cy + dy, k = keyOf(nx, ny);
      if (nx < MIN_X || ny < 0 || nx >= MIN_X + WORLD_W || ny >= FARM_ROWS - 1 || seen.has(k) || !walkable(g, nx, ny)) continue;
      seen.set(k, { d: seen.get(c)!.d + 1, prev: c, dir }); queue.push(k);
      if (goals?.has(k)) near = Math.min(near, seen.get(k)!.d);
    }
  }
  return seen;
}

/** Walk to a tile next to (tx, ty) and face it. False if the day ended or it can't be reached. */
function goFace(g: Game, tx: number, ty: number): boolean {
  const seen = paths(g, [tx, ty]);
  let best: { k: number; face: Dir; d: number } | null = null;
  for (const [dir, [dx, dy]] of DIRS) {
    const k = keyOf(tx - dx, ty - dy);
    const e = seen.get(k); if (!e) continue;
    if (!best || e.d < best.d) best = { k, face: dir, d: e.d };
  }
  if (!best) return false;
  const path: Dir[] = [];
  for (let c = best.k; seen.get(c)!.prev >= 0; c = seen.get(c)!.prev) path.unshift(seen.get(c)!.dir!);
  const day = g.dayCount;
  for (const d of path) { walk(g, d); if (g.dayCount !== day || g.phase !== 'farm') return false; }
  g.player.facing = best.face;
  return true;
}
const distTo = (g: Game, x: number, y: number) => Math.abs(g.player.x - x) + Math.abs(g.player.y - y);

function fieldTiles(g: Game): XY[] {
  const tiles: XY[] = [];
  for (let y = 0; y < FARM_ROWS; y++) for (let x = 0; x < FARM_COLS; x++) if (plotAt(g, x, y)) tiles.push([x, y]);
  return tiles;
}
/** Sprinklers go on a plus-shaped lattice, so no two water the same plot. */
const lattice = (x: number, y: number) => (x + 2 * y) % 5 === 0;

// ---------------------------------------------------------------- the bin

/** Fill whatever orders the basket can, then sell produce no open order could use. */
function atBin(g: Game, last: boolean, t: Tally) {
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < g.orders.length; i++) {
      const o = g.orders[i]; if (o.filled) continue;
      let found: number[] | null = null;
      const search = (start: number, sel: number[]) => {
        if (found) return;
        if (sel.length === o.count) { if (fills(o, sel.map(u => g.basket.find(p => p.uid === u)!))) found = [...sel]; return; }
        for (let k = start; k < g.basket.length; k++) search(k + 1, [...sel, g.basket[k].uid]);
      };
      search(0, []);
      if (found) { g.shipSel = found; if (fillOrder(g, i)) t.orderCoins += o.reward; }
    }
  }
  const useful = (crop: CropId) => g.orders.some(o => !o.filled && (o.crop === crop || (o.family && CROPS[crop].family === o.family)
    || (o.kind === 'sisters' && SISTERS.includes(crop)) || o.kind === 'variety'));
  const crowded = g.basket.length >= basketSize(g) - 1;
  const sell = g.basket.filter(p => last || crowded || !useful(p.crop));
  for (const p of sell) { t.sold[CROPS[p.crop].family]++; if (p.quality >= 2) t.goldSold++; }
  g.shipSel = sell.map(p => p.uid);
  if (g.shipSel.length) sellSelected(g);
}
function goToBin(g: Game, last: boolean, t: Tally) { if (goFace(g, ...BIN)) atBin(g, last, t); }

// ---------------------------------------------------------------- a day

/**
 * The seed worth most a day in the ground (what it sells for over the days it takes to ripen), less
 * a little for each plot already sown with its crop, so the field is not all one thing.
 */
const worth = (g: Game, c: CropId) => CROPS[c].price / CROPS[c].days / (1 + g.plots.filter(p => p.crop?.seed.crop === c).length / 5);
const priciest = (hand: Seed[], g: Game) => hand.reduce((b, s, i) => (worth(g, s.crop) > worth(g, hand[b].crop) ? i : b), 0);

/** The door of the store, in the world, and the lane tile in front of it. */
const STORE_DOOR: XY = [SCREENS.find(sc => sc.id === 'town')!.sx * W + STORE.door.x, STORE.door.y];

/**
 * A trip to the store: walk the lane to town, buy seeds for the plots to sow and Sprinklers while
 * the purse and the plan allow, and walk home. It leaves the farmer where they stood, near the
 * lane, as it would take them there anyway. False if the day ended on the way.
 */
function townTrip(g: Game, opts: Options, empties: number, spend: Spend): boolean {
  const day = g.dayCount;
  if (!goFace(g, ...STORE_DOOR)) return false;
  interact(g); // opens the store: the clock stands still inside
  restock(g, empties);
  while (sprinklerWanted(g, opts) && g.money >= FIXTURES.sprinkler.cost) {
    buyFixture(g, 'sprinkler'); spend.sprinkler += FIXTURES.sprinkler.cost; spend.items++;
  }
  g.modal = null;
  return g.dayCount === day && g.phase === 'farm' && goFace(g, SPAWN_LANE[0], SPAWN_LANE[1]);
}
/** The farmhouse door, from the lane, and the bed beside where the farmer wakes. */
const DOOR: XY = [SPAWN.x, SPAWN.y - 1];
const BED: XY = [BEDSIDE.x, BEDSIDE.y - 1];
/** Out of the house in the morning: down through the doorway, below where they step in. */
function goOut(g: Game) { goFace(g, INDOORS.x, INDOORS.y + 2); }
/** In at the door and over to the bed, then sleep; if the day ends on the way, it ends there anyway. */
function goToBed(g: Game) {
  const day = g.dayCount;
  if (!inHouse(g.player.x, g.player.y) && goFace(g, ...DOOR)) interact(g);
  if (g.dayCount === day && inHouse(g.player.x, g.player.y) && goFace(g, ...BED)) interact(g);
  if (g.dayCount === day && g.phase === 'farm') sleep(g);
}
/** Back on the farm's lane, by the house: where the day starts. */
const SPAWN_LANE: XY = [SPAWN.x, SPAWN.y];

/** Does the farm need a trip to town: nothing to sow with, or Sprinklers waiting to be bought? */
function wantsTown(g: Game, opts: Options, empties: number): boolean {
  const season = seasonCrops(((g.season - 1) % 4) as 0);
  const held = g.pouch.filter(x => season.includes(x.crop)).length;
  if (empties > held && season.some(c => packetPrice(c) <= g.money)) return true;
  return sprinklerWanted(g, opts) && g.money >= FIXTURES.sprinkler.cost;
}

/** Another Sprinkler is part of the plan: the plan buys land first unless it says Sprinklers come first. */
function sprinklerWanted(g: Game, opts: Options) {
  if (!opts.buying || (opts.order === 'land' && g.land.length < HOME_LAND.length)) return false;
  return g.fixtures.filter(f => f.id === 'sprinkler').length + (g.shed.sprinkler ?? 0) < opts.sprinklers;
}

/**
 * Buy packets of the best seed in season until the Pouch holds enough to sow every empty plot it
 * means to, as far as its coins go. A packet is bought for the crop it would plant first.
 */
function restock(g: Game, empties: number) {
  const season = seasonCrops(((g.season - 1) % 4) as 0);
  const held = () => g.pouch.filter(x => season.includes(x.crop)).length;
  while (held() < empties) {
    const best = season.filter(c => packetPrice(c) <= g.money).sort((a, b) => worth(g, b) - worth(g, a))[0];
    if (!best || !buySeeds(g, best)) break;
  }
}

function useForecasts(g: Game) {
  for (let slot = g.forecasts.length - 1; slot >= 0; slot--) {
    const f = g.forecasts[slot];
    const growing = g.plots.filter(p => p.crop && !p.crop.ripe && !isDormant(g, p.crop));
    if (f === 'rain' && growing.filter(p => !p.watered).length < 15) continue;
    if (f === 'heatwave' && growing.length < 15) continue;
    if ((f === 'lightning' || f === 'twinMoon') && !g.hand.length) continue;
    if (f === 'hardFrost') {
      // only to free the slot, and only at the cost of a Radish
      const r = g.hand.findIndex(s => s.crop === 'radish');
      if (r < 0 || g.forecasts.length < 2) continue;
      g.selected = r;
    } else if (g.hand.length) g.selected = priciest(g.hand, g);
    useForecast(g, slot);
  }
}

function farmDay(g: Game, opts: Options, t: Tally, spend: Spend) {
  const day = g.dayCount;
  let trips = 0;
  const alive = () => g.dayCount === day && g.phase === 'farm';
  const lastDay = g.dayInWeek >= TUNING.weekDays;
  if (inHouse(g.player.x, g.player.y)) goOut(g);
  if (g.basket.length) goToBin(g, false, t);
  if (!alive()) return;
  useForecasts(g);

  // set out any Sprinklers waiting in the shed
  while (alive() && (g.shed.sprinkler ?? 0) > 0) {
    const spot = fieldTiles(g).filter(([x, y]) => lattice(x, y) && !fixtureAt(g, x, y) && !plotAt(g, x, y)!.crop)
      .sort((a, b) => distTo(g, ...a) - distTo(g, ...b))[0];
    if (!spot || !goFace(g, ...spot)) break;
    if (plotAt(g, ...spot)!.tilled) use(g, () => untill(g));
    if (!alive()) return;
    g.placing = 'sprinkler';
    const before = g.fixtures.length;
    placeFixture(g);
    if (g.fixtures.length === before) break;
  }

  while (alive() && g.compostLeft > 0) {
    const r = g.hand.findIndex(s => s.crop === 'radish');
    if (r < 0) break;
    const left = g.compostLeft;
    compostSeed(g, r);
    if (g.compostLeft === left) break; // no spare radish to give
  }

  let idle = false;
  for (let guard = 0; guard < 5000 && alive(); guard++) {
    type Task = { x: number; y: number; kind: 'harvest' | 'water' | 'plant' | 'pull' | 'refill' | 'bin'; weight: number };
    const usable = fieldTiles(g).filter(([x, y]) => !fixtureAt(g, x, y));
    // lattice plots are kept clear for the Sprinklers still waiting to go down
    const reserve = (g.shed.sprinkler ?? 0) > 0;
    const empties = usable.filter(([x, y]) => !plotAt(g, x, y)!.crop && !(g.player.x === x && g.player.y === y) && !(reserve && lattice(x, y)));

    const tasks: Task[] = [];
    const add = (kind: Task['kind'], [x, y]: XY, weight = 0) => tasks.push({ x, y, kind, weight });
    const room = g.basket.length < basketSize(g);
    let ripeWaiting = false, needWater = false, byHand = 0;
    for (const [x, y] of usable) {
      const p = plotAt(g, x, y)!;
      if (p.crop?.ripe) { if (room) add('harvest', [x, y], -6); else ripeWaiting = true; continue; }
      if (!p.crop || isDormant(g, p.crop)) continue;
      if (!g.fixtures.some(f => f.id === 'sprinkler' && Math.abs(f.x - x) + Math.abs(f.y - y) === 1)) byHand++;
      if (!p.watered) { needWater = true; if (g.can > 0) add('water', [x, y]); }
    }
    // seeds and Sprinklers are bought in town: a walk west along the lane, so only when there is need
    const demand = opts.waterCap && byHand >= opts.waterCap ? 0 : Math.min(empties.length, opts.waterCap ? opts.waterCap - byHand : Infinity);
    if (trips < 2 && g.minutes < dayLength(g) * 0.8 && wantsTown(g, opts, demand)) {
      trips++;
      if (!townTrip(g, opts, demand, spend)) break;
    }
    if (g.hand.length && !(opts.waterCap && byHand >= opts.waterCap)) {
      if (empties.length) {
        // richest soil first, then ground already tilled, then the nearest
        empties.sort((a, b) => (plotAt(g, ...b)!.richness - plotAt(g, ...a)!.richness) || (+plotAt(g, ...b)!.tilled - +plotAt(g, ...a)!.tilled) || distTo(g, ...a) - distTo(g, ...b));
        add('plant', empties[0]);
      } else {
        const asleep = usable.filter(([x, y]) => { const c = plotAt(g, x, y)!.crop; return c && isDormant(g, c); }).sort((a, b) => distTo(g, ...a) - distTo(g, ...b));
        if (asleep.length) add('pull', asleep[0]);
      }
    }
    if (g.can === 0 && needWater) for (const w of WATER) add('refill', w);
    if (ripeWaiting) add('bin', BIN, -4);
    if (!tasks.length) { idle = true; break; }
    // leave time to reach the bin before the week's orders lapse
    const margin = lastDay ? ((distTo(g, ...BIN) + 2) * (1000 / TUNING.walkSpeed) + 4 * REACT_MS) / msPerMinute(g) : 5;
    if (g.minutes > dayLength(g) - margin) break;
    tasks.sort((a, b) => distTo(g, a.x, a.y) + a.weight - distTo(g, b.x, b.y) - b.weight);
    const task = tasks[0];
    if (!goFace(g, task.x, task.y)) break;
    if (task.kind === 'plant') {
      const p = plotAt(g, task.x, task.y)!;
      if (!p.tilled) { use(g, () => interact(g)); if (!alive()) break; }
      if (g.fertiliser > 0 && p.richness < 2) { use(g, () => fertilise(g)); if (!alive()) break; }
      if (!g.hand.length) continue;
      g.selected = priciest(g.hand, g); t.planted++; use(g, () => interact(g)); if (!alive()) break;
      if (!p.watered && g.can > 0) use(g, () => interact(g));
    } else if (task.kind === 'pull') use(g, () => untill(g));
    else if (task.kind === 'bin') atBin(g, false, t);
    else use(g, () => interact(g));
  }
  if (alive() && lastDay) goToBin(g, true, t);
  t.days++; if (!idle) t.outOfTime++;
  if (alive()) for (const p of g.plots) if (p.crop && !p.crop.ripe && !isDormant(g, p.crop)) { t.growing++; if (!p.watered) t.dry++; }
}

// ---------------------------------------------------------------- the Cart

/** Heirlooms first, then land and Sprinklers in the chosen order, then packs. */
function atCart(g: Game, opts: Options, s: Spend) {
  const pay = (key: Exclude<keyof Spend, 'items'>, purchase: () => void) => { const before = g.money; purchase(); s[key] += before - g.money; s.items++; };
  g.shop.forEach((it, i) => { if (it.kind === 'heirloom' && !it.sold && g.money >= it.cost) pay('heirloom', () => buy(g, i)); });
  // Sprinklers are bought at the store in town, on a trip (see `townTrip`); the Cart sells land
  const next = homestead(g)[0];
  if (next && g.money >= next.cost) pay('land', () => buyHomestead(g, 0));
  g.shop.forEach((it, i) => {
    if (it.kind !== 'pack' || it.sold || g.money < it.cost) return;
    pay('pack', () => buy(g, i));
    const pack = g.pack!;
    if (pack.seeds) {
      const score = (x: Seed) => CROPS[x.crop].price + (x.edition !== 'none' ? 10 : 0);
      choosePack(g, pack.seeds.reduce((b, x, k) => (score(x) > score(pack.seeds![b]) ? k : b), 0));
    } else {
      const k = pack.forecasts!.findIndex(f => f !== 'hardFrost');
      if (choosePack(g, Math.max(0, k))) skipPack(g);
    }
  });
  while (opts.works && allLasting(g, opts)) {
    const next = WORK_ORDER.map((id, i) => ({ i, stage: nextStage(g, id) })).filter(w => w.stage && w.stage.cost <= g.money)
      .sort((a, b) => a.stage!.cost - b.stage!.cost)[0];
    if (!next) break;
    pay('work', () => buyWork(g, next.i));
  }
}

const allLasting = (g: Game, opts: Options) => g.heirlooms.length === Object.keys(HEIRLOOMS).length
  && g.land.length === LAND_ORDER.length && g.fixtures.filter(f => f.id === 'sprinkler').length + (g.shed.sprinkler ?? 0) >= opts.sprinklers;

/** The largest feast the purse covers, once there is nothing left to build. Returns what it cost. */
function atFair(g: Game, opts: Options) {
  if (!opts.buying || !opts.works || WORK_ORDER.some(id => nextStage(g, id))) return 0;
  const i = FEAST_ORDER.reduce((best, id, k) => (FEASTS[id].cost <= g.money ? k : best), -1);
  const before = g.money;
  if (i >= 0) hostFeast(g, i);
  return before - g.money;
}

// ---------------------------------------------------------------- a farm

/** The seed of the nth simulated farm, so a rerun plays the same farms. */
export const seedOf = (n: number) => 500 + n * 7919;

/** Play one farm for some weeks and report each. */
export function play(seed: number, weeks: number, opts: Options = DEFAULTS, kit?: Kit): Week[] {
  TUNING.msPerMinute = (opts.dayLength * 60_000) / TUNING.dayMinutes;
  const g = newRun(seed); g.phase = 'farm';
  if (kit) {
    g.heirlooms = [...kit.heirlooms]; for (const l of kit.land) clearLand(g, l);
    if (kit.sprinklers) { g.shed.sprinkler = kit.sprinklers; g.placing = 'sprinkler'; }
    // the first morning has already come, so grant what these two would have given it
    g.can = canSize(g);
  }
  const out: Week[] = [];
  for (let w = 0; w < weeks; w++) {
    const spend: Spend = { heirloom: 0, land: 0, sprinkler: 0, pack: 0, work: 0, feast: 0, items: 0 };
    const tally: Tally = { orderCoins: 0, sold: { Root: 0, Greens: 0, Fruit: 0, Field: 0 }, goldSold: 0, planted: 0, days: 0, outOfTime: 0, growing: 0, dry: 0 };
    for (let guard = 0; g.phase === 'farm' && guard < 20; guard++) {
      const day = g.dayCount;
      farmDay(g, opts, tally, spend);
      if (g.phase === 'farm' && g.dayCount === day) goToBed(g);
    }
    // the week's last night changes the phase, which the compiler can't see from the loop above
    let feast = 0;
    if ((g.phase as Phase) === 'fair') { choosePack(g, 0); feast = atFair(g, opts); leaveFair(g); }
    const earned = g.summary!.earned;
    const purseBefore = g.money;
    const affordable = [...g.shop.filter(it => it.kind === 'heirloom'), ...homestead(g).filter(h => h.kind === 'land')]
      .filter(it => it.cost <= g.money).length;
    spend.feast = feast; if (feast) spend.items++;
    if (opts.buying) atCart(g, opts, spend);
    out.push({
      earned, purseBefore, money: g.money, spend,
      heirlooms: g.heirlooms.length, land: g.land.length,
      sprinklers: g.fixtures.filter(f => f.id === 'sprinkler').length,
      affordable, empties: fieldTiles(g).filter(([x, y]) => !plotAt(g, x, y)!.crop && !fixtureAt(g, x, y)).length, tally,
      works: WORK_ORDER.reduce((n, id) => n + (g.works[id] ?? 0), 0),
      feasts: g.feasts.length, grand: g.feasts.filter(f => f.size === 'grand').length,
      book: Object.keys(g.almanac.found).length, keepsakes: [...g.almanac.keepsakes],
    });
    leaveShop(g);
  }
  return out;
}

// ---------------------------------------------------------------- what a purchase is worth

/** `bare` adds an item to a farm with nothing; `full` takes it from a farm with everything. */
export type Context = 'bare' | 'full';
export type Item = HeirloomId | 'sprinklers' | 'meadows' | 'bigMeadows' | 'west' | 'east';

const heirloomIds = () => Object.keys(HEIRLOOMS) as HeirloomId[];

/** The items measured in a context. `meadows` are the two beside the field, `bigMeadows` the three out on the other screens. One small meadow alone is the west when adding, the east when taking. */
export const valueItems = (context: Context): Item[] =>
  [...heirloomIds(), 'sprinklers', 'meadows', 'bigMeadows', context === 'bare' ? 'west' : 'east'];
const BIG_LAND = LAND_ORDER.filter(l => !HOME_LAND.includes(l));

/** The farm that measures `item` in a context; with no item, the context's baseline. */
export function kitFor(context: Context, item: Item | null, sprinklers = DEFAULTS.sprinklers): Kit {
  const add = context === 'bare';
  const kit: Kit = add ? { heirlooms: [], land: [], sprinklers: 0 } : { heirlooms: heirloomIds(), land: [...LAND_ORDER], sprinklers };
  if (item === null) return kit;
  if (item === 'west') kit.land = ['west'];
  else if (item === 'east') kit.land = LAND_ORDER.filter(l => l !== 'east');
  else if (item === 'meadows') kit.land = add ? [...HOME_LAND] : [...BIG_LAND];
  else if (item === 'bigMeadows') kit.land = add ? [...BIG_LAND] : [...HOME_LAND];
  else if (item === 'sprinklers') kit.sprinklers = add ? sprinklers : 0;
  else kit.heirlooms = add ? [item] : kit.heirlooms.filter(h => h !== item);
  return kit;
}

export function priceOf(item: Item, sprinklers = DEFAULTS.sprinklers): number {
  if (item === 'sprinklers') return sprinklers * FIXTURES.sprinkler.cost;
  if (item === 'meadows') return HOME_LAND.reduce((n, l) => n + LAND[l].cost, 0);
  if (item === 'bigMeadows') return BIG_LAND.reduce((n, l) => n + LAND[l].cost, 0);
  if (item === 'west' || item === 'east') return LAND[item].cost;
  return HEIRLOOMS[item].cost;
}
