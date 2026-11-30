// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CropId, Quality } from '../src/data';
import type { Produce } from '../src/orders';

const basket: Produce[] = ([
  ['radish', 0], ['kale', 1], ['carrot', 0], ['kale', 3], ['squash', 2], ['kale', 0], ['carrot', 2],
] as [CropId, Quality][]).map(([crop, quality], uid) => ({ uid, crop, quality }));
const shown = (list: Produce[]) => list.map(p => `${p.crop}${p.quality}`).join(' ');

beforeEach(() => { vi.resetModules(); localStorage.clear(); });
afterEach(() => vi.restoreAllMocks());

describe('sorting produce', () => {
  const sorted = async (mode: 'harvest' | 'crop' | 'family' | 'quality' | 'price') =>
    shown((await import('../src/sort')).sortProduce(basket, mode));

  it('keeps harvest order, as a copy', async () => {
    const { sortProduce } = await import('../src/sort');
    expect(sortProduce(basket, 'harvest')).toEqual(basket);
    expect(sortProduce(basket, 'harvest')).not.toBe(basket);
  });

  it('puts the biggest crop groups first, best quality leading', async () => {
    expect(await sorted('crop')).toBe('kale3 kale1 kale0 carrot2 carrot0 squash2 radish0');
  });

  it('puts the largest family first, matching crops together', async () => {
    // Root: two carrots and a radish. Greens: three kale. Fruit: one squash.
    expect(await sorted('family')).toBe('kale3 kale1 kale0 carrot2 carrot0 radish0 squash2');
  });

  it('orders by quality, then price', async () => {
    expect(await sorted('quality')).toBe('kale3 squash2 carrot2 kale1 carrot0 kale0 radish0');
  });

  it('orders by what each sells for, quality included, then quality', async () => {
    expect(await sorted('price')).toBe('squash2 kale3 carrot2 kale1 carrot0 kale0 radish0');
  });

  it('leaves the basket alone', async () => {
    const before = shown(basket);
    await sorted('crop');
    expect(shown(basket)).toBe(before);
  });
});

describe('sort preference', () => {
  it('defaults to harvest order and is remembered', async () => {
    const first = await import('../src/sort');
    expect(first.sortMode()).toBe('harvest');
    first.setSortMode('quality');
    vi.resetModules();
    expect((await import('../src/sort')).sortMode()).toBe('quality');
  });

  it('ignores an unknown saved value', async () => {
    localStorage.setItem('yield.sort', 'toString');
    expect((await import('../src/sort')).sortMode()).toBe('harvest');
  });

  it('works without storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    const sort = await import('../src/sort');
    expect(sort.sortMode()).toBe('harvest');
    sort.setSortMode('crop');
    expect(sort.sortMode()).toBe('crop');
  });
});
