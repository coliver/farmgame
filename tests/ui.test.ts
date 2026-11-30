// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHARMS, FORECASTS, OMENS, type CharmId, type ForecastId, type OmenId } from '../src/data';
import { FIELD, newRun, plotAt, say, ship, sleep, toggleShip, type Game, type Modal } from '../src/game';
import { animating, armFrost, clearAnim, initTips, playScore, renderAll, renderToasts, skipScore, stepDelay } from '../src/ui';
import { mountPage } from './dom';

const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const $$ = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const text = (sel: string) => $(sel)!.textContent!.replace(/\s+/g, ' ');

function farm(seed = 5): Game {
  const g = newRun(seed);
  g.phase = 'farm';
  return g;
}
function open(g: Game, modal: Modal) { g.modal = modal; renderAll(g); }
function stock(g: Game, n: number) {
  for (let i = 0; i < n; i++) g.basket.push({ uid: 800 + i, crop: 'kale', quality: (i % 4) as 0 | 1 | 2 | 3 });
}

beforeEach(mountPage);
afterEach(() => { clearAnim(); vi.useRealTimers(); });

describe('entrance animation', () => {
  it('plays when a screen appears, not when the same screen is redrawn', () => {
    const g = farm();
    open(g, 'ship');
    expect($('#overlay')!.className).toBe('open');
    renderAll(g);
    expect($('#overlay')!.className).toBe('open still');
    open(g, 'help');
    expect($('#overlay')!.className).toBe('open');
    open(g, null);
    open(g, 'help');
    expect($('#overlay')!.className).toBe('open');
    g.phase = 'shop';
    renderAll(g);
    expect($('#overlay')!.className).toBe('open');
    g.pack = { kind: 'almanac', patterns: ['pair'] };
    renderAll(g);
    expect($('#overlay')!.className).toBe('open');
    renderAll(g);
    expect($('#overlay')!.className).toBe('open still');
  });

});

