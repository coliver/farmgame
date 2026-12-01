// @vitest-environment jsdom
// The book on screen, and how it is opened and read through the real entry point.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as audio from '../src/audio';
import { PAGES, cropEntry, heirloomEntry, orderEntry, record } from '../src/almanac';
import { KEEPSAKES } from '../src/data';
import type { Game } from '../src/game';
import { mountPage, stubCanvas } from './dom';

let game: () => Game;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'performance'] });
  mountPage();
  stubCanvas();
  vi.stubGlobal('requestAnimationFrame', () => 1);
  Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: Promise.resolve() } });
  await import('../src/main');
  ({ game } = (window as unknown as { __yield: { game: () => Game } }).__yield);
});
afterAll(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const $$ = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const text = (sel: string) => $(sel)!.textContent!.replace(/\s+/g, ' ');
const key = (code: string, extra: KeyboardEventInit = {}) =>
  window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true, ...extra }));
const tap = (code: string) => { const free = key(code); window.dispatchEvent(new KeyboardEvent('keyup', { code })); return free; };
const click = (sel: string) => $(sel)!.click();
/** An action whose button is not on screen. */
const stray = (act: string, data: Record<string, string> = {}) => {
  const el = document.createElement('button');
  el.dataset.act = act; Object.assign(el.dataset, data);
  document.body.appendChild(el); el.click(); el.remove();
};
/** The words in an item's hover card. */
const words = (id: string) => $(`.book-item[data-id="${id}"]`)!.dataset.tip!;
const redraw = () => { tap('KeyH'); tap('Escape'); };

