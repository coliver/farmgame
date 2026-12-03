// Seasons, dormancy, weekly weather and the harvest fair: the rules of Step 2.
import { describe, expect, it } from 'vitest';
import {
  FIELD, buy, choosePack, dayLength, interact, msPerMinute, isDormant, leaveFair, leaveShop, newRun, plotAt, previewAction,
  priceOf, sellSelected, sleep, toggleShip, untill, useForecast, type Game,
} from '../src/game';
import { CROPS, STARTING_POUCH, TUNING, WEATHER_ODDS, inSeason, seasonCrops, seasonList, type CropId, type WeatherId } from '../src/data';

const fx = FIELD.x0, fy = FIELD.y0;

function farm(seed = 7): Game {
  const g = newRun(seed);
  g.phase = 'farm';
  return g;
}
function faceField(g: Game, x = fx, y = fy) { g.player = { x, y: y - 1, facing: 'down' }; }
function planted(g: Game, crop: CropId, x = fx, y = fy) {
  const p = plotAt(g, x, y)!;
  p.tilled = true;
  p.crop = { seed: { uid: 10_000 + x * 100 + y, crop, edition: 'none' }, age: 0, target: 2, ripe: false };
  return p;
}
/** Sleep through the rest of the week to the Cart. */
function toCart(g: Game) {
  while (g.phase === 'farm') sleep(g);
}
/** Play on to the start of the next week, buying nothing. */
function nextWeek(g: Game) {
  toCart(g);
  if (g.phase === 'fair') leaveFair(g);
  g.pack = null;
  leaveShop(g);
}

describe('seasonal crops', () => {
  it('each season has 6 to 8 crops, and every crop grows in at least one', () => {
    for (const s of [0, 1, 2, 3] as const) {
      expect(seasonCrops(s).length).toBeGreaterThanOrEqual(6);
      expect(seasonCrops(s).length).toBeLessThanOrEqual(8);
    }
    for (const c of Object.values(CROPS)) expect(c.seasons.length).toBeGreaterThan(0);
    expect(seasonList('radish')).toBe('Spring and Summer');
    expect(seasonList('pumpkin')).toBe('Fall');
  });

  it('the Three Sisters grow together in Summer', () => {
    for (const c of ['corn', 'bean', 'squash'] as CropId[]) expect(inSeason(c, 1)).toBe(true);
  });

  it('a farm starts with Spring seeds only', () => {
    expect(STARTING_POUCH.every(c => inSeason(c, 0))).toBe(true);
  });

  it('only seeds in season are drawn, through a reshuffle and into the next season', () => {
    const g = farm();
    g.pouch.push({ uid: 9001, crop: 'melon', edition: 'none' });
    for (let w = 0; w < 4; w++) {
      for (let d = 0; d < TUNING.weekDays; d++) {
        const s = ((g.season - 1) % 4) as 0;
        expect(g.hand.every(x => inSeason(x.crop, s))).toBe(true);
        sleep(g);
        if (g.phase !== 'farm') break;
      }
      g.pack = null;
      leaveShop(g);
    }
    expect(g.season).toBe(2);
    expect(g.hand.some(s => s.crop === 'melon')).toBe(true);
  });
});

describe('a new season brings its seeds', () => {
  it('the last Cart of a season gifts one of each missing crop and fills the season to the target', () => {
    const g = farm();
    for (let w = 0; w < TUNING.weeksPerSeason - 1; w++) nextWeek(g);
    toCart(g);
    const bundle = g.summary!.bundle!;
    const summer = seasonCrops(1);
    const before = g.pouch.length - bundle.length;
    expect(before).toBe(STARTING_POUCH.length);
    for (const c of summer.filter(c => !STARTING_POUCH.includes(c))) expect(bundle.some(s => s.crop === c)).toBe(true);
    expect(g.pouch.filter(s => inSeason(s.crop, 1))).toHaveLength(TUNING.bundleTarget);
    expect(bundle.every(s => inSeason(s.crop, 1) && s.edition === 'none')).toBe(true);
  });

  it('a Pouch already full for the season still gets a small gift', () => {
    const g = farm();
    for (const c of seasonCrops(1)) for (let i = 0; i < 3; i++) g.pouch.push({ uid: 5000 + g.pouch.length, crop: c, edition: 'none' });
    g.week = TUNING.weeksPerSeason;
    toCart(g);
    expect(g.summary!.bundle).toHaveLength(TUNING.bundleMin);
  });

  it('mid-season Carts bring no bundle, and their seed packets hold the season ahead', () => {
    const g = farm(11);
    toCart(g);
    expect(g.summary!.bundle).toBeUndefined();
    g.money = 999;
    g.shop.push({ kind: 'pack', id: 'seed', cost: 1, sold: false });
    buy(g, g.shop.length - 1);
    expect(g.pack!.seeds!.every(s => inSeason(s.crop, 0))).toBe(true);
    g.pack = null;
    leaveShop(g);
    g.week = TUNING.weeksPerSeason;
    toCart(g);
    g.shop.push({ kind: 'pack', id: 'seed', cost: 1, sold: false });
    buy(g, g.shop.length - 1);
    expect(g.pack!.seeds!.every(s => inSeason(s.crop, 1))).toBe(true);
  });
});

