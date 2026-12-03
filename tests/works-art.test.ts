// @vitest-environment jsdom
// The works on the farm: each stage draws in every season, moving or still.
import { beforeAll, describe, expect, it } from 'vitest';
import { FEAST_ORDER, WORKS, WORK_ORDER } from '../src/data';
import { newRun } from '../src/game';
import { draw, type View } from '../src/render';
import { workIcon } from '../src/icons';
import { stubCanvas } from './dom';

let calls: string[];
beforeAll(() => { calls = stubCanvas(); });

describe('works on the farm', () => {
  it('deck the farm for each size of feast, by day and at dusk', () => {
    const g = newRun(2);
    g.phase = 'farm';
    const view: View = { px: 0, py: 0, fromX: 3, fromY: 4, movedAt: 0 };
    const ctx = document.createElement('canvas').getContext('2d')!;
    g.season = 5;
    for (const size of FEAST_ORDER) for (const calm of [false, true]) for (const minutes of [0, 820]) {
      g.minutes = minutes;
      g.feasts = Array.from({ length: 14 }, () => ({ year: 1, size }));
      const before = calls.length;
      draw(ctx, g, { ...view, calm }, 2500);
      expect(calls.length).toBeGreaterThan(before);
    }
  });

  it('add to the picture stage by stage, in every season', () => {
    const g = newRun(1);
    g.phase = 'farm';
    const view: View = { px: 0, py: 0, fromX: 3, fromY: 4, movedAt: 0 };
    const ctx = document.createElement('canvas').getContext('2d')!;
    for (let season = 1; season <= 4; season++) {
      for (const calm of [false, true]) {
        g.season = season;
        for (let stage = 0; stage <= 3; stage++) {
          g.works = Object.fromEntries(WORK_ORDER.map(id => [id, stage]));
          draw(ctx, g, { ...view, calm }, 4000); // warms the cached background
          g.minutes = stage * 280; // up to dusk, when the lamps light
          const before = calls.length;
          draw(ctx, g, { ...view, calm }, 4000);
          expect(calls.length).toBeGreaterThan(before);
        }
      }
    }
    for (const id of WORK_ORDER) WORKS[id].stages.forEach((_, i) => expect(workIcon(id, i)).toBeNull());
  });
});
