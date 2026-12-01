// @vitest-environment jsdom
// The Almanac: what writes an entry, the keepsakes a set earns, and a farm that kept no book.
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CROP_IDS, ENTRY_COUNT, HEIRLOOM_IDS, PAGES, SETS, STAMP_IDS, claim, countFound, cropEntries, cropEntry, entryTitle, foundInYear,
  heirloomEntry, newAlmanac, orderEntry, record, stampOf, type EntryId,
} from '../src/almanac';
import { HOMESTEAD, KEEPSAKES, type CropId, type Quality } from '../src/data';
import {
  FIELD, buy, buyHomestead, fillOrder, homestead, interact, leaveFair, newRun, placeFixture, plotAt, seeAlmanac, shedKinds, sleep, untill,
  type Game,
} from '../src/game';
import type { Order } from '../src/orders';
import { loadGame, saveGame } from '../src/save';

function farm(seed = 7): Game {
  const g = newRun(seed);
  g.phase = 'farm';
  return g;
}
/** Harvest a ripe crop from soil of the given richness. */
function reap(g: Game, crop: CropId, richness: 0 | 1 | 2 = 0, iridium = false) {
  const p = plotAt(g, FIELD.x0, FIELD.y0)!;
  p.tilled = true; p.richness = richness;
  p.crop = { seed: { uid: 999, crop, edition: iridium ? 'iridium' : 'none' }, age: 2, target: 2, ripe: true };
  g.player = { x: FIELD.x0, y: FIELD.y0 - 1, facing: 'down' };
  g.basket = []; g.minutes = 0;
  interact(g);
}
const notices = (g: Game) => g.log.filter(l => l.tone === 'stamp').map(l => l.text);
const quiet = (g: Game) => { g.log = []; g.cues = []; };

describe('the book', () => {
  it('has eighty-nine entries on three pages, and a set for each keepsake', () => {
    expect(ENTRY_COUNT).toBe(89);
    expect([PAGES.crops, PAGES.orders, PAGES.heirlooms].map(p => p.entries.length)).toEqual([72, 7, 10]);
    expect(new Set([...PAGES.crops.entries, ...PAGES.orders.entries, ...PAGES.heirlooms.entries]).size).toBe(89);
    expect(SETS.map(s => s.keepsake).sort()).toEqual([...KEEPSAKES].sort());
    expect(KEEPSAKES.some(k => HOMESTEAD.includes(k))).toBe(false);
  });

  it('names its entries', () => {
    expect(entryTitle(cropEntry('kale', 1))).toBe('Silver Kale');
    expect(entryTitle(orderEntry('Field'))).toBe('Field crop order');
    expect(entryTitle(heirloomEntry('rootCellar'))).toBe('Root Cellar');
  });

  it('stamps an order by its kind, and a family order by its family', () => {
    const o = (rest: Partial<Order>) => ({ kind: 'crop', count: 2, minQuality: 0, reward: 1, filled: false, ...rest }) as Order;
    expect(stampOf(o({}))).toBe('crop');
    expect(stampOf(o({ kind: 'family', family: 'Greens' }))).toBe('Greens');
    expect(stampOf(o({ kind: 'sisters' }))).toBe('sisters');
    expect(stampOf(o({ kind: 'variety' }))).toBe('variety');
  });

  it('writes each entry once, keeps its first date, and counts a year', () => {
    const a = newAlmanac();
    expect(record(a, cropEntries('kale', 1), 2)).toEqual(['crop:kale:0', 'crop:kale:1']);
    expect(record(a, cropEntries('kale', 2), 6)).toEqual(['crop:kale:2']);
    record(a, [orderEntry('crop')], 0); // found before the book: in no year
    expect(a.found['crop:kale:0']).toBe(2);
    expect(a.fresh).toHaveLength(4);
    expect([foundInYear(a, 1), foundInYear(a, 2), foundInYear(a, 3)]).toEqual([2, 1, 0]);
  });

  it('gives each keepsake once', () => {
    const a = newAlmanac();
    record(a, PAGES.orders.entries.slice(1), 1);
    expect(claim(a)).toEqual([]);
    record(a, PAGES.orders.entries, 1);
    expect(claim(a).map(s => s.keepsake)).toEqual(['stall']);
    expect(claim(a)).toEqual([]);
  });
});