describe('dormancy', () => {
  it('a crop out of season sleeps: it does not grow, even watered, and wakes when its season returns', () => {
    const g = farm();
    const p = planted(g, 'melon');
    expect(isDormant(g, p.crop!)).toBe(true);
    p.watered = true;
    sleep(g);
    expect(p.crop!.age).toBe(0);
    g.season = 2;
    p.watered = true;
    sleep(g);
    expect(isDormant(g, p.crop!)).toBe(false);
    expect(p.crop!.age).toBe(1);
  });

  it('a ripe crop is never asleep, and can be harvested in any season', () => {
    const g = farm();
    faceField(g);
    const p = planted(g, 'melon');
    p.crop!.ripe = true;
    expect(isDormant(g, p.crop!)).toBe(false);
    interact(g);
    expect(g.basket.map(b => b.crop)).toEqual(['melon']);
  });

  it('pressing E on a sleeping crop says when it wakes, and does not water it', () => {
    const g = farm();
    faceField(g);
    planted(g, 'pumpkin');
    expect(previewAction(g)).toMatchObject({ label: 'Pumpkin sleeps until Fall', kind: 'info' });
    interact(g);
    expect(plotAt(g, fx, fy)!.watered).toBe(false);
    expect(g.minutes).toBe(0);
    expect(g.log[g.log.length - 1].text).toBe('Pumpkin sleeps until Fall. U pulls it up.');
    g.season = 4; // Winter: Fall is still the answer, three seasons on
    expect(previewAction(g)!.label).toBe('Pumpkin sleeps until Fall');
  });

  it('U pulls up a sleeping crop and keeps the soil; a growing crop stays put', () => {
    const g = farm();
    faceField(g);
    const p = planted(g, 'corn');
    p.richness = 2;
    untill(g);
    expect(p).toMatchObject({ crop: null, tilled: true, richness: 2 });
    expect(g.log[g.log.length - 1].text).toBe('Corn pulled up. Its seed is still in your Pouch.');
    planted(g, 'kale');
    untill(g);
    expect(p.crop).not.toBeNull();
  });

  it('a Heatwave passes sleeping crops by', () => {
    const g = farm();
    const asleep = planted(g, 'corn');
    const awake = planted(g, 'kale', fx + 1);
    g.forecasts = ['heatwave'];
    useForecast(g, 0);
    expect(asleep.crop!.age).toBe(0);
    expect(awake.crop!.age).toBe(1);
  });
});