describe('the Almanac on screen', () => {
  beforeEach(() => {
    vi.advanceTimersByTime(20_000);
    stray('newRun');
    tap('Enter');
    tap('KeyB'); tap('ArrowRight'); tap('Digit1'); tap('Escape'); // leave it open at the first page
  });

  it('opens with B, the HUD button or the drawer, and shuts with B, Escape, Enter or Close', () => {
    tap('KeyB');
    expect(game().modal).toBe('almanac');
    expect($('.modal')!.getAttribute('aria-label')).toBe('The Almanac');
    tap('KeyB'); expect(game().modal).toBeNull();
    click('#hud [data-act="almanac"]'); expect(game().modal).toBe('almanac');
    tap('Escape'); expect(game().modal).toBeNull();
    click('#hud [data-act="drawer"]');
    click('#right [data-act="almanac"]');
    expect(game().modal).toBe('almanac');
    expect($('#app')!.classList.contains('drawer-open')).toBe(false);
    tap('Enter'); expect(game().modal).toBeNull();
    tap('KeyB'); tap('NumpadEnter'); expect(game().modal).toBeNull();
    tap('KeyB'); click('.modal [data-act="close"]'); expect(game().modal).toBeNull();
    key('KeyB', { ctrlKey: true }); // the browser's own shortcut
    expect(game().modal).toBeNull();
  });

  it('stays shut away from the farm', () => {
    game().phase = 'shop';
    tap('KeyB');
    click('#hud [data-act="almanac"]');
    expect(game().modal).toBeNull();
    game().phase = 'farm';
  });

  it('turns its pages by tab, arrow, A and D, or number', () => {
    tap('KeyB');
    const on = () => $('.almanac .tabs [aria-pressed="true"]')!.dataset.v;
    expect(on()).toBe('crops');
    expect($$('.book-item.specimen')).toHaveLength(18);
    expect($$('.specimen .mark')).toHaveLength(72);
    expect($$('.keepsake')).toHaveLength(4);
    expect(tap('ArrowRight')).toBe(false); // the arrow is the book's, not the browser's
    expect(on()).toBe('orders');
    expect($$('.book-item.wax')).toHaveLength(7);
    expect($$('.keepsake')).toHaveLength(1);
    tap('KeyD'); expect(on()).toBe('heirlooms');
    expect($$('.book-item.frame')).toHaveLength(10);
    tap('ArrowRight'); expect(on()).toBe('crops');
    tap('KeyA'); expect(on()).toBe('heirlooms');
    tap('Digit2'); expect(on()).toBe('orders');
    click('.tabs [data-v="crops"]'); expect(on()).toBe('crops');
    // other keys, repeats and shortcuts leave it be
    tap('KeyW'); tap('KeyE'); key('ArrowRight', { repeat: true }); key('ArrowRight', { altKey: true });
    expect(on()).toBe('crops');
    expect(game().modal).toBe('almanac');
  });

  it('dots its button for a new entry, opens at that page, and clears the dot once shut', () => {
    expect($('#hud [data-act="almanac"] .new-dot')).toBeNull();
    record(game().almanac, [heirloomEntry('rootCellar')], 1);
    redraw();
    expect($('#hud [data-act="almanac"] .new-dot')).not.toBeNull();
    expect($('#hud [data-act="almanac"]')!.getAttribute('aria-label')).toBe('Almanac, new entries');
    expect($('#hud [data-act="drawer"] .new-dot')).not.toBeNull();
    expect(text('#right [data-act="almanac"]')).toContain('Almanac 1/89');
    tap('KeyB');
    expect($$('.frame.fresh').map(f => f.dataset.id)).toEqual(['heirloom:rootCellar']);
    tap('ArrowLeft'); // away from the new entry, its tab is dotted
    expect($('.tabs [data-v="heirlooms"] .new-dot')).not.toBeNull();
    tap('Escape');
    expect(game().almanac.fresh).toEqual([]);
    expect($('#hud [data-act="almanac"] .new-dot')).toBeNull();
    tap('KeyB'); // nothing new: where it was left
    expect($('.tabs [aria-pressed="true"]')!.dataset.v).toBe('orders');
    expect($('.fresh')).toBeNull();
  });

  it('says in its hover cards what is found, when, and how to find the rest', () => {
    const a = game().almanac;
    record(a, [cropEntry('kale', 0)], 6);
    record(a, [cropEntry('kale', 1), orderEntry('sisters')], 0);
    record(a, [heirloomEntry('rootCellar')], 1);
    a.harvested.kale = 3;
    tap('KeyB');
    tap('Digit1');
    expect(words('crop:kale')).toBe('Greens family. Grows in Spring and Winter. 3 harvested. Normal: Summer, Year II. Silver: before the book was begun. Gold: not yet. Iridium: not yet.');
    expect(words('crop:melon')).toBe('Not yet harvested. Fruit family. Grows in Summer.');
    const mark = (q: number) => $(`[data-id="crop:kale"] .mark.q${q}`)!.dataset.tip;
    expect(mark(0)).toBe('First found in Summer, Year II.');
    expect(mark(1)).toBe('First found before the book was begun.');
    expect(mark(2)).toBe('Not yet found. Harvest it from soil enriched twice.');
    expect(words('set:sundial')).toBe('Every crop found: 1 of 18. Complete the set and it waits in your shed.');
    expect($('[data-id="crop:kale"]')!.classList.contains('found')).toBe(true);
    expect($('[data-id="crop:melon"]')!.classList.contains('unfound')).toBe(true);
    tap('Digit2');
    expect(words('order:sisters')).toBe('First found before the book was begun.');
    expect(words('order:Root')).toBe('Not yet stamped. Fill an order for Roots.');
    tap('Digit3');
    expect(words('heirloom:rootCellar')).toBe('Roots sell for $1 more. First found in Spring, Year I.');
    expect(words('heirloom:bigBasket')).toContain('Not yet found. The Traveling Cart sells it.');
    // a crop kept from before the book began has no count to give
    delete a.harvested.kale;
    tap('Digit1');
    expect(words('crop:kale')).not.toContain('harvested');
  });

  it('reads a tapped item aloud under the page, for screens with no hover', () => {
    tap('KeyB');
    expect(text('.almanac .caption')).toBe('Tap anything to read about it.');
    for (const [page, id, says] of [
      ['1', 'crop:melon', 'Melon. Not yet harvested.'], ['1', 'set:weathervane', 'Weathervane. Every crop at Iridium: 0 of 18.'],
      ['2', 'order:variety', 'Different-crops order. Not yet stamped.'], ['3', 'heirloom:copperCan', 'Copper Can. The watering can holds 20.'],
    ]) {
      tap(`Digit${page}`);
      click(`[data-id="${id}"]`);
      expect(text('.almanac .caption')).toContain(says);
    }
    tap('Digit1'); // a turned page forgets the tap
    expect(text('.almanac .caption')).toBe('Tap anything to read about it.');
    stray('entry', { id: 'set:nothing' });
    expect(text('.almanac .caption')).toBe('Tap anything to read about it.');
  });

  it('marks an earned keepsake, which then shows in the shed', () => {
    const a = game().almanac;
    record(a, PAGES.orders.entries.slice(1), 1);
    game().orders = [{ kind: 'crop', crop: 'kale', count: 1, minQuality: 0, reward: 8, filled: false }];
    game().basket = [{ uid: 1, crop: 'kale', quality: 0 }];
    game().modal = 'ship';
    const play = vi.spyOn(audio, 'play');
    stray('pick', { uid: '1' });
    vi.advanceTimersByTime(10); // a later moment than the morning's greeting
    stray('fill', { i: '0' });
    expect(play.mock.calls.map(c => c[0])).toContain('keepsake');
    expect($('.confetti')).not.toBeNull();
    play.mockRestore();
    // the notices sit outside the panel, above it, not among the toasts
    expect($$('#stamps .stamp').map(s => s.textContent)).toEqual([
      'Almanac: One-crop order written in.', 'Every order stamp: the Market stall waits in your shed.',
    ]);
    expect($$('#toasts .toast').some(t => t.textContent!.startsWith('Almanac'))).toBe(false);
    expect($('#announce')!.textContent).toContain('Market stall');
    tap('Escape');
    expect($('#right [data-id="stall"]')).not.toBeNull();
    tap('KeyB'); tap('Digit2');
    expect($('.keepsake.earned')!.dataset.id).toBe('set:stall');
    expect(words('set:stall')).toContain('Yours.');
    expect(KEEPSAKES).toContain('stall');
  });

  it('counts the year\'s new entries at the harvest fair', () => {
    const g = game();
    record(g.almanac, [cropEntry('rye', 0), cropEntry('leek', 0)], 4);
    g.season = 4; g.week = 3; g.dayInWeek = 5; g.modal = 'sleep';
    tap('Enter');
    expect(g.phase).toBe('fair');
    expect($$('.ribbon').map(r => r.textContent!.replace(/\s+/g, ' ').trim())).toContain('2new in the Almanac');
  });
});