describe('the score count', () => {
  /** Ship kale 800 (Normal) and 801 (Silver) as a Pair, with charms that add lines to both. */
  function shipPair(charms: CharmId[] = ['trellisTwine', 'greenThumb'], quota?: number) {
    vi.useFakeTimers();
    const g = farm();
    g.charms = charms;
    if (quota) g.quota = quota;
    stock(g, 3);
    g.modal = 'ship';
    toggleShip(g, 800); toggleShip(g, 801);
    const res = ship(g)!;
    let at = 0;
    /** Advance the clock to just after line `step` is counted. */
    const reach = (step: number) => {
      for (let s = at + 1; s <= step; s++) vi.advanceTimersByTime(stepDelay(s, res.lines.length));
      at = step;
    };
    return { g, res, reach };
  }

  it('paces the count: slower first, quicker later, with a beat before the total', () => {
    expect(stepDelay(1, 10)).toBe(240);
    expect(stepDelay(5, 10)).toBeLessThan(stepDelay(2, 10));
    expect(stepDelay(30, 40)).toBe(80);
    expect(stepDelay(11, 10)).toBe(320);
  });

  it('keeps the shipped cards on the table and lights each one as it scores', () => {
    const { g, res, reach } = shipPair();
    playScore(res, () => renderAll(g));
    renderAll(g);
    expect($$('.played .card.produce').map(c => c.dataset.uid)).toEqual(['800', '801']);
    expect($$('.played .card.scored')).toHaveLength(2);
    expect($('.played .counting')).toBeNull();
    expect(text('.modal')).toContain('Week tally 0 /'); // the shipment is not added until it lands
    expect($$('.rest .card.dim')).toHaveLength(1);
    expect($('[data-act=skipScore]')).not.toBeNull();

    reach(1); // the pattern itself
    expect(text('.scorebox .caption')).toContain('Pair');
    expect($('.scorebox .y.bump')).not.toBeNull();
    expect($('.scorebox .q.bump')).not.toBeNull();

    reach(2); // Kale +7 Yield, on the first card
    expect($('.played .counting')!.dataset.uid).toBe('800');
    expect(text('.played .pop.y')).toBe('+7');
    expect($('.scorebox .y.bump')).not.toBeNull();
    expect($('.scorebox .q.bump')).toBeNull();
    expect($('.charm-strip .lit')).toBeNull();

    reach(res.lines.findIndex(l => l.charm === 'greenThumb') + 1);
    expect(text('.charm-strip .lit')).toContain('Green Thumb');

    reach(res.lines.findIndex(l => l.charm === 'trellisTwine') + 1);
    expect(text('.played .pop.again')).toBe('again');

    reach(res.lines.findIndex(l => l.source.startsWith('Silver')) + 1);
    expect($('.played .counting')!.dataset.uid).toBe('801');
    expect(text('.played .pop.q')).toBe('+1');
  });

  it('settles on the total with the full breakdown, then calls back once', () => {
    const { g, res, reach } = shipPair([], 1);
    const done = vi.fn();
    playScore(res, () => renderAll(g), done);
    playScore(res, () => renderAll(g), done); // replaying cancels the first timer
    renderAll(g);
    expect(animating()).toBe(true);
    expect($('.scorebox.done')).toBeNull();
    reach(1);
    expect(text('.modal')).not.toContain('Quota met');
    vi.advanceTimersByTime(10_000);
    expect(animating()).toBe(false);
    expect(text('.scorebox .total')).toContain(String(res.total));
    expect($$('.scorebox .breakdown li')).toHaveLength(res.lines.length);
    expect(text('.modal')).toContain('Quota met');
    expect($('[data-act=skipScore]')).toBeNull();
    expect(done).toHaveBeenCalledTimes(1);
    clearAnim();
    clearAnim();
  });

  it('skips to the total, sounding only the total', () => {
    const { g, res } = shipPair();
    const steps: number[] = [];
    const done = vi.fn();
    playScore(res, () => renderAll(g), done, s => steps.push(s));
    vi.advanceTimersByTime(stepDelay(1, res.lines.length));
    skipScore();
    expect(animating()).toBe(false);
    expect(steps).toEqual([1, res.lines.length + 1]);
    expect($('.scorebox.done')).not.toBeNull();
    skipScore(); // already landed
    expect(steps).toHaveLength(2);
    vi.advanceTimersByTime(1400);
    expect(done).toHaveBeenCalledTimes(1);
  });
});

describe('panels and focus', () => {
  it('opens as a labelled dialog and puts everything behind it out of reach', () => {
    const g = farm();
    open(g, 'help');
    const modal = $('.modal')!;
    expect(modal.getAttribute('role')).toBe('dialog');
    expect(modal.getAttribute('aria-label')).toBe("The Almanac's Instructions");
    expect(document.activeElement).toBe(modal);
    expect($('#main')!.hasAttribute('inert')).toBe(true);
    open(g, null);
    expect($('#main')!.hasAttribute('inert')).toBe(false);
  });

  it('keeps keyboard focus on the same control across a redraw', () => {
    const g = farm();
    stock(g, 3);
    open(g, 'ship');
    $('[data-act=pick][data-uid="801"]')!.focus();
    toggleShip(g, 801);
    renderAll(g);
    expect((document.activeElement as HTMLElement).dataset.uid).toBe('801');
    expect(document.activeElement!.getAttribute('aria-pressed')).toBe('true');
    // The control is gone after the redraw: focus falls back to the panel.
    g.basket = g.basket.filter(p => p.uid !== 801);
    renderAll(g);
    expect(document.activeElement).toBe($('.modal'));
  });

  it('leaves a mouse-clicked card unfocused, so Enter still ships', () => {
    const g = farm();
    stock(g, 2);
    open(g, 'ship');
    const card = $('[data-act=pick]')!;
    card.focus();
    const matches = card.matches.bind(card);
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, sel: string) {
      return sel === ':focus-visible' ? false : matches.call(this, sel);
    });
    renderAll(g);
    vi.restoreAllMocks();
    expect(document.activeElement).toBe($('.modal'));
  });
});