describe('what writes an entry', () => {
  it('a harvest fills its quality and those below, with one notice and a stamp', () => {
    const g = farm();
    quiet(g);
    reap(g, 'kale', 2);
    expect(Object.keys(g.almanac.found)).toEqual(['crop:kale:0', 'crop:kale:1', 'crop:kale:2']);
    expect(notices(g)).toEqual(['Almanac: Gold Kale written in.']);
    expect(g.cues.filter(c => c === 'stamp')).toHaveLength(1);
    expect(g.almanac.harvested.kale).toBe(1);
    quiet(g);
    reap(g, 'kale', 0); // nothing new, but it is counted
    expect(notices(g)).toEqual([]);
    expect(g.cues).not.toContain('stamp');
    expect(g.almanac.harvested.kale).toBe(2);
    reap(g, 'kale', 0, true);
    expect(notices(g)).toEqual(['Almanac: Iridium Kale written in.']);
  });

  it('counts every produce of a harvest', () => {
    const g = farm();
    const p = plotAt(g, FIELD.x0, FIELD.y0)!;
    p.tilled = true;
    p.crop = { seed: { uid: 1, crop: 'kale', edition: 'twin' }, age: 2, target: 2, ripe: true };
    g.player = { x: FIELD.x0, y: FIELD.y0 - 1, facing: 'down' };
    interact(g);
    expect(g.almanac.harvested.kale).toBe(2);
  });

  it('a filled order is stamped, and an heirloom bought is framed', () => {
    const g = farm();
    g.season = 6;
    g.orders = [{ kind: 'crop', crop: 'kale', count: 1, minQuality: 0, reward: 5, filled: false }];
    g.basket = [{ uid: 1, crop: 'kale', quality: 0 }];
    g.shipSel = [1];
    fillOrder(g, 0);
    expect(g.almanac.found['order:crop']).toBe(6);
    g.phase = 'shop'; g.money = 500;
    g.shop = [{ kind: 'heirloom', id: 'rootCellar', cost: 150, sold: false }];
    buy(g, 0);
    expect(g.almanac.found['heirloom:rootCellar']).toBe(6);
    expect(notices(g)).toContain('Almanac: Root Cellar written in.');
  });

  it('closing the book leaves nothing marked new', () => {
    const g = farm();
    reap(g, 'kale');
    expect(g.almanac.fresh).not.toEqual([]);
    seeAlmanac(g);
    expect(g.almanac.fresh).toEqual([]);
    expect(countFound(g.almanac, PAGES.crops.entries)).toBe(1);
  });
});

describe('keepsakes', () => {
  it('wait in the shed when a set is complete, and are placed and lifted like anything else', () => {
    const g = farm();
    record(g.almanac, CROP_IDS.filter(c => c !== 'kale').map(c => cropEntry(c, 0)), 1);
    quiet(g);
    reap(g, 'kale');
    expect(g.shed).toEqual({ sundial: 1 });
    expect(g.placing).toBe('sundial');
    expect(g.cues).toContain('keepsake');
    expect(notices(g).at(-1)).toBe('Every crop found: the Sundial waits in your shed.');
    g.player = { x: 10, y: 4, facing: 'up' };
    placeFixture(g);
    expect(g.fixtures).toEqual([{ id: 'sundial', x: 10, y: 3 }]);
    untill(g);
    expect(shedKinds(g)).toEqual(['sundial']);
    quiet(g);
    reap(g, 'kale'); // already given
    expect(g.shed).toEqual({ sundial: 1 });
  });

  it('are listed after the Cart\'s things, never sold, and leave the chosen thing alone', () => {
    const g = farm();
    g.money = 100;
    buyHomestead(g, homestead(g).findIndex(h => h.id === 'bench'));
    record(g.almanac, HEIRLOOM_IDS.slice(1).map(heirloomEntry), 1);
    g.shop = [{ kind: 'heirloom', id: HEIRLOOM_IDS[0], cost: 0, sold: false }];
    buy(g, 0);
    expect(shedKinds(g)).toEqual(['bench', 'chest']);
    expect(g.placing).toBe('bench');
    expect(homestead(g).some(h => (KEEPSAKES as string[]).includes(h.id))).toBe(false);
  });
});

