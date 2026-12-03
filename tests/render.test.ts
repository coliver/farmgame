// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CROPS, FIXTURES, type CropId, type Edition, type FixtureId } from '../src/data';
import { FIELD, INDOORS, SPAWN, W, dayLength, newRun, plotAt, type Dir } from '../src/game';
import { DEFAULT_LOOK, PARTS, PART_ORDER, type Look } from '../src/farmer';
import { ACT_MS, CH, CW, SLIDE_MS, TILE, draw, viewAt, viewSize, type ActKind, type View } from '../src/render';
import { PORTRAIT_H, PORTRAIT_W, actFor, drawPortrait } from '../src/figure';
import { fixtureIcon, landIcon } from '../src/icons';
import { stubCanvas } from './dom';

let calls: string[];
beforeAll(() => { calls = stubCanvas(); });

/** The stubbed context, over a canvas of the given size (one screen, drawn at twice its size, unless asked). */
const ctx = (width = CW * 2, height = CH * 2) => {
  const c = document.createElement('canvas').getContext('2d')!;
  (c as unknown as { canvas: { width: number; height: number } }).canvas = { width, height };
  return c;
};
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

  it('paints the road and the town in every season, by day, at dusk and mid-slide', () => {
    const g = newRun(5);
    g.phase = 'farm';
    for (const [x, y] of [[-3, 4], [-W - 4, 4], [-2 * W + 9, 4], [0, 4]] as const) {
      g.player = { x, y, facing: 'left' };
      for (let season = 1; season <= 4; season++) {
        g.season = season;
        for (const f of [0.1, 0.97]) {
          g.minutes = dayLength(g) * f;
          const v = { ...view(), fromX: x + 1, fromY: y, calm: season === 3 };
          const before = calls.length;
          draw(ctx(), g, v, 5000);
          draw(ctx(), g, v, 5000 + SLIDE_MS / 2); // mid-slide when the screen changed
          expect(calls.length - before).toBeGreaterThan(150);
        }
      }
    }
    g.weather = 'showers';
    draw(ctx(), g, view(), 9000);
    g.weather = 'snow';
    draw(ctx(), g, view(), 9000);
  });

  it('paints the meadows wild and cleared, and every thing for the farm, in every season and at dusk', () => {
    const g = newRun(4);
    g.phase = 'farm';
    const ids = Object.keys(FIXTURES) as FixtureId[];
    ids.forEach((id, i) => g.fixtures.push({ id, x: 5 + i, y: 3 }));
    // a run of fence with a corner, and a post standing alone
    g.fixtures.push({ id: 'fence', x: 14, y: 5 }, { id: 'fence', x: 15, y: 5 }, { id: 'fence', x: 15, y: 6 }, { id: 'fence', x: 10, y: 5 });
    for (const land of [[], ['west'], ['west', 'east']] as const) {
      g.land = [...land];
      for (let season = 1; season <= 4; season++) {
        g.season = season;
        for (const f of [0.2, 0.97]) {
          g.minutes = dayLength(g) * f;
          const before = calls.length;
          draw(ctx(), g, { ...view(), calm: season === 2 }, 2000);
          expect(calls.length - before).toBeGreaterThan(300);
        }
      }
    }
    // the canvas can't be read back here, so the cards fall back to glyphs
    for (const id of ids) expect(fixtureIcon(id)).toBeNull();
    expect(landIcon()).toBeNull();
    for (const kind of ['place', 'lift'] as ActKind[]) {
      draw(ctx(), g, { ...view(), act: { kind, at: 0, x: 6, y: 5 } }, ACT_MS[kind] / 2);
    }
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

describe('motion', () => {
  it('maps farming cues to poses and leaves the rest alone', () => {
    expect(actFor('water')).toBe('water');
    expect(actFor('harvest')).toBe('harvest');
    expect(actFor('select')).toBeNull();
    expect(actFor('sell')).toBeNull();
  });

  it('draws every pose through its whole length, in every facing', () => {
    const g = newRun(5);
    g.phase = 'farm';
    const x = FIELD.x0, y = FIELD.y0;
    const p = plotAt(g, x, y)!;
    p.tilled = true; p.watered = true;
    p.crop = { seed: { uid: 1, crop: 'carrot', edition: 'none' }, age: 0, target: 2, ripe: false };
    for (const kind of Object.keys(ACT_MS) as ActKind[]) {
      for (const facing of ['up', 'down', 'left', 'right'] as Dir[]) {
        g.player.facing = facing;
        for (const f of [0, 0.1, 0.3, 0.5, 0.6, 0.7, 0.9, 0.99]) {
          const v: View = { ...view(), act: { kind, at: 1000, x, y, crop: 'carrot' } };
          draw(ctx(), g, v, 1000 + f * ACT_MS[kind]);
        }
      }
    }
    // A harvest with no crop noted, and a finished pose, draw nothing extra and do not throw.
    draw(ctx(), g, { ...view(), act: { kind: 'harvest', at: 0, x, y } }, 100);
    draw(ctx(), g, { ...view(), act: { kind: 'water', at: 0, x, y } }, 10_000);
    expect(calls).toContain('rotate');
  });

  it('leads with alternate legs and leaves no dust or particles when calm', () => {
    const g = newRun(6);
    g.phase = 'farm';
    g.player.facing = 'left';
    draw(ctx(), g, { ...view(1000), strides: 1 }, 1050);
    const arcs = () => calls.filter(c => c === 'arc').length;
    const busy = arcs();
    draw(ctx(), g, { ...view(1000), strides: 0 }, 1050);
    const loud = arcs() - busy;
    const before = arcs();
    draw(ctx(), g, { ...view(1000), strides: 0, calm: true }, 1050);
    expect(arcs() - before).toBeLessThan(loud);
    const before2 = arcs();
    draw(ctx(), g, { ...view(), calm: true, act: { kind: 'till', at: 0, x: FIELD.x0, y: FIELD.y0 } }, 300);
    const calmTill = arcs() - before2;
    const before3 = arcs();
    draw(ctx(), g, { ...view(), act: { kind: 'till', at: 0, x: FIELD.x0, y: FIELD.y0 } }, 300);
    expect(arcs() - before3).toBeGreaterThan(calmTill);
  });
});

describe("the farmer's looks", () => {
  it('draws every option of every part, in every facing, walking and working', () => {
    const g = newRun(7);
    g.phase = 'farm';
    const x = FIELD.x0, y = FIELD.y0;
    for (const part of PART_ORDER) for (const o of PARTS[part].options) {
      const look: Look = { ...DEFAULT_LOOK, [part]: o.id };
      // each hair style under every hat, so a bare head shows it whole
      const hats = part === 'hairStyle' ? PARTS.hat.options.map(h => h.id) : [look.hat];
      for (const hat of hats) for (const facing of ['up', 'down', 'left', 'right'] as Dir[]) {
        g.player.facing = facing;
        draw(ctx(), g, { ...view(1000), look: { ...look, hat } }, 1050);
        draw(ctx(), g, { ...view(), look: { ...look, hat }, act: { kind: 'water', at: 0, x, y } }, 200);
      }
    }
    expect(calls).toContain('roundRect');
  });

  it('paints the portrait at any multiple of its size, standing still when calm', () => {
    const canvas = document.createElement('canvas');
    canvas.width = PORTRAIT_W * 4; canvas.height = PORTRAIT_H * 4;
    const before = calls.length;
    drawPortrait(canvas, { ...DEFAULT_LOOK, hairStyle: 'braid', hat: 'kerchief' }, 1234, false);
    drawPortrait(canvas, DEFAULT_LOOK, 1234, true);
    expect(calls.length - before).toBeGreaterThan(100);
    expect(calls).toContain('clearRect');
  });

  it('skips the portrait without a canvas context', () => {
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockReturnValue(null);
    expect(() => drawPortrait(canvas, DEFAULT_LOOK, 0, false)).not.toThrow();
  });
});

describe('render scale', () => {
  it('paints the background once per scale and draws in map coordinates', () => {
    const g = newRun(4);
    g.phase = 'farm';
    const before = calls.filter(c => c === 'setTransform').length;
    draw(ctx(), g, view(), 0);
    draw(ctx(), g, view(), 0);
    draw(ctx(CW, CH), g, view(), 0);
    expect(calls.filter(c => c === 'setTransform').length - before).toBe(3);
  });
});

describe("the view takes the canvas's shape", () => {
  it("shows one screen on a canvas of one screen's shape", () => {
    draw(ctx(), Object.assign(newRun(4), { phase: 'farm' as const }), view(), 0);
    expect(viewSize).toEqual({ w: CW, h: CH });
  });

  it('sees further east and west on a wide canvas, and further north and south on a tall one', () => {
    const g = Object.assign(newRun(4), { phase: 'farm' as const });
    draw(ctx(1920, 1080), g, view(), 0);
    expect(viewSize.h).toBe(CH);
    expect(viewSize.w).toBeCloseTo(CH * 16 / 9);
    draw(ctx(1000, 1000), g, view(), 0);
    expect(viewSize).toEqual({ w: CW, h: CW });
  });

  it('keeps a wide view inside the farm, and puts a single screen in the middle of it', () => {
    const g = Object.assign(newRun(4), { phase: 'farm' as const });
    draw(ctx(1920, 1080), g, view(), 0);
    expect(viewAt).toEqual({ x: 0, y: 0 }); // the farmer starts in the farm's north-west corner
    g.player.x = W * 2 - 1; // the far east edge of the farm
    draw(ctx(1920, 1080), g, view(), 0);
    expect(viewAt.x).toBeCloseTo(2 * CW - viewSize.w);
    g.player = { x: -2 * W + 5, y: 5, facing: 'down' }; // in town
    const v = view();
    draw(ctx(1920, 1080), g, v, 0);
    draw(ctx(1920, 1080), g, v, SLIDE_MS * 2);
    expect(viewAt.x).toBeCloseTo(-2 * CW - (viewSize.w - CW) / 2);
    expect(viewAt.y).toBe(0);
  });
});

describe('the farmhouse', () => {
  it('cuts to the room and fades up from dark, and draws it by day and by night', () => {
    const g = Object.assign(newRun(4), { phase: 'farm' as const });
    const v = view();
    draw(ctx(1920, 1080), g, v, 0);
    g.player = { ...INDOORS, facing: 'up' };
    draw(ctx(1920, 1080), g, v, 1000);
    expect(viewAt.x).toBeCloseTo(4 * CW - (viewSize.w - CW) / 2); // no slide: the room at once
    expect(v.doorAt).toBe(1000);
    g.minutes = dayLength(g) - 60; // 1 am, by the fire and the candle
    g.weather = 'showers';
    expect(() => draw(ctx(1920, 1080), g, v, 1100)).not.toThrow();
    g.player = { ...SPAWN, facing: 'down' };
    draw(ctx(1920, 1080), g, v, 2000);
    expect(viewAt.x).toBe(0);
    expect(v.doorAt).toBe(2000);
  });
});