describe('panels', () => {
  it('shows quota, tallies, hand, empty basket and empty slots', () => {
    const g = farm();
    renderAll(g);
    expect(text('#hud .quota')).toContain('Week I');
    expect(text('#right .omen-badge')).toContain('Strikes in 2 weeks');
    expect($$('#tray .hand .card.mini')).toHaveLength(6);
    expect(text('#tray .deck').trim()).toBe(String(g.drawPile.length));
    expect(text('#right .basket')).toContain('Empty');
    expect($$('#right .tile.empty')).toHaveLength(6);
    expect($('#right .tiles.fixtures')).toBeNull(); // nothing to show, so no heading either
    expect($('#overlay')!.className).toBe('');
    g.week = 2;
    renderAll(g);
    expect(text('#right .omen-badge')).toContain('Strikes next week');
  });

  it('teaches the controls on the first day only', () => {
    const g = farm();
    renderAll(g);
    expect($('#tray .hint')).not.toBeNull();
    expect(text('#right .basket')).toContain('ship them at the bin');
    g.dayCount = 2;
    renderAll(g);
    expect($('#tray .hint')).toBeNull();
    expect(text('#right .basket')).not.toContain('ship them at the bin');
  });

  it('shows owned charms, forecasts, fixtures, produce and editions', () => {
    const g = farm();
    g.charms = ['greenThumb'];
    g.forecasts = ['rain', 'longDay'];
    g.fixtureInv = ['sprinkler', 'scarecrow'];
    g.hand[0].edition = 'gold';
    g.hand[1].crop = 'bean';
    g.weekCleared = true;
    stock(g, 4);
    renderAll(g);
    expect(text('#right')).toContain('Green Thumb');
    expect($$('#right .tile.forecast .key').map(e => e.textContent)).toEqual(['Z', 'X']);
    expect($$('#right .tile.fixture')).toHaveLength(2);
    expect($$('#right .tile.fixture.next')).toHaveLength(1);
    expect($('#tray .card.ed-gold .ed')!.textContent).toBe('gold');
    expect(text('#right .basket')).toContain('4/10');
    expect($('#hud .quota.cleared')).not.toBeNull();
    expect(text('#hud .quota')).toContain('met');
  });

  it('groups the basket by crop, most plentiful first, with quality stars', () => {
    const g = farm();
    g.basket = [
      { uid: 1, crop: 'radish', quality: 0 },
      { uid: 2, crop: 'carrot', quality: 0 },
      { uid: 3, crop: 'carrot', quality: 2 },
      { uid: 4, crop: 'carrot', quality: 1 },
      { uid: 5, crop: 'cabbage', quality: 0 },
    ];
    renderAll(g);
    const rows = $$('#right .tally li').map(li => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(rows).toEqual(['Carrot×3★★ ★', 'Cabbage×1', 'Radish×1']);
  });

  it('marks the omen week, and greys charms under the Tax Collector', () => {
    const g = farm();
    g.week = 3; g.omen = 'taxCollector'; g.charms = ['greenThumb'];
    g.season = 14; // beyond the roman numeral table
    renderAll(g);
    expect(text('#hud .quota')).toContain('Omen Week');
    expect($('#hud .quota')!.dataset.tipTitle).toContain('Season 14');
    expect($('#right .omen-badge.active')).not.toBeNull();
    expect(text('#right .omen-badge')).toContain('All Charms are disabled');
    expect($('#right .tile.charm.disabled')).not.toBeNull();
  });

  it('explains an empty hand differently when seeds remain', () => {
    const g = farm();
    g.hand = [];
    renderAll(g);
    expect(text('#tray .hand')).toContain('You draw again tomorrow');
    g.drawPile = [];
    renderAll(g);
    expect(text('#tray .hand')).toContain('No seeds left this week');
  });

  it('renders every charm, forecast and omen', () => {
    const g = farm();
    for (const id of Object.keys(CHARMS) as CharmId[]) { g.charms = [id]; renderAll(g); expect(text('#right')).toContain(CHARMS[id].name); }
    for (const id of Object.keys(FORECASTS) as ForecastId[]) { g.forecasts = [id]; renderAll(g); expect(text('#right')).toContain(FORECASTS[id].name); }
    for (const id of Object.keys(OMENS) as OmenId[]) { g.omen = id; renderAll(g); expect(text('#right')).toContain(OMENS[id].name); }
  });

  it('announces each message once to screen readers', () => {
    const g = farm();
    say(g, 'first');
    renderToasts(g);
    expect(text('#announce')).toBe('first');
    $('#announce')!.textContent = '';
    renderToasts(g);
    expect(text('#announce')).toBe('');
    say(g, 'second'); say(g, 'third');
    renderToasts(g);
    expect(text('#announce')).toBe('second third');
  });

  it('tags the facing tile with what E does and its cost, above or below it', () => {
    const g = farm();
    g.player = { x: 5, y: 5, facing: 'down' };
    renderAll(g);
    const tag = $('#action-tag')!;
    expect(tag.hidden).toBe(false);
    expect(text('#action-tag')).toBe('E Till 20 min');
    expect(tag.className).toContain('below');
    expect(tag.className).toContain('go');
    g.player = { x: 5, y: 7, facing: 'up' };
    plotAt(g, 5, 6)!.tilled = true;
    g.hand = [];
    renderAll(g);
    expect(text('#action-tag')).toBe('E No seed in hand');
    expect(tag.className).toContain('above');
    expect(tag.className).toContain('blocked');
    g.minutes = 14 * 60 - 5;
    g.player = { x: 6, y: 5, facing: 'down' };
    renderAll(g);
    expect(text('#action-tag')).toContain('ends the day');
    g.player = { x: 2, y: 4, facing: 'down' }; // grass: nothing to do
    renderAll(g);
    expect(tag.hidden).toBe(true);
    g.player = { x: 5, y: 5, facing: 'down' };
    open(g, 'help');
    expect(tag.hidden).toBe(true);
  });

  it('gives the touch pad an Act button that names the action, and extras only when they apply', () => {
    const g = farm();
    g.player = { x: FIELD.x0, y: FIELD.y0 - 1, facing: 'down' };
    renderAll(g);
    expect(text('#pad .pad-act')).toContain('Till');
    expect($('#pad .pad-act')!.className).toContain('go');
    expect($('#pad .pad-extra')).toBeNull();
    plotAt(g, FIELD.x0, FIELD.y0)!.tilled = true;
    g.fertiliser = 2;
    g.fixtureInv = ['scarecrow'];
    renderAll(g);
    expect($$('#pad .pad-extra button').map(b => b.dataset.act)).toEqual(['fertilise', 'place', 'untill']);
    expect(text('#pad [data-act="fertilise"]')).toContain('2');
    g.player = { x: 1, y: 1, facing: 'up' }; // facing a tree: nothing to do there
    g.fertiliser = 0; g.fixtureInv = [];
    renderAll(g);
    expect(text('#pad .pad-act').trim()).toBe('Act');
    expect($('#pad .pad-act')!.className).toContain('none');
    open(g, 'help');
    expect($('#pad')!.innerHTML).toBe('');
    expect($('table.keys.touch-only')).not.toBeNull();
  });

  it('spells out what an armed Hard Frost will take', () => {
    const g = farm();
    g.forecasts = ['rain', 'hardFrost'];
    g.hand = [{ uid: 77, crop: 'cabbage', edition: 'none' }];
    armFrost({ slot: 1, uid: 77 });
    renderAll(g);
    expect($('#right .tile.forecast.armed')!.dataset.i).toBe('1');
    expect(text('#right .armed-note')).toContain('Press X again to remove Cabbage for good');
    armFrost(null);
    renderAll(g);
    expect($('#right .tile.forecast.armed')).toBeNull();
    expect($('#right .armed-note')).toBeNull();
  });

  it("keeps each tile's words in a hover card, and drops it when the tile goes", () => {
    initTips();
    const g = farm();
    g.charms = ['greenThumb'];
    renderAll(g);
    const card = $('#tip')!;
    const over = (sel: string) => $(sel)!.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
    expect(card.hidden).toBe(true);
    over('#right .tile.charm');
    expect(card.hidden).toBe(false);
    expect(text('#tip')).toContain('Green Thumb');
    expect(text('#tip')).toContain(CHARMS.greenThumb.text);
    over('#tray .deck');
    expect(text('#tip')).toContain('Seed pile');
    expect(text('#tip kbd')).toBe('P');
    over('#right');
    expect(card.hidden).toBe(true);
    over('#right .tile.charm');
    g.charms = [];
    renderAll(g); // the hovered tile is gone
    expect(card.hidden).toBe(true);
  });

  it('shows at most the three newest toasts', () => {
    const g = farm();
    for (const t of ['one', 'two', 'three', 'four']) say(g, t);
    renderToasts(g);
    expect($$('#toasts .toast').map(e => e.textContent)).toEqual(['two', 'three', 'four']);
  });

  it('shows fresh toasts and drops old ones', () => {
    const g = farm();
    say(g, 'fresh', 'good');
    g.log.push({ text: 'stale', tone: 'info', at: performance.now() - 10_000 });
    renderToasts(g);
    expect(text('#toasts')).toContain('fresh');
    expect(text('#toasts')).not.toContain('stale');
  });
});

describe('shipping bin', () => {
  it('handles an empty basket', () => {
    const g = farm();
    open(g, 'ship');
    expect(text('#overlay')).toContain('Your basket is empty');
    expect(text('.scorebox')).toContain('Select produce');
    expect($('[data-act=ship]')!.hasAttribute('disabled')).toBe(true);
  });

  it('previews a selection and warns about the Locusts', () => {
    const g = farm();
    g.week = 3; g.omen = 'locusts';
    stock(g, 3);
    toggleShip(g, 800); toggleShip(g, 801);
    open(g, 'ship');
    expect(text('.scorebox .pattern')).toContain('Pair');
    expect($$('.modal .card.sel')).toHaveLength(2);
    expect($$('.modal .card.scoring')).toHaveLength(2);
    expect(text('.modal')).toContain('Locusts will devour');
    expect($('[data-act=ship]')!.hasAttribute('disabled')).toBe(false);
  });

  it('disables shipping with no shipments left or a cleared week', () => {
    const g = farm();
    stock(g, 2); toggleShip(g, 800);
    g.shipmentsLeft = 0;
    open(g, 'ship');
    expect($('[data-act=ship]')!.hasAttribute('disabled')).toBe(true);
    g.shipmentsLeft = 2; g.weekCleared = true;
    open(g, 'ship');
    expect(text('.modal')).toContain('Quota met');
    expect($('.modal [data-act=pick]')).toBeNull();
  });

  it('shows fractional Quality to one decimal', () => {
    const g = farm();
    g.basket = [{ uid: 1, crop: 'kale', quality: 3 }];
    toggleShip(g, 1);
    open(g, 'ship');
    expect(text('.scorebox .q')).toBe('1.5');
  });
});

describe('other modals', () => {
  it('compost lists seeds and produce, or says there are none', () => {
    const g = farm();
    stock(g, 1);
    open(g, 'compost');
    expect($$('[data-act=compostSeed]')).toHaveLength(6);
    expect($$('[data-act=compostProduce]')).toHaveLength(1);
    g.hand = []; g.basket = [];
    open(g, 'compost');
    expect(text('.modal')).toContain('No seeds.');
    expect(text('.modal')).toContain('Empty.');
  });

  it('sleep warns about dry crops and a failing last day', () => {
    const g = farm();
    open(g, 'sleep');
    expect(text('.modal')).toContain('End the day?');
    expect(text('.modal')).not.toContain('unwatered');
    const plant = (x: number) => { plotAt(g, x, FIELD.y0)!.crop = { seed: g.hand[0], age: 0, target: 2, ripe: false }; };
    plant(FIELD.x0);
    open(g, 'sleep');
    expect(text('.modal')).toContain('1 unwatered crop will');
    plant(FIELD.x0 + 1);
    g.dayInWeek = 5;
    open(g, 'sleep');
    expect(text('.modal')).toContain('2 unwatered crops');
    expect(text('.modal')).toContain('ends the run');
    g.weekCleared = true;
    open(g, 'sleep');
    expect(text('.modal')).toContain('meet the Cart');
    expect(text('.modal')).not.toContain('ends the run');
  });

  it('help and pouch', () => {
    const g = farm();
    open(g, 'help');
    expect(text('.modal')).toContain('Almanac');
    open(g, 'pouch');
    expect($$('.modal .card.seed')).toHaveLength(g.pouch.length);
    expect($$('.modal table.patterns tr')).toHaveLength(10);
  });
});

describe('screens', () => {
  it('intro', () => {
    const g = newRun(5);
    renderAll(g);
    expect($('[data-act=begin]')).not.toBeNull();
  });

  it('the farmer panel, over the intro or the farm, marks the chosen look', () => {
    const g = newRun(5);
    renderAll(g);
    expect($('.modal.intro [data-act=farmer]')).not.toBeNull();
    open(g, 'farmer');
    expect($('.modal.intro')).toBeNull();
    expect($('#overlay')!.dataset.screen).toBe('farmer');
    expect($('#farmer-preview')).not.toBeNull();
    expect($$('.look-row')).toHaveLength(6);
    const pressed = $$('[data-act=look][aria-pressed=true]').map(b => `${b.dataset.part}=${b.dataset.v}`);
    expect(pressed).toEqual(['skin=wheat', 'hair=brown', 'hairStyle=short', 'hat=straw', 'smock=madder', 'trousers=indigo']);
    expect($('[data-part=skin][data-v=wheat]')!.textContent).toBe('Wheat');
    expect($('[data-part=hat][data-v=cap]')!.textContent).toBe('Flat cap');
    g.phase = 'farm';
    renderAll(g);
    expect($('#overlay')!.dataset.screen).toBe('farmer');
    expect($('#hud [data-act=farmer]')).not.toBeNull();
  });

  it('the cart: payout, stock, sold items and owned charms', () => {
    const g = farm();
    g.weekCleared = true;
    sleep(g);
    renderAll(g);
    expect(text('.modal.shop')).toContain('Week reward');
    expect(text('.modal.shop')).toContain('None yet.');
    expect(text('.modal.shop')).toContain('Next week');
    expect($$('.shelf [data-act=buy]')).toHaveLength(5);

    g.shop = [
      { kind: 'charm', id: 'greenThumb', cost: 4, sold: true },
      { kind: 'fixture', id: 'sprinkler', cost: 6, sold: true },
      { kind: 'pack', id: 'seed', cost: 3, sold: true },
      { kind: 'fixture', id: 'scarecrow', cost: 4, sold: false },
      { kind: 'pack', id: 'almanac', cost: 4, sold: false },
    ];
    g.charms = ['monoculture'];
    g.week = 3; g.payout = null; g.money = 0;
    renderAll(g);
    expect($$('.shelf .item.sold')).toHaveLength(3);
    expect($$('.shelf [data-act=buy]')).toHaveLength(2);
    expect(text('.modal.shop')).toContain('Into the next season');
    expect(text('.modal.shop')).not.toContain('Week reward');
    expect($('[data-act=reroll]')!.hasAttribute('disabled')).toBe(true);
    expect($('[data-act=sell]')).not.toBeNull();
  });

  it('each pack type', () => {
    const g = farm();
    g.phase = 'shop';
    g.pack = { kind: 'seed', seeds: [g.pouch[0]] };
    renderAll(g);
    expect(text('.modal.pack')).toContain('Seed Packet');
    g.pack = { kind: 'almanac', patterns: ['pair'] };
    renderAll(g);
    expect(text('.card.page')).toContain('10→25');
    g.pack = { kind: 'forecast', forecasts: ['rain'] };
    renderAll(g);
    expect(text('.modal.pack')).toContain('Forecast Pack');
  });

  it('victory and both kinds of defeat', () => {
    const g = farm();
    g.phase = 'victory';
    renderAll(g);
    expect($('[data-act=continue]')).not.toBeNull();
    g.phase = 'gameover';
    renderAll(g);
    expect(text('.modal.end')).toContain('Week I.');
    expect($('[data-act=continue]')).toBeNull();
    g.week = 3;
    renderAll(g);
    expect(text('.modal.end')).toContain('the Omen Week');
  });
});
