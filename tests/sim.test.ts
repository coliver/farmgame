// The simulated player must keep up with the rules, or its figures stop meaning anything.
import { describe, expect, it } from 'vitest';
import { HEIRLOOMS, LAND, LAND_ORDER, TUNING } from '../src/data';
import { DEFAULTS, kitFor, play, priceOf, seedOf, valueItems } from '../sim/player';
import { margin, median, valueReport, weeklyReport } from '../sim/report';

describe('the simulated player', () => {
  it('farms, earns, buys at the Cart and plays the same farm the same way', () => {
    const weeks = play(seedOf(0), 6);
    expect(weeks).toHaveLength(6);
    for (const w of weeks) {
      expect(w.tally.days).toBe(TUNING.weekDays);
      expect(w.earned).toBeGreaterThan(0);
      expect(w.tally.planted).toBeGreaterThan(0);
    }
    expect(weeks[5].heirlooms).toBeGreaterThan(0);
    // the book fills as it farms, and never loses an entry
    expect(weeks[0].book).toBeGreaterThan(0);
    for (let i = 1; i < weeks.length; i++) expect(weeks[i].book).toBeGreaterThanOrEqual(weeks[i - 1].book);
    expect(weeks[5].keepsakes).toEqual([]);
    expect(play(seedOf(0), 6)).toEqual(weeks);
  });

  it('buys nothing when idle', () => {
    const weeks = play(seedOf(1), 4, { ...DEFAULTS, buying: false });
    expect(weeks.every(w => w.spend.items === 0)).toBe(true);
    expect(weeks[3]).toMatchObject({ heirlooms: 0, land: 0, sprinklers: 0 });
  });

  it('sets out the Sprinklers it is given, and farms cleared meadows', () => {
    const [week] = play(seedOf(2), 1, { ...DEFAULTS, buying: false }, kitFor('full', null, 4));
    expect(week).toMatchObject({ heirlooms: Object.keys(HEIRLOOMS).length, land: LAND_ORDER.length, sprinklers: 4 });
  });

  it('measures each item by adding it to nothing or taking it from everything', () => {
    expect(kitFor('bare', 'luckyClover')).toEqual({ heirlooms: ['luckyClover'], land: [], sprinklers: 0 });
    expect(kitFor('full', 'luckyClover').heirlooms).not.toContain('luckyClover');
    expect(kitFor('bare', 'west').land).toEqual(['west']);
    expect(kitFor('full', 'east').land).toEqual(['west', 'farEast', 'south', 'corner']);
    expect(kitFor('bare', 'meadows').land).toEqual(['west', 'east']);
    expect(kitFor('full', 'meadows').land).toEqual(['farEast', 'south', 'corner']);
    expect(kitFor('bare', 'bigMeadows').land).toEqual(['farEast', 'south', 'corner']);
    expect(kitFor('full', 'bigMeadows').land).toEqual(['west', 'east']);
    expect(kitFor('bare', 'sprinklers', 6).sprinklers).toBe(6);
    expect(kitFor('full', 'sprinklers').sprinklers).toBe(0);
    expect(valueItems('bare')).toContain('west');
    expect(valueItems('full')).toContain('east');
    expect(priceOf('meadows')).toBe(LAND.west.cost + LAND.east.cost);
    expect(priceOf('bigMeadows')).toBe(LAND.farEast.cost + LAND.south.cost + LAND.corner.cost);
  });

  it('spends what is left over on works, then on feasts, without earning more', () => {
    const rich = play(seedOf(0), 96);
    const without = play(seedOf(0), 96, { ...DEFAULTS, works: false });
    // A work costs the farmer nothing until the first stage is built, and then only a step or two around the new things.
    expect(rich.slice(0, 50).map(w => w.earned)).toEqual(without.slice(0, 50).map(w => w.earned));
    const total = (ws: typeof rich) => ws.reduce((sum, w) => sum + w.earned, 0);
    expect(Math.abs(total(rich) / total(without) - 1)).toBeLessThan(0.05);
    expect(without.at(-1)).toMatchObject({ works: 0, feasts: 0 });
    expect(rich.at(-1)!.works).toBe(12);
    expect(rich.at(-1)!.feasts).toBeGreaterThan(0);
    expect(rich.at(-1)!.money).toBeLessThan(without.at(-1)!.money);
    expect(weeklyReport([rich])).toMatch(/every work\s+week \d+/);
  }, 180_000);

  it('reports the weeks and what an item is worth', () => {
    const farms = [play(seedOf(0), 12), play(seedOf(1), 12)];
    const weekly = weeklyReport(farms);
    expect(weekly).toContain('Y1 S4W3');
    expect(weekly).toContain('Year 1 medians');
    expect(weekly).toMatch(/sundial\s+week \d+/);
    expect(weekly).toMatch(/the whole book\s+never/);
    const richer = farms.map(f => f.map(w => ({ ...w, earned: w.earned + 30 })));
    const value = valueReport([{ context: 'bare', item: null, farms }, { context: 'bare', item: 'luckyClover', farms: richer }]);
    expect(value).toMatch(/luckyClover\s+300\s+30\.0\s+0\.0\s+10\.0/);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(margin([5])).toBe(Infinity);
  }, 60_000);
});
