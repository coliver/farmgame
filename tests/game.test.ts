import { describe, expect, it } from 'vitest';
import {
  FIELD, W, activeCharms, buy, choosePack, interact, leaveShop, newRun, plotAt, ship, sleep,
  toggleShip, weekDays, type Game,
} from '../src/game';
import type { CropId } from '../src/data';

const fx = FIELD.x0, fy = FIELD.y0;

/** Stand above a field plot, facing it. */
function faceField(g: Game, x = fx, y = fy) {
  g.player = { x, y: y - 1, facing: 'down' };
}
function plantAt(g: Game, crop: CropId, x = fx, y = fy, edition: 'none' | 'twin' | 'perennial' = 'none') {
  const p = plotAt(g, x, y)!;
  p.tilled = true;
  p.crop = { seed: { uid: 9000 + x * 31 + y, crop, edition }, age: 0, target: 1, ripe: false };
  p.watered = true;
  return p;
}
function farm(seed = 42) {
  const g = newRun(seed);
  g.phase = 'farm';
  return g;
}

describe('farming verbs', () => {
  it('till → plant → water consumes daylight, a seed and a can charge', () => {
    const g = farm();
    faceField(g);
    const handBefore = g.hand.length;
    interact(g); // till
    interact(g); // plant
    interact(g); // water
    const p = plotAt(g, fx, fy)!;
    expect(p.tilled && p.crop && p.watered).toBeTruthy();
    expect(g.hand.length).toBe(handBefore - 1);
    expect(g.can).toBe(9);
    expect(g.minutes).toBe(20 + 10 + 10);
  });

  it('watered crops grow overnight; dry ones do not', () => {
    const g = farm();
    const wet = plantAt(g, 'radish');
    const dry = plantAt(g, 'radish', fx + 1);
    dry.watered = false;
    sleep(g);
    expect(wet.crop!.ripe).toBe(true);
    expect(dry.crop!.ripe).toBe(false);
  });

  it('harvest puts produce in the basket with soil quality; regrowers stay planted', () => {
    const g = farm();
    const p = plantAt(g, 'strawberry');
    p.richness = 2;
    p.crop!.ripe = true;
    faceField(g);
    interact(g);
    expect(g.basket).toHaveLength(1);
    expect(g.basket[0].quality).toBe(2);
    expect(p.crop).not.toBeNull();
    expect(p.crop!.target).toBe(2);
  });

  it('twin edition yields two produce', () => {
    const g = farm();
    const p = plantAt(g, 'kale', fx, fy, 'twin');
    p.crop!.ripe = true;
    faceField(g);
    interact(g);
    expect(g.basket.filter(b => b.crop === 'kale')).toHaveLength(2);
  });
});

describe('weeks, omens and the cart', () => {
  it('meeting the quota sends you to the cart at night, then week 2', () => {
    const g = farm();
    g.basket = Array.from({ length: 5 }, (_, i) => ({ uid: 500 + i, crop: 'cabbage' as const, quality: 2 as const }));
    g.basket.forEach(p => toggleShip(g, p.uid));
    const res = ship(g)!;
    expect(res.pattern).toBe('bumper');
    expect(g.weekCleared).toBe(true);
    const money = g.money;
    sleep(g);
    expect(g.phase).toBe('shop');
    expect(g.money).toBeGreaterThan(money);
    leaveShop(g);
    expect(g.week).toBe(2);
    expect(g.quota).toBe(300);
    expect(g.phase).toBe('farm');
  });

  it('sleeping through the last day without the quota ends the run', () => {
    const g = farm();
    for (let d = 0; d < weekDays(g); d++) sleep(g);
    expect(g.phase).toBe('gameover');
  });

  it('running out of shipments without the quota dooms the run', () => {
    const g = farm();
    g.shipmentsLeft = 1;
    g.basket = [{ uid: 1, crop: 'radish', quality: 0 }];
    toggleShip(g, 1);
    ship(g);
    expect(g.doomed).toBe(true);
  });

  it('Early Frost shortens the omen week to 3 days', () => {
    const g = farm();
    g.week = 3; g.omen = 'earlyFrost';
    expect(weekDays(g)).toBe(3);
  });

  it('the Tax Collector disables charms', () => {
    const g = farm();
    g.charms = ['greenThumb'];
    g.week = 3; g.omen = 'taxCollector';
    expect(activeCharms(g)).toEqual([]);
  });

  it('crows eat unprotected crops; a scarecrow protects its radius', () => {
    const g = farm();
    g.week = 3; g.omen = 'crows';
    const near = plantAt(g, 'kale', fx, fy);
    const near2 = plantAt(g, 'kale', fx + 1, fy);
    g.fixtures.push({ id: 'scarecrow', x: fx, y: fy + 1 });
    const far1 = plantAt(g, 'kale', FIELD.x1, FIELD.y1);
    const far2 = plantAt(g, 'kale', FIELD.x1 - 1, FIELD.y1);
    sleep(g);
    expect(near.crop).not.toBeNull();
    expect(near2.crop).not.toBeNull();
    expect(far1.crop).toBeNull();
    expect(far2.crop).toBeNull();
  });

  it('sprinklers water adjacent tilled plots each morning', () => {
    const g = farm();
    g.fixtures.push({ id: 'sprinkler', x: fx + 1, y: fy + 1 });
    const p = plotAt(g, fx + 1, fy)!;
    p.tilled = true;
    sleep(g);
    expect(p.watered).toBe(true);
    expect(g.plots[(fy + 1) * W + fx + 3].watered).toBe(false);
  });

  it('the season turns after the omen week and crops wither', () => {
    const g = farm();
    plantAt(g, 'kale');
    g.week = 3;
    g.phase = 'shop';
    leaveShop(g);
    expect(g.season).toBe(2);
    expect(g.week).toBe(1);
    expect(plotAt(g, fx, fy)!.crop).toBeNull();
    expect(plotAt(g, fx, fy)!.tilled).toBe(true);
  });

  it('almanac pack levels a pattern', () => {
    const g = farm();
    g.money = 100;
    g.shop = [{ kind: 'pack', id: 'almanac', cost: 4, sold: false }];
    buy(g, 0);
    const target = g.pack!.patterns![0];
    choosePack(g, 0);
    expect(g.levels[target]).toBe(2);
  });
});
