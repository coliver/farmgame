// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { CROPS, type CropId, type Edition } from '../src/data';
import { FIELD, dayLength, newRun, plotAt, type Dir } from '../src/game';
import { CH, CW, TILE, draw, type View } from '../src/render';
import { stubCanvas } from './dom';

let calls: string[];
beforeAll(() => { calls = stubCanvas(); });

const ctx = () => document.createElement('canvas').getContext('2d')!;
const view = (movedAt = 0): View => ({ px: 0, py: 0, fromX: 3, fromY: 4, movedAt });

describe('draw', () => {
  it('sizes the canvas from the map', () => {
    expect(CW).toBe(20 * TILE);
    expect(CH).toBe(13 * TILE);
  });

  it('paints every crop at every growth stage, edition, soil level and fixture', () => {
    const g = newRun(1);
    g.phase = 'farm';
    const ids = Object.keys(CROPS) as CropId[];
    const editions: Edition[] = ['none', 'gold', 'twin', 'iridium', 'perennial'];
    let n = 0;
    for (const crop of ids) {
      for (const [age, ripe] of [[0, false], [1, false], [2, true]] as const) {
        const x = FIELD.x0 + (n % 12), y = FIELD.y0 + Math.floor(n / 12);
        const p = plotAt(g, x, y)!;
        p.tilled = true;
        p.watered = n % 2 === 0;
        p.richness = (n % 3) as 0 | 1 | 2;
        p.crop = { seed: { uid: n, crop, edition: editions[n % editions.length] }, age, target: 2, ripe };
        n++;
      }
    }
    g.fixtures.push({ id: 'sprinkler', x: FIELD.x1, y: FIELD.y1 }, { id: 'scarecrow', x: FIELD.x1 - 1, y: FIELD.y1 });
    const before = calls.length;
    draw(ctx(), g, view(), 1000);
    expect(calls.length - before).toBeGreaterThan(500);
  });

  it('draws the player in each facing, mid-step and at rest', () => {
    const g = newRun(2);
    g.phase = 'farm';
    for (const facing of ['up', 'down', 'left', 'right'] as Dir[]) {
      g.player.facing = facing;
      draw(ctx(), g, view(1000), 1050); // walking
      draw(ctx(), g, view(0), 5000);    // resting
    }
    expect(calls).toContain('ellipse');
  });

  it('tints the afternoon and dusk, and hides the facing marker behind a modal', () => {
    const g = newRun(3);
    g.phase = 'farm';
    const dashes = () => calls.filter(c => c === 'setLineDash').length;
    const start = dashes();
    for (const f of [0, 0.7, 0.95]) { g.minutes = dayLength(g) * f; draw(ctx(), g, view(), 0); }
    expect(dashes() - start).toBe(3);
    g.modal = 'ship';
    draw(ctx(), g, view(), 0);
    expect(dashes() - start).toBe(3);
  });
});

describe('render scale', () => {
  it('paints the background once per scale and draws in map coordinates', () => {
    const g = newRun(4);
    g.phase = 'farm';
    const before = calls.filter(c => c === 'setTransform').length;
    draw(ctx(), g, view(), 0, 2);
    draw(ctx(), g, view(), 0, 2);
    draw(ctx(), g, view(), 0, 1);
    expect(calls.filter(c => c === 'setTransform').length - before).toBe(3);
  });
});
