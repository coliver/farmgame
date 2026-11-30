import { describe, expect, it } from 'vitest';
import { CROPS, STARTING_POUCH, TUNING, inSeason, type CropId, type Quality } from '../src/data';
import { fills, makeOrders, orderRule, orderTitle, salePrice, saleTotal, type Order, type Produce } from '../src/orders';

let uid = 1;
const P = (crop: CropId, quality: Quality = 0): Produce => ({ uid: uid++, crop, quality });
const order = (o: Partial<Order>): Order => ({ kind: 'crop', count: 2, minQuality: 0, reward: 10, filled: false, ...o });
/** A seeded stand-in for the run's random numbers. */
function rng(seed: number) {
  let t = seed;
  return () => { t = (t * 1103515245 + 12345) % 2147483648; return t / 2147483648; };
}

describe('sale prices', () => {
  it('rounds the quality multiplier up per produce', () => {
    expect(salePrice(P('radish', 0), [])).toBe(1);
    expect(salePrice(P('radish', 1), [])).toBe(2);
    expect(salePrice(P('cabbage', 1), [])).toBe(8);
    expect(salePrice(P('cabbage', 3), [])).toBe(15);
    expect(saleTotal([P('radish'), P('kale'), P('squash')], [])).toBe(7);
    expect(saleTotal([], [])).toBe(0);
  });
});

describe('filling orders', () => {
  it('a crop order wants exactly that many of that crop, at the quality asked', () => {
    const o = order({ crop: 'carrot', count: 2, minQuality: 1 });
    expect(fills(o, [P('carrot', 1), P('carrot', 2)])).toBe(true);
    expect(fills(o, [P('carrot', 1), P('carrot', 0)])).toBe(false);
    expect(fills(o, [P('carrot', 1)])).toBe(false);
    expect(fills(o, [P('carrot', 1), P('carrot', 1), P('carrot', 1)])).toBe(false);
    expect(fills(o, [P('carrot', 1), P('parsnip', 1)])).toBe(false);
    expect(fills({ ...o, filled: true }, [P('carrot', 1), P('carrot', 2)])).toBe(false);
  });

  it('a family order takes any crops of that family', () => {
    const o = order({ kind: 'family', family: 'Root', count: 3 });
    expect(fills(o, [P('radish'), P('carrot'), P('potato')])).toBe(true);
    expect(fills(o, [P('radish'), P('carrot'), P('kale')])).toBe(false);
  });

  it('Three Sisters wants one Corn, one Bean and one Squash', () => {
    const o = order({ kind: 'sisters', count: 3 });
    expect(fills(o, [P('squash'), P('corn'), P('bean')])).toBe(true);
    expect(fills(o, [P('corn'), P('corn'), P('bean')])).toBe(false);
  });

  it('a variety order wants each produce a different crop', () => {
    const o = order({ kind: 'variety', count: 3 });
    expect(fills(o, [P('radish'), P('kale'), P('corn')])).toBe(true);
    expect(fills(o, [P('radish'), P('radish'), P('corn')])).toBe(false);
  });
});

describe('order words', () => {
  it('titles each kind, with any quality asked', () => {
    expect(orderTitle(order({ crop: 'strawberry', count: 3 }))).toBe('3 Strawberries');
    expect(orderTitle(order({ kind: 'family', family: 'Field', count: 4, minQuality: 1 }))).toBe('4 Field crops, Silver or better');
    expect(orderTitle(order({ kind: 'sisters', count: 3 }))).toBe('Three Sisters');
    expect(orderTitle(order({ kind: 'variety', count: 5 }))).toBe('5 different crops');
  });

  it('spells out each rule', () => {
    expect(orderRule(order({ crop: 'kale', count: 2 }))).toBe('Exactly 2 Kale.');
    expect(orderRule(order({ kind: 'family', family: 'Greens', count: 3, minQuality: 2 })))
      .toBe('Exactly 3 produce from the Greens family, any crops. All Gold quality or better.');
    expect(orderRule(order({ kind: 'sisters', count: 3 }))).toBe('One Corn, one Bean and one Squash.');
    expect(orderRule(order({ kind: 'variety', count: 4 }))).toBe('Exactly 4 produce, each a different crop.');
  });
});

