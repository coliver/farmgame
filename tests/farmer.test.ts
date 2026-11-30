// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_LOOK, PARTS, PART_ORDER, cleanLook, colorOf, randomLook } from '../src/farmer';

beforeEach(() => { localStorage.clear(); vi.resetModules(); });
afterEach(() => vi.restoreAllMocks());

describe('looks', () => {
  it('offers the default in every part, and a colour for each colour part', () => {
    for (const part of PART_ORDER) {
      expect(PARTS[part].options.some(o => o.id === DEFAULT_LOOK[part])).toBe(true);
    }
    expect(colorOf(DEFAULT_LOOK, 'smock')).toBe('#9c3b2a');
    expect(colorOf(DEFAULT_LOOK, 'skin')).toBe('#e8c9a0');
  });

  it('puts unknown or missing parts back to the default', () => {
    expect(cleanLook(null)).toEqual(DEFAULT_LOOK);
    expect(cleanLook('nonsense')).toEqual(DEFAULT_LOOK);
    expect(cleanLook({ hat: 'cap', smock: 'tartan', hair: 3 })).toEqual({ ...DEFAULT_LOOK, hat: 'cap' });
    expect(colorOf({ ...DEFAULT_LOOK, smock: 'tartan' }, 'smock')).toBe('#9c3b2a');
  });

  it('draws one real option per part at random', () => {
    const low = randomLook(() => 0), high = randomLook(() => 0.9999);
    for (const part of PART_ORDER) {
      const opts = PARTS[part].options;
      expect(low[part]).toBe(opts[0].id);
      expect(high[part]).toBe(opts[opts.length - 1].id);
    }
    const any = randomLook();
    expect(cleanLook(any)).toEqual(any);
  });
});

describe('look preference', () => {
  it('starts as the default and is remembered across reloads', async () => {
    const first = await import('../src/farmer');
    expect(first.look()).toEqual(DEFAULT_LOOK);
    expect(first.setLook('hat', 'kerchief')).toBe(true);
    expect(first.setLook('smock', 'tartan')).toBe(false);
    expect(first.setLook('toString' as never, 'x')).toBe(false);
    vi.resetModules();
    const again = await import('../src/farmer');
    expect(again.look()).toEqual({ ...DEFAULT_LOOK, hat: 'kerchief' });
    again.replaceLook({ ...DEFAULT_LOOK, skin: 'walnut', hair: 'nope' });
    vi.resetModules();
    expect((await import('../src/farmer')).look()).toEqual({ ...DEFAULT_LOOK, skin: 'walnut' });
  });

  it('ignores a corrupt save', async () => {
    localStorage.setItem('yield.farmer', '{not json');
    expect((await import('../src/farmer')).look()).toEqual(DEFAULT_LOOK);
  });

  it('works without storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    const farmer = await import('../src/farmer');
    expect(farmer.look()).toEqual(DEFAULT_LOOK);
    farmer.setLook('hat', 'none');
    expect(farmer.look().hat).toBe('none');
  });
});
