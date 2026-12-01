// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

const handlers: Record<string, (e: { data: unknown }) => void> = {};
const create = vi.fn(() => ({ on: (ev: string, cb: (e: { data: unknown }) => void) => { handlers[ev] = cb; } }));
vi.mock('nipplejs', () => ({ create }));

const { DEAD, WALK, attachStick, readStick } = await import('../src/touch');

describe('readStick', () => {
  it('ignores a push inside the dead zone', () => {
    expect(readStick(0, DEAD - 0.01)).toBeNull();
  });

  it('turns on a small push and walks on a full one', () => {
    expect(readStick(0, DEAD)).toEqual({ dir: 'right', walk: false });
    expect(readStick(0, WALK)).toEqual({ dir: 'right', walk: true });
    expect(readStick(0, 1.4)).toEqual({ dir: 'right', walk: true }); // thumb past the rim
  });

  it('splits the circle into four quarters, 90 degrees pointing up', () => {
    const dir = (d: number) => readStick(d, 1)!.dir;
    expect([dir(0), dir(44), dir(45), dir(90), dir(134)]).toEqual(['right', 'right', 'up', 'up', 'up']);
    expect([dir(135), dir(180), dir(224), dir(225), dir(270), dir(314)]).toEqual(['left', 'left', 'left', 'down', 'down', 'down']);
    expect([dir(315), dir(359.9), dir(360), dir(-90), dir(450)]).toEqual(['right', 'right', 'right', 'down', 'up']);
  });
});

describe('attachStick', () => {
  it('makes a floating stick in the zone and reports each move, then null on release', () => {
    const zone = document.createElement('div');
    const seen: unknown[] = [];
    attachStick(zone, s => seen.push(s));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ zone, mode: 'dynamic' }));
    handlers.move({ data: { angle: { degree: 90 }, force: 0.5 } });
    handlers.move({ data: { angle: { degree: 90 }, force: 0.9 } });
    handlers.end({ data: null });
    expect(seen).toEqual([{ dir: 'up', walk: false }, { dir: 'up', walk: true }, null]);
  });
});
