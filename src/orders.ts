// Sale prices and the weekly order board. Pure: no DOM, no game state.
import {
  CROPS, FAMILIES, FAMILY_HEIRLOOM, QUALITY_NAME, QUALITY_PRICE, TUNING, inSeason, seasonCrops,
  type CropId, type Family, type HeirloomId, type Quality, type SeasonIdx,
} from './data';

export interface Produce { uid: number; crop: CropId; quality: Quality }

// ---------------------------------------------------------------- selling

/** Coins one produce fetches at the Shipping Bin. `bonus` is added to each, as in a Market week. */
export function salePrice(p: Produce, heirlooms: readonly HeirloomId[], bonus = 0): number {
  const c = CROPS[p.crop];
  let coins = Math.ceil(c.price * QUALITY_PRICE[p.quality]) + bonus;
  if (heirlooms.includes(FAMILY_HEIRLOOM[c.family])) coins++;
  if (heirlooms.includes('goldenHoe') && p.quality >= 2) coins++;
  return coins;
}

export const saleTotal = (list: readonly Produce[], heirlooms: readonly HeirloomId[], bonus = 0) =>
  list.reduce((sum, p) => sum + salePrice(p, heirlooms, bonus), 0);

// ---------------------------------------------------------------- orders

/**
 * A request on the weekly board. `crop`: that many of one crop. `family`: that many from one
 * family. `sisters`: one Corn, one Bean, one Squash. `variety`: that many different crops.
 */
export type OrderKind = 'crop' | 'family' | 'sisters' | 'variety';

export interface Order {
  kind: OrderKind;
  count: number;
  crop?: CropId;
  family?: Family;
  /** Every produce must be at least this good. */
  minQuality: Quality;
  reward: number;
  /** A seed of this crop joins the Pouch when the order is filled. */
  seed?: CropId;
  filled: boolean;
}

export const SISTERS: readonly CropId[] = ['corn', 'bean', 'squash'];

const FAMILY_PLURAL: Record<Family, string> = { Root: 'Roots', Greens: 'Greens', Fruit: 'Fruit', Field: 'Field crops' };

/** Does this exact selection fill the order? Nothing more, nothing less. */
export function fills(o: Order, sel: readonly Produce[]): boolean {
  if (o.filled || sel.length !== o.count) return false;
  if (sel.some(p => p.quality < o.minQuality)) return false;
  switch (o.kind) {
    case 'crop': return sel.every(p => p.crop === o.crop);
    case 'family': return sel.every(p => CROPS[p.crop].family === o.family);
    case 'sisters': return SISTERS.every(c => sel.some(p => p.crop === c));
    case 'variety': return new Set(sel.map(p => p.crop)).size === sel.length;
  }
}

/** "3 Carrots", "4 Roots, Silver or better", "Three Sisters", "4 different crops". */
export function orderTitle(o: Order): string {
  const base = orderWhat(o);
  return o.minQuality ? `${base}, ${QUALITY_NAME[o.minQuality]} or better` : base;
}

/** What the order asks for, leaving out the quality: "4 Roots". */
export function orderWhat(o: Order): string {
  return o.kind === 'crop' ? `${o.count} ${CROPS[o.crop!].plural}`
    : o.kind === 'family' ? `${o.count} ${FAMILY_PLURAL[o.family!]}`
    : o.kind === 'sisters' ? 'Three Sisters'
    : `${o.count} different crops`;
}

/** What the order asks for, in a sentence, for the hover card. */
export function orderRule(o: Order): string {
  const q = o.minQuality ? ` All ${QUALITY_NAME[o.minQuality]} quality or better.` : '';
  const what = o.kind === 'crop' ? `Exactly ${o.count} ${CROPS[o.crop!].plural}.`
    : o.kind === 'family' ? `Exactly ${o.count} produce from the ${o.family} family, any crops.`
    : o.kind === 'sisters' ? 'One Corn, one Bean and one Squash.'
    : `Exactly ${o.count} produce, each a different crop.`;
  return what + q;
}

const priceAt = (crop: CropId, q: Quality) => salePrice({ uid: 0, crop, quality: q }, []);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** What the order's produce would sell for at the bin, before the order's bonus. Family and
 *  variety orders are priced at the average of the season's crops they could be filled with. */
function worth(o: Omit<Order, 'reward' | 'filled'>, crops: readonly CropId[]): number {
  switch (o.kind) {
    case 'crop': return o.count * priceAt(o.crop!, o.minQuality);
    case 'family': return o.count * mean(crops.filter(c => CROPS[c].family === o.family).map(c => priceAt(c, o.minQuality)));
    case 'sisters': return SISTERS.reduce((s, c) => s + priceAt(c, o.minQuality), 0);
    case 'variety': return o.count * mean(crops.map(c => priceAt(c, o.minQuality)));
  }
}

/** A whole number from lo to hi inclusive. */
const between = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

/**
 * This week's board. Every order asks only for crops in season that the Pouch holds enough seeds
 * of, so each one can be grown. Some orders also give a seed: of that crop, of that family, or for
 * a variety order, a crop of the season the Pouch lacks, so the collection grows.
 */
export function makeOrders(allSeeds: readonly { crop: CropId }[], season: SeasonIdx, rng: () => number, n = TUNING.orders): Order[] {
  const pouch = allSeeds.filter(s => inSeason(s.crop, season));
  const copies = new Map<CropId, number>();
  for (const s of pouch) copies.set(s.crop, (copies.get(s.crop) ?? 0) + 1);
  const owned = [...copies.keys()];
  const all = seasonCrops(season);
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rng() * xs.length)];

  type Draft = Omit<Order, 'reward' | 'filled'>;
  const options: (() => Draft)[] = [];
  for (const [crop, k] of copies) {
    if (k >= 2) options.push(() => ({ kind: 'crop', crop, count: between(rng, 2, Math.min(4, k)), minQuality: rng() < 0.25 ? 1 : 0 }));
  }
  for (const family of FAMILIES) {
    const k = pouch.filter(s => CROPS[s.crop].family === family).length;
    if (k >= 3) options.push(() => ({ kind: 'family', family, count: between(rng, 3, Math.min(5, k)), minQuality: rng() < 0.25 ? 1 : 0 }));
  }
  if (SISTERS.every(c => copies.has(c))) options.push(() => ({ kind: 'sisters', count: 3, minQuality: 0 }));
  if (owned.length >= 3) options.push(() => ({ kind: 'variety', count: between(rng, 3, Math.min(5, owned.length)), minQuality: 0 }));

  const orders: Order[] = [];
  const pool = [...options];
  while (orders.length < n && pool.length) {
    const draft = pool.splice(Math.floor(rng() * pool.length), 1)[0]();
    if (rng() < 1 / 3) {
      const lacking = all.filter(c => !copies.has(c));
      draft.seed = draft.kind === 'crop' ? draft.crop
        : draft.kind === 'family' ? pick(all.filter(c => CROPS[c].family === draft.family))
        : draft.kind === 'sisters' ? pick(SISTERS)
        : pick(lacking.length ? lacking : all);
    }
    orders.push({ ...draft, reward: Math.ceil(worth(draft, all) * TUNING.orderBonus), filled: false });
  }
  return orders;
}
