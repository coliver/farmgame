// @vitest-environment jsdom
// Reza drawn: waiting at the woods by night, and his tracks by day.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { TUNING } from '../src/data';
import { FIELD, newRun, plotAt, wakeAt } from '../src/game';
import { CH, CW, draw, type View } from '../src/render';
import { drawReza, drawRezaEyes, drawTracks } from '../src/reza';
import { stubCanvas } from './dom';

let calls: string[];
beforeAll(() => { calls = stubCanvas(); });
const chance = TUNING.rezaChance;
afterEach(() => { TUNING.rezaChance = chance; });

const ctx = () => {
  const c = document.createElement('canvas').getContext('2d')!;
  (c as unknown as { canvas: { width: number; height: number } }).canvas = { width: CW * 2, height: CH * 2 };
  return c;
};
const view = (calm = false): View => ({ px: 0, py: 0, fromX: 3, fromY: 4, movedAt: 0, calm });

describe('Reza drawn', () => {
  it('paints him, his eyes and his tracks every way, still or not', () => {
    const c = ctx();
    const before = calls.length;
    for (const t of [0, 100, 2000, 3000]) for (const calm of [false, true]) { drawReza(c, 0, 0, t, calm); drawRezaEyes(c, 0, 0, t, calm); }
    for (const side of ['up', 'down', 'left', 'right'] as const) drawTracks(c, 0, 0, side);
    expect(calls.length - before).toBeGreaterThan(100);
  });

  it('shows him on the farm at night, and his tracks the day after', () => {
    TUNING.rezaChance = 1;
    const g = newRun(3);
    g.phase = 'farm';
    const p = plotAt(g, FIELD.x0, FIELD.y0)!;
    p.tilled = true;
    p.crop = { seed: { uid: 1, crop: 'melon', edition: 'none' }, age: 5, target: 5, ripe: true };
    g.rezaTrack = { x: FIELD.x0 + 1, y: FIELD.y0 };
    g.minutes = 23 * 60 - wakeAt(g);
    g.player = { x: 5, y: 4, facing: 'down' };
    const before = calls.length;
    draw(ctx(), g, view(), 1000);
    draw(ctx(), g, view(true), 1000);
    expect(calls.length - before).toBeGreaterThan(500);
  });
});
