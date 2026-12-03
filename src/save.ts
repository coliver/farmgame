// Autosave to this browser: one run at a time, under a single key.
import { FARM_COLS, FARM_ROWS, H, SPAWN, W, beginAlmanac, groundAt, newRun, playerTile, seasonIdx, yearOf, type Game, type Seed } from './game';
import { newAlmanac } from './almanac';
import { TUNING, type FixtureId, type HeirloomId } from './data';

const KEY = 'yield.save';
const VERSION = 9; // bump when saved runs can no longer be read correctly (2: orders replaced quotas; 3: seasons; 4: heirlooms and the homestead; 5: the Almanac; 6: works; 7: feasts; 8: plots across a 2 × 2 farm; 9: past fairs)

export function saveGame(g: Game) {
  try { localStorage.setItem(KEY, JSON.stringify({ version: VERSION, game: g })); }
  catch { /* storage blocked or full: the run lasts until the page closes */ }
}

/** The saved run, or null if there is none or it cannot be used. */
export function loadGame(): Game | null {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (![2, 3, 4, 5, 6, 7, 8, VERSION].includes(data?.version)) return null;
    const g = data.game as Game;
    if (data.version === 2) fromVersion2(g);
    if (data.version <= 3) fromVersion3(g);
    const bookless = data.version <= 4;
    if (bookless) g.almanac = newAlmanac();
    if (data.version <= 5) g.works = {};
    if (data.version <= 6) g.feasts = [];
    if (data.version <= 7) widenPlots(g);
    if (data.version <= 8) g.fairs = pastFairs(g);
    if (!Object.keys(newRun(0)).every(key => key in g)) return null; // saved before a field existed
    renameSeedMaker(g);
    dropSeedTin(g);
    relinkSeeds(g);
    if (bookless) beginAlmanac(g); // after the renaming, so the book knows each heirloom
    // Nothing mid-flight survives a reload: panels, picks, messages and sounds.
    g.modal = null; g.shipSel = []; g.log = []; g.cues = [];
    return g;
  } catch {
    return null;
  }
}

/**
 * A farm saved before seasons and weather keeps going: its week starts fair and its year's tally
 * starts now. Crops of other seasons already in the ground simply sleep until theirs.
 */
function fromVersion2(g: Game) {
  const fresh = newRun(0);
  g.weather ??= 'fair';
  g.year ??= fresh.year;
  g.fair ??= null;
}

interface Version3 {
  charms?: HeirloomId[];
  fixtureInv?: FixtureId[];
  shop: { kind: string; id: string; cost: number; sold: boolean }[];
}

/**
 * A farm saved with Charms keeps them as Heirlooms, and its unplaced fixtures go to the shed. The
 * Cart's Sprinkler moved to its homestead stock, so it leaves a saved shelf.
 */
function fromVersion3(g: Game) {
  const old = g as unknown as Version3;
  g.heirlooms ??= old.charms ?? [];
  g.shed ??= {};
  for (const id of old.fixtureInv ?? []) g.shed[id] = (g.shed[id] ?? 0) + 1;
  g.placing ??= old.fixtureInv?.[0] ?? null;
  g.land ??= [];
  g.shop = (old.shop ?? []).filter(it => it.kind !== 'fixture')
    .map(it => (it.kind === 'charm' ? { ...it, kind: 'heirloom' } : it)) as Game['shop'];
  delete old.charms; delete old.fixtureInv;
  // Bramble now grows where a few trees stood: a farmer standing there goes home.
  if (groundAt(g, playerTile(g).x, playerTile(g).y) === 'brush') g.player = { ...SPAWN, facing: 'down' };
}

/**
 * Fairs were not recorded before: each year already closed gets a rosette, with no produce named
 * except for a fair still on, whose best is known.
 */
function pastFairs(g: Game): Game['fairs'] {
  // the year turns when the Cart after its fair is left, so a fair or that Cart still on means this year's was held
  const closing = !!g.fair || (g.phase === 'shop' && seasonIdx(g) === 3 && g.week >= TUNING.weeksPerSeason);
  const held = yearOf(g) - 1 + (closing ? 1 : 0);
  return Array.from({ length: Math.max(0, held) }, (_, i) =>
    ({ year: i + 1, best: g.fair && g.fair.year === i + 1 ? g.fair.best : null }));
}

/** The farm was one screen of plots, indexed 20 across: lay them into the 2 × 2 farm's 40 across. */
function widenPlots(g: Game) {
  const old = g.plots;
  g.plots = newRun(0).plots;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (old[y * W + x]) g.plots[y * FARM_COLS + x] = old[y * W + x];
  if (g.plots.length !== FARM_COLS * FARM_ROWS) throw new Error('plots misplaced');
}

/** Seed Maker became the Horn of Plenty: a farm that had it, or was offered it, gets the Horn. */
function renameSeedMaker(g: Game) {
  const now = (id: string) => (id === 'seedMaker' ? 'hornOfPlenty' : id);
  g.heirlooms = g.heirlooms.map(h => now(h) as HeirloomId);
  g.shop = g.shop.map(it => ({ ...it, id: now(it.id) }));
}

/** The Seed Tin went with the random hand: a farm that owned it, or was offered it, gets its $150 back. */
function dropSeedTin(g: Game) {
  const tin = (id: string) => id === 'seedTin';
  if (g.heirlooms.some(tin)) g.money += 150;
  g.heirlooms = g.heirlooms.filter(h => !tin(h));
  g.shop = g.shop.filter(it => !tin(it.id));
}

/** A seed in the hand or ground, hand or ground is the same object as its Pouch entry. JSON loses that. */
function relinkSeeds(g: Game) {
  const pouch = new Map(g.pouch.map(s => [s.uid, s]));
  const own = (s: Seed) => pouch.get(s.uid) ?? s;
  g.hand = g.hand.map(own);
  for (const p of g.plots) if (p.crop) p.crop.seed = own(p.crop.seed);
}
