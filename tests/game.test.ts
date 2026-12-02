import { describe, expect, it } from 'vitest';
import {
  FIELD, W, fillOrder, interact, leaveShop, newRun, plotAt, sellSelected, sleep, toggleShip, type Game,
} from '../src/game';
import { TUNING, type CropId } from '../src/data';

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
  it('till → plant → water uses a can charge, not the seed, and no clock time', () => {
    const g = farm();
    faceField(g);
    const handBefore = g.hand.length;
    interact(g); // till
    interact(g); // plant
    interact(g); // water
    const p = plotAt(g, fx, fy)!;
    expect(p.tilled && p.crop && p.watered).toBeTruthy();
    expect(g.hand.length).toBe(handBefore);
    expect(g.can).toBe(9);
    expect(g.minutes).toBe(0);
  });

  it('the Golden Hoe tills three plots in a row, skipping a placed thing', () => {
    const g = farm();
    g.heirlooms = ['goldenHoe'];
    g.fixtures.push({ id: 'scarecrow', x: fx, y: fy + 1 });
    faceField(g);
    interact(g);
    expect([0, 1, 2].map(i => plotAt(g, fx, fy + i)!.tilled)).toEqual([true, false, true]);
    g.player = { x: FIELD.x1 - 1, y: fy, facing: 'right' }; // the field's edge stops it
    interact(g);
    expect(plotAt(g, FIELD.x1, fy)!.tilled).toBe(true);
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

describe('weeks, orders and the cart', () => {
  it('a week always runs its five days, then the Cart calls with a summary, then week 2', () => {
    const g = farm();
    g.basket = [{ uid: 500, crop: 'cabbage', quality: 2 }];
    toggleShip(g, 500);
    const coins = sellSelected(g);
    for (let d = 1; d < TUNING.weekDays; d++) { sleep(g); expect(g.phase).toBe('farm'); }
    sleep(g);
    expect(g.phase).toBe('shop');
    expect(g.summary).toEqual({ earned: coins, filled: 0, orders: g.orders.length });
    leaveShop(g);
    expect(g.week).toBe(2);
    expect(g.phase).toBe('farm');
    expect(g.summary).toBeNull();
    expect(g.weekEarned).toBe(0);
  });

  it('there is no losing: a week with nothing shipped still ends at the Cart', () => {
    const g = farm();
    for (let d = 0; d < TUNING.weekDays; d++) sleep(g);
    expect(g.phase).toBe('shop');
    expect(g.summary!.earned).toBe(0);
  });

  it('a new week brings a fresh board, and a filled order counts in the summary', () => {
    const g = farm();
    g.orders = [{ kind: 'crop', crop: 'kale', count: 2, minQuality: 0, reward: 16, filled: false }];
    g.basket = [{ uid: 1, crop: 'kale', quality: 0 }, { uid: 2, crop: 'kale', quality: 0 }];
    toggleShip(g, 1); toggleShip(g, 2);
    fillOrder(g, 0);
    for (let d = 0; d < TUNING.weekDays; d++) sleep(g);
    expect(g.summary).toEqual({ earned: 16, filled: 1, orders: 1 });
    leaveShop(g);
    expect(g.orders.length).toBe(TUNING.orders);
    expect(g.orders.every(o => !o.filled)).toBe(true);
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

  it('the season turns after its last week, and crops out of season sleep instead of withering', () => {
    const g = farm();
    plantAt(g, 'kale');
    g.week = TUNING.weeksPerSeason;
    g.phase = 'shop';
    leaveShop(g);
    expect(g.season).toBe(2);
    expect(g.week).toBe(1);
    expect(plotAt(g, fx, fy)!.crop?.seed.crop).toBe('kale');
    expect(plotAt(g, fx, fy)!.tilled).toBe(true);
  });

});
