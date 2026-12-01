// The Almanac: a book of everything the farm has found. Pure: no DOM, no game state.
import {
  CROPS, FAMILIES, HEIRLOOMS, QUALITY_NAME,
  type CropId, type Family, type HeirloomId, type KeepsakeId, type Quality,
} from './data';
import type { Order } from './orders';

/** An order's stamp: one for single-crop orders, one for each family, and one each for the rest. */
export type StampId = 'crop' | Family | 'sisters' | 'variety';
export type EntryId = `crop:${CropId}:${Quality}` | `order:${StampId}` | `heirloom:${HeirloomId}`;
export type PageId = 'crops' | 'orders' | 'heirlooms';

export interface Almanac {
  /** Each entry found, with the season it was first found in (as `Game.season`): 0 if that was
   *  before the book was begun. */
  found: Partial<Record<EntryId, number>>;
  /** Produce of each crop harvested since the book was begun. */
  harvested: Partial<Record<CropId, number>>;
  /** Entries written since the book was last closed. */
  fresh: EntryId[];
  /** Keepsakes already given. */
  keepsakes: KeepsakeId[];
}
export const newAlmanac = (): Almanac => ({ found: {}, harvested: {}, fresh: [], keepsakes: [] });

// ---------------------------------------------------------------- entries

export const CROP_IDS = Object.keys(CROPS) as CropId[];
export const HEIRLOOM_IDS = Object.keys(HEIRLOOMS) as HeirloomId[];
export const QUALITIES: readonly Quality[] = [0, 1, 2, 3];
export const STAMP_IDS: readonly StampId[] = ['crop', ...FAMILIES, 'sisters', 'variety'];
export const STAMP_NAME: Record<StampId, string> = {
  crop: 'One-crop order', Root: 'Root order', Greens: 'Greens order', Fruit: 'Fruit order', Field: 'Field crop order',
  sisters: 'Three Sisters order', variety: 'Different-crops order',
};

export const cropEntry = (crop: CropId, q: Quality): EntryId => `crop:${crop}:${q}`;
/** A harvest of one quality fills the marks below it too, lowest first. */
export const cropEntries = (crop: CropId, q: Quality): EntryId[] =>
  QUALITIES.filter(x => x <= q).map(x => cropEntry(crop, x));
export const orderEntry = (s: StampId): EntryId => `order:${s}`;
export const heirloomEntry = (h: HeirloomId): EntryId => `heirloom:${h}`;
export const stampOf = (o: Order): StampId => (o.kind === 'family' ? o.family! : o.kind);

/** "Silver Kale", "Root order", "Lucky Clover". */
export function entryTitle(id: EntryId): string {
  const [kind, key, q] = id.split(':');
  if (kind === 'crop') return `${QUALITY_NAME[Number(q)]} ${CROPS[key as CropId].name}`;
  if (kind === 'order') return STAMP_NAME[key as StampId];
  return HEIRLOOMS[key as HeirloomId].name;
}

export const PAGE_IDS: readonly PageId[] = ['crops', 'orders', 'heirlooms'];
export const PAGES: Record<PageId, { name: string; entries: EntryId[] }> = {
  crops: { name: 'Crops', entries: CROP_IDS.flatMap(c => cropEntries(c, 3)) },
  orders: { name: 'Orders', entries: STAMP_IDS.map(orderEntry) },
  heirlooms: { name: 'Heirlooms', entries: HEIRLOOM_IDS.map(heirloomEntry) },
};
export const ENTRY_COUNT = PAGE_IDS.reduce((n, p) => n + PAGES[p].entries.length, 0);

// ---------------------------------------------------------------- sets and keepsakes

/** A set of entries whose completion earns a keepsake. `quality` marks the crop sets. */
export interface KeepsakeSet { keepsake: KeepsakeId; page: PageId; goal: string; entries: EntryId[]; quality?: Quality }
const everyCrop = (keepsake: KeepsakeId, quality: Quality, goal: string): KeepsakeSet =>
  ({ keepsake, page: 'crops', goal, quality, entries: CROP_IDS.map(c => cropEntry(c, quality)) });
export const SETS: readonly KeepsakeSet[] = [
  everyCrop('sundial', 0, 'Every crop found'),
  everyCrop('birdbath', 1, 'Every crop at Silver'),
  everyCrop('dolly', 2, 'Every crop at Gold'),
  everyCrop('weathervane', 3, 'Every crop at Iridium'),
  { keepsake: 'stall', page: 'orders', goal: 'Every order stamp', entries: PAGES.orders.entries },
  { keepsake: 'chest', page: 'heirlooms', goal: 'Every heirloom', entries: PAGES.heirlooms.entries },
];

// ---------------------------------------------------------------- writing it in

export const isFound = (a: Almanac, id: EntryId) => a.found[id] !== undefined;
export const countFound = (a: Almanac, entries: readonly EntryId[]) => entries.filter(e => isFound(a, e)).length;

/** Write entries in, dated `season`. Returns the ones that were new, in the order given. */
export function record(a: Almanac, entries: readonly EntryId[], season: number): EntryId[] {
  const added: EntryId[] = [];
  for (const id of entries) {
    if (isFound(a, id)) continue;
    a.found[id] = season;
    added.push(id);
  }
  a.fresh.push(...added);
  return added;
}

/** The sets newly complete: each keepsake is noted as given, so it is handed out once. */
export function claim(a: Almanac): KeepsakeSet[] {
  const done = SETS.filter(s => !a.keepsakes.includes(s.keepsake) && countFound(a, s.entries) === s.entries.length);
  a.keepsakes.push(...done.map(s => s.keepsake));
  return done;
}

export const yearOfSeason = (season: number) => Math.floor((season - 1) / 4) + 1;
/** How many entries were first found in a year of the farm. */
export const foundInYear = (a: Almanac, year: number) =>
  Object.values(a.found).filter(s => s > 0 && yearOfSeason(s) === year).length;
