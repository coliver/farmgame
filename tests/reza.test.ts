// Reza the raccoon: now and then he takes one ripe crop that no fence closes in.
import { afterEach, describe, expect, it } from 'vitest';
import { FIELD, newRun, plotAt, rezaReaches, plotIndex, sleep, type Game } from '../src/game';
import { TUNING, type CropId } from '../src/data';

const chance = TUNING.rezaChance;
afterEach(() => { TUNING.rezaChance = chance; });

function farm(): Game {
  const g = newRun(7);
  g.phase = 'farm';
  return g;
}
function ripe(g: Game, x: number, y: number, crop: CropId = 'melon') {
  const p = plotAt(g, x, y)!;
  p.tilled = true;
  p.crop = { seed: { uid: 9_000 + x * 100 + y, crop, edition: 'none' }, age: 5, target: 5, ripe: true };
  return p;
}
/** A ring of fence around the box from (x0, y0) to (x1, y1), its corners included or not. */
function ring(g: Game, x0: number, y0: number, x1: number, y1: number, corners = true) {
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    const edge = x === x0 || x === x1 || y === y0 || y === y1;
    const corner = (x === x0 || x === x1) && (y === y0 || y === y1);
    if (edge && (corners || !corner)) g.fixtures.push({ id: 'fence', x, y });
  }
}
const cx = FIELD.x0 + 2, cy = FIELD.y0 + 2;

describe('Reza the raccoon', () => {
  it('takes a ripe crop left out overnight, and says so', () => {
    TUNING.rezaChance = 1;
    const g = farm();
    const p = ripe(g, cx, cy);
    sleep(g);
    expect(p.crop).toBeNull();
    expect(p.tilled).toBe(true);
    expect(g.log.map(l => l.text).join(' ')).toMatch(/Reza the raccoon took a ripe Melon/);
  });

  it('takes only one a night, and leaves a crop that regrows growing again', () => {
    TUNING.rezaChance = 1;
    const g = farm();
    const a = ripe(g, cx, cy, 'tomato'), b = ripe(g, cx + 1, cy, 'tomato');
    sleep(g);
    const taken = [a, b].filter(p => !p.crop!.ripe);
    expect(taken).toHaveLength(1);
    expect(taken[0].crop).toMatchObject({ age: 0, ripe: false });
  });

  it('cannot get through a fence all round, but slips through a corner left open', () => {
    TUNING.rezaChance = 1;
    const g = farm();
    const p = ripe(g, cx, cy);
    ring(g, cx - 1, cy - 1, cx + 1, cy + 1);
    expect(rezaReaches(g)[plotIndex(cx, cy)]).toBe(false);
    sleep(g);
    expect(p.crop).not.toBeNull();
    g.fixtures = [];
    ring(g, cx - 1, cy - 1, cx + 1, cy + 1, false);
    expect(rezaReaches(g)[plotIndex(cx, cy)]).toBe(true);
  });

  it('leaves growing crops alone, and some nights does not come', () => {
    TUNING.rezaChance = 1;
    const g = farm();
    const p = ripe(g, cx, cy);
    p.crop!.ripe = false; p.crop!.age = 1; p.watered = true;
    sleep(g);
    expect(p.crop).not.toBeNull();
    TUNING.rezaChance = 0;
    const h = farm();
    const q = ripe(h, cx, cy);
    sleep(h);
    expect(q.crop).not.toBeNull();
  });
});

describe('Reza, seen', () => {
  it('waits at the woods edge nearest his plot from 10 pm on a night he comes, and not by day', async () => {
    const { rezaWaiting, rezaTarget, rezaEdge, wakeAt } = await import('../src/game');
    TUNING.rezaChance = 1;
    const g = farm();
    ripe(g, cx, cy);
    expect(rezaTarget(g)).toEqual({ x: cx, y: cy });
    g.minutes = 12 * 60 - wakeAt(g);
    expect(rezaWaiting(g)).toBeNull();
    g.minutes = 23 * 60 - wakeAt(g);
    expect(rezaWaiting(g)).toEqual(rezaEdge({ x: cx, y: cy }));
    expect(rezaEdge({ x: 2, y: 20 })).toEqual({ x: 1, y: 20, side: 'left' });
    expect(rezaEdge({ x: 20, y: 23 })).toEqual({ x: 20, y: 24, side: 'down' });
    expect(rezaEdge({ x: 37, y: 10 })).toEqual({ x: 38, y: 10, side: 'right' });
    TUNING.rezaChance = 0;
    expect(rezaWaiting(g)).toBeNull();
  });

  it('leaves tracks on the plot he raided, for the day after', () => {
    TUNING.rezaChance = 1;
    const g = farm();
    ripe(g, cx, cy);
    sleep(g);
    expect(g.rezaTrack).toEqual({ x: cx, y: cy });
    sleep(g);
    expect(g.rezaTrack).toBeNull();
  });
});
