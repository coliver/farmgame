// Display order of produce at the Shipping Bin. It never changes the basket itself.
import { CROPS } from './data';
import { salePrice, type Produce } from './orders';

export const SORTS = {
  harvest: 'Harvest', crop: 'Crop', family: 'Family', quality: 'Quality', price: 'Price',
} as const;
export type SortMode = keyof typeof SORTS;

/** A sorted copy. Ties keep harvest order. */
export function sortProduce(list: readonly Produce[], mode: SortMode): Produce[] {
  if (mode === 'harvest') return [...list];
  const tally = (key: (p: Produce) => string) => {
    const n = new Map<string, number>();
    for (const p of list) n.set(key(p), (n.get(key(p)) ?? 0) + 1);
    return (p: Produce) => n.get(key(p))!;
  };
  const crops = tally(p => p.crop);
  const families = tally(p => CROPS[p.crop].family);
  const byPrice = (a: Produce, b: Produce) => CROPS[b.crop].price - CROPS[a.crop].price;
  const byName = (a: Produce, b: Produce) => a.crop.localeCompare(b.crop);
  const byQuality = (a: Produce, b: Produce) => b.quality - a.quality;
  const order: Record<Exclude<SortMode, 'harvest'>, (a: Produce, b: Produce) => number> = {
    // the biggest groups first, for orders of one crop
    crop: (a, b) => crops(b) - crops(a) || byPrice(a, b) || byName(a, b) || byQuality(a, b),
    // the largest family first, with matching crops side by side inside it
    family: (a, b) => families(b) - families(a) || CROPS[a.crop].family.localeCompare(CROPS[b.crop].family)
      || crops(b) - crops(a) || byName(a, b) || byQuality(a, b),
    quality: (a, b) => byQuality(a, b) || byPrice(a, b) || byName(a, b),
    // what each fetches at the bin, quality included
    price: (a, b) => salePrice(b, []) - salePrice(a, []) || byQuality(a, b) || byName(a, b),
  };
  return [...list].sort(order[mode]);
}

// ---------------------------------------------------------------- preference

const KEY = 'yield.sort';
function read(): SortMode {
  try {
    const v = localStorage.getItem(KEY);
    if (v && Object.hasOwn(SORTS, v)) return v as SortMode;
  } catch { /* storage blocked */ }
  return 'harvest';
}
let current = read();
export const sortMode = () => current;
export function setSortMode(mode: SortMode) {
  current = mode;
  try { localStorage.setItem(KEY, mode); } catch { /* the choice lasts until reload */ }
}