describe('weather', () => {
  /** Force the week's weather and its morning. */
  function weathered(id: WeatherId) {
    const g = farm();
    g.weather = id;
    return g;
  }

  it('a farm opens on a fair week, and later weeks only bring their season\'s weather', () => {
    expect(farm().weather).toBe('fair');
    const seen: Record<number, Set<WeatherId>> = { 0: new Set(), 1: new Set(), 2: new Set(), 3: new Set() };
    for (let seed = 1; seed < 25; seed++) {
      const g = farm(seed);
      for (let w = 0; w < 12; w++) {
        nextWeek(g);
        seen[(g.season - 1) % 4].add(g.weather);
      }
    }
    for (const s of [0, 1, 2, 3] as const) {
      for (const id of seen[s]) expect(WEATHER_ODDS[s][id]).toBeGreaterThan(0);
      expect(seen[s].size).toBeGreaterThan(1);
    }
  });

  it('showers and snow water every tilled plot each morning', () => {
    for (const id of ['showers', 'snow'] as WeatherId[]) {
      const g = weathered(id);
      const p = planted(g, 'kale');
      sleep(g);
      expect(p.watered).toBe(true);
      expect(p.crop!.age).toBe(0); // last night it was dry
      sleep(g);
      expect(p.crop!.age).toBe(1);
    }
    const g = weathered('fair');
    const p = planted(g, 'kale');
    sleep(g);
    expect(p.watered).toBe(false);
  });

  it('a warm spell grows watered crops two days a night, never past ripe', () => {
    const g = weathered('warm');
    const p = planted(g, 'kale');
    p.crop!.target = 3;
    p.watered = true;
    sleep(g);
    expect(p.crop!.age).toBe(2);
    p.watered = true;
    sleep(g);
    expect(p.crop).toMatchObject({ age: 3, ripe: true });
  });

  it('long days slow the clock, so the day lasts two hours more', () => {
    const g = weathered('long');
    expect(msPerMinute(g) * TUNING.dayMinutes).toBeCloseTo(TUNING.msPerMinute * (TUNING.dayMinutes + TUNING.longDays));
    expect(dayLength(g)).toBe(TUNING.dayMinutes);
  });

  it('a market week pays $1 more for every produce', () => {
    const g = weathered('market');
    g.basket = [{ uid: 1, crop: 'kale', quality: 0 }, { uid: 2, crop: 'carrot', quality: 1 }];
    expect(priceOf(g, g.basket[0])).toBe(3);
    toggleShip(g, 1); toggleShip(g, 2);
    expect(sellSelected(g)).toBe(3 + 6);
  });
});

describe('the harvest fair', () => {
  function toWinterEnd(g: Game) {
    g.season = 4; g.week = TUNING.weeksPerSeason;
  }

  it('tallies the year as it goes: coins, orders, harvests, kinds and the best produce', () => {
    const g = farm();
    faceField(g);
    const p = planted(g, 'cabbage');
    p.richness = 2; p.crop!.ripe = true;
    interact(g);
    planted(g, 'radish').crop!.ripe = true; // in the same Gold soil
    interact(g);
    expect(g.year).toMatchObject({ harvested: 2, kinds: ['cabbage', 'radish'], best: { crop: 'cabbage', quality: 2 } });
    toggleShip(g, g.basket[1].uid);
    sellSelected(g);
    expect(g.year.earned).toBe(2);
  });

  it('closes Winter with the fair, then the Cart; the year starts afresh and the farm goes on', () => {
    const g = farm();
    toWinterEnd(g);
    g.year.earned = 500; g.year.harvested = 90;
    toCart(g);
    expect(g.phase).toBe('fair');
    expect(g.fair).toMatchObject({ year: 1, earned: 500, harvested: 90 });
    expect(g.fairs).toEqual([{ year: 1, best: null }]); // a rosette for the farmhouse wall
    expect(g.year).toEqual({ earned: 0, ordersFilled: 0, harvested: 0, kinds: [], best: null });
    expect(g.summary!.bundle!.every(s => inSeason(s.crop, 0))).toBe(true);
    leaveFair(g);
    expect(g.phase).toBe('shop');
    expect(g.fair).toBeNull();
    expect(g.pack).not.toBeNull(); // the unchosen prize waits at the Cart
    g.pack = null;
    leaveShop(g);
    expect(g.season).toBe(5);
    expect(g.phase).toBe('farm');
  });

  it('the prize is a choice of three Spring seeds, each with an edition', () => {
    for (let seed = 1; seed < 20; seed++) {
      const g = farm(seed);
      toWinterEnd(g);
      toCart(g);
      const seeds = g.pack!.seeds!;
      expect(seeds).toHaveLength(3);
      expect(seeds.every(s => s.edition !== 'none' && inSeason(s.crop, 0))).toBe(true);
      const n = g.pouch.length;
      choosePack(g, 1);
      expect(g.pouch).toHaveLength(n + 1);
      expect(g.pack).toBeNull();
    }
  });

  it('other seasons end at the Cart as before', () => {
    const g = farm();
    g.season = 3; g.week = TUNING.weeksPerSeason;
    toCart(g);
    expect(g.phase).toBe('shop');
    expect(g.fair).toBeNull();
  });
});