describe('the year', () => {
  it('entries written in a year are counted at its fair', () => {
    const g = farm();
    g.season = 4; g.week = 3; g.dayInWeek = 5;
    reap(g, 'rye');
    sleep(g);
    expect(g.phase).toBe('fair');
    expect(foundInYear(g.almanac, g.fair!.year)).toBe(1);
    leaveFair(g);
  });
});

describe('a farm saved before the Almanac', () => {
  beforeEach(() => localStorage.clear());
  /** Save a farm, strip its book and mark it as the version before. */
  function old(g: Game, version = 4) {
    saveGame(g);
    const data = JSON.parse(localStorage.getItem('yield.save')!);
    delete data.game.almanac;
    localStorage.setItem('yield.save', JSON.stringify({ ...data, version }));
    return loadGame()!;
  }
  const found = (g: Game) => Object.keys(g.almanac.found).sort();

  it('begins one from what it can still show, undated', () => {
    const g = farm();
    g.heirlooms = ['rootCellar'];
    g.basket = [{ uid: 1, crop: 'kale', quality: 1 }];
    g.year = { earned: 9, ordersFilled: 1, harvested: 3, kinds: ['carrot'], best: { crop: 'parsnip', quality: 2 as Quality } };
    g.orders[0] = { kind: 'variety', count: 3, minQuality: 0, reward: 9, filled: true };
    const back = old(g);
    const expected: EntryId[] = [
      'heirloom:rootCellar', 'crop:kale:0', 'crop:kale:1', 'crop:carrot:0',
      'crop:parsnip:0', 'crop:parsnip:1', 'crop:parsnip:2', 'order:variety',
    ];
    expect(found(back)).toEqual([...expected].sort());
    expect(Object.values(back.almanac.found).every(s => s === 0)).toBe(true);
    expect(back.almanac.fresh).toHaveLength(expected.length);
    expect(back.almanac.harvested).toEqual({});
    expect(back.log).toEqual([]);
    expect(back.cues).toEqual([]);
  });

  it('includes the year just closed if it was saved at the fair', () => {
    const g = farm();
    g.phase = 'fair';
    g.fair = { year: 1, earned: 1, ordersFilled: 0, harvested: 1, kinds: ['leek'], best: null };
    expect(found(old(g))).toEqual(['crop:leek:0']);
  });

  it('hands over the keepsakes it has already earned', () => {
    const g = farm();
    g.heirlooms = [...HEIRLOOM_IDS];
    const back = old(g);
    expect(back.shed).toEqual({ chest: 1 });
    expect(back.almanac.keepsakes).toEqual(['chest']);
    saveGame(back);
    expect(loadGame()!.shed).toEqual({ chest: 1 }); // once only
  });

  it('works for older saves too, with Seed Maker renamed first', () => {
    const g = farm();
    saveGame(g);
    const data = JSON.parse(localStorage.getItem('yield.save')!);
    for (const key of ['almanac', 'heirlooms', 'shed', 'placing', 'land']) delete data.game[key];
    data.game.charms = ['seedMaker'];
    localStorage.setItem('yield.save', JSON.stringify({ ...data, version: 3 }));
    expect(found(loadGame()!)).toEqual(['heirloom:hornOfPlenty']);
  });

  it('keeps a current book as it is, and rejects a current save without one', () => {
    const g = farm();
    reap(g, 'kale', 1);
    saveGame(g);
    expect(loadGame()!.almanac).toEqual(g.almanac);
    expect(newRun(1).almanac).toEqual(newAlmanac());
    const data = JSON.parse(localStorage.getItem('yield.save')!);
    delete data.game.almanac;
    localStorage.setItem('yield.save', JSON.stringify(data));
    expect(loadGame()).toBeNull();
    expect(STAMP_IDS).toHaveLength(7);
  });
});