describe('the weekly board', () => {
  const pouch = STARTING_POUCH.map(crop => ({ crop }));

  it('posts the usual number of different orders, every one possible from the Pouch', () => {
    for (let s = 1; s < 200; s++) {
      const orders = makeOrders(pouch, 0, rng(s));
      expect(orders).toHaveLength(TUNING.orders);
      expect(new Set(orders.map(o => `${o.kind}${o.crop ?? ''}${o.family ?? ''}`)).size).toBe(orders.length);
      for (const o of orders) {
        expect(o.filled).toBe(false);
        expect(o.reward).toBeGreaterThan(0);
        if (o.kind === 'crop') expect(pouch.filter(s => s.crop === o.crop).length).toBeGreaterThanOrEqual(o.count);
        if (o.kind === 'family') expect(pouch.filter(s => CROPS[s.crop].family === o.family).length).toBeGreaterThanOrEqual(o.count);
        if (o.kind === 'variety') expect(new Set(pouch.map(s => s.crop)).size).toBeGreaterThanOrEqual(o.count);
        if (o.crop) expect(inSeason(o.crop, 0)).toBe(true);
      }
    }
  });

  it('pays a multiple of what the produce would sell for', () => {
    const [o] = makeOrders([{ crop: 'carrot' }, { crop: 'carrot' }], 0, () => 0.99, 1);
    expect(o).toMatchObject({ kind: 'crop', crop: 'carrot', count: 2, minQuality: 0 });
    expect(o.reward).toBe(Math.ceil(2 * 3 * TUNING.orderBonus));
  });

  it('sometimes adds a seed: the crop, one of the family, a sister, or a crop of the season the Pouch lacks', () => {
    const summer = (['corn', 'corn', 'bean', 'bean', 'squash', 'squash', 'tomato', 'tomato', 'tomato', 'radish', 'radish'] as CropId[])
      .map(crop => ({ crop }));
    const seen = new Map<string, Set<string>>();
    for (let s = 1; s < 400; s++) {
      for (const o of makeOrders(summer, 1, rng(s))) {
        expect(o.seed === undefined || inSeason(o.seed, 1)).toBe(true);
        if (!o.seed) continue;
        if (!seen.has(o.kind)) seen.set(o.kind, new Set());
        seen.get(o.kind)!.add(o.seed);
        if (o.kind === 'crop') expect(o.seed).toBe(o.crop);
        if (o.kind === 'family') expect(CROPS[o.seed].family).toBe(o.family);
        if (o.kind === 'sisters') expect(['corn', 'bean', 'squash']).toContain(o.seed);
        if (o.kind === 'variety') expect(summer.some(s => s.crop === o.seed)).toBe(false);
      }
    }
    expect([...seen.keys()].sort()).toEqual(['crop', 'family', 'sisters', 'variety']);
  });

  it('a variety order from a Pouch holding every crop gifts any crop', () => {
    const every = (Object.keys(CROPS) as CropId[]).map(crop => ({ crop }));
    const seeds = new Set<string>();
    for (let s = 1; s < 300; s++) for (const o of makeOrders(every, 2, rng(s))) if (o.kind === 'variety' && o.seed) seeds.add(o.seed);
    expect(seeds.size).toBeGreaterThan(0);
    for (const c of seeds) expect(inSeason(c as CropId, 2)).toBe(true);
  });

  it('asks only for crops in season', () => {
    expect(makeOrders([{ crop: 'corn' }, { crop: 'corn' }, { crop: 'corn' }], 0, rng(3))).toEqual([]);
    expect(makeOrders([{ crop: 'corn' }, { crop: 'corn' }, { crop: 'corn' }], 1, rng(3)).length).toBeGreaterThan(0);
  });

  it('posts what it can from a thin Pouch, and nothing from an empty one', () => {
    expect(makeOrders([{ crop: 'kale' }, { crop: 'kale' }], 0, rng(3))).toHaveLength(1);
    expect(makeOrders([], 0, rng(3))).toEqual([]);
  });
});
