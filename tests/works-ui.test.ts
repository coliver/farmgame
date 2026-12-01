// @vitest-environment jsdom
// The Cart's Works row, by mouse and keyboard, through the real entry point.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Game } from '../src/game';
import { mountPage, stubCanvas } from './dom';

let game: () => Game;
beforeAll(async () => {
  mountPage();
  stubCanvas();
  vi.stubGlobal('requestAnimationFrame', () => 1);
  await import('../src/main');
  ({ game } = (window as unknown as { __yield: { game: () => Game } }).__yield);
});
afterAll(() => vi.unstubAllGlobals());

const $ = (sel: string) => document.querySelector<HTMLElement>(sel)!;
const key = (code: string, extra: KeyboardEventInit = {}) =>
  window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true, ...extra }));
const stray = (act: string) => {
  const el = document.createElement('button');
  el.dataset.act = act;
  document.body.appendChild(el); el.click(); el.remove();
};
const card = () => $('.card.work');
const words = () => card().textContent!.replace(/\s+/g, ' ');

describe('Works at the Cart', () => {
  beforeEach(() => {
    stray('newRun');
    Object.assign(game(), { phase: 'shop', money: 20_000, shop: [] });
    stray('nothing'); // any click redraws
  });

  it('shows the next stage and buys it with one click', () => {
    expect(words()).toContain('Ducks');
    expect(words()).toContain('$1000');
    card().click();
    expect(game().works).toEqual({ pond: 1 });
    expect(words()).toContain('Jetty');
    card().click(); card().click();
    expect(card().classList.contains('done')).toBe(true);
    expect(card().tagName).toBe('DIV');
    expect(card().dataset.tip).toBe('All 3 stages are built.');
  });

  it('asks for a key twice, and any other key or click calls it off', () => {
    key('KeyQ');
    expect(game().works).toEqual({});
    expect(words()).toContain('Q again · $1000');
    key('KeyQ', { repeat: true });
    key('ShiftLeft');
    expect(words()).toContain('again');
    key('KeyK');
    expect(words()).not.toContain('again');
    key('KeyQ'); stray('nothing'); key('KeyQ');
    expect(game().works).toEqual({});
    key('KeyQ', { ctrlKey: true }); key('KeyQ');
    expect(game().works).toEqual({});
    key('KeyQ');
    expect(game().works).toEqual({ pond: 1 });
    key('KeyW'); key('KeyW');
    expect(game().works).toEqual({ pond: 1, house: 1 });
  });

  it('says when the purse is short, and does nothing while a pack is open or the work is done', () => {
    game().money = 5;
    key('KeyQ'); key('KeyQ');
    expect($('.flash').textContent).toBe('Not enough money.');
    card().click();
    expect(game().works).toEqual({});
    Object.assign(game(), { money: 20_000, pack: { kind: 'forecast', forecasts: ['rain'] } });
    key('KeyQ'); key('KeyQ');
    expect(game().works).toEqual({});
    Object.assign(game(), { pack: null, works: { pond: 3 } });
    key('KeyQ'); key('KeyQ');
    expect(game().money).toBe(20_000);
  });
});

describe('the feast at the fair', () => {
  beforeEach(() => {
    stray('newRun');
    Object.assign(game(), {
      phase: 'fair', money: 5000, feasts: [], pack: null,
      fair: { year: 1, earned: 1, ordersFilled: 0, harvested: 1, kinds: [], best: null },
    });
    stray('nothing');
  });
  const cards = () => [...document.querySelectorAll<HTMLElement>('.feast-card')];

  it('sets a very large year\'s earnings smaller, to fit its rosette', () => {
    const long = () => document.querySelectorAll('.ribbon.long').length;
    expect(long()).toBe(0);
    game().fair!.earned = 13_346;
    stray('nothing');
    expect(long()).toBe(1);
  });

  it('is hosted with a click, and then says so', () => {
    expect(cards()).toHaveLength(3);
    cards()[2].click();
    expect($('.flash').textContent).toBe('Not enough money.');
    cards()[1].click();
    expect(game().feasts).toEqual([{ year: 1, size: 'feast' }]);
    expect(cards()).toHaveLength(0);
    expect($('.modal.fair').textContent).toContain('The feast is laid');
    key('KeyQ'); key('KeyQ');
    expect(game().money).toBe(1000);
  });

  it('asks for a key twice', () => {
    key('KeyQ');
    expect(cards()[0].textContent).toContain('Q again');
    key('KeyK');
    expect(cards()[0].textContent).not.toContain('again');
    key('KeyQ', { ctrlKey: true }); key('ShiftLeft');
    expect(game().feasts).toEqual([]);
    key('KeyE'); key('KeyE'); // too dear
    expect(game().feasts).toEqual([]);
    key('KeyQ'); key('KeyQ', { repeat: true });
    expect(game().feasts).toEqual([]);
    key('KeyQ');
    expect(game().feasts).toEqual([{ year: 1, size: 'supper' }]);
    key('Enter');
    expect(game().phase).toBe('shop');
  });
});
