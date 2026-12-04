// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIXTURES, FORECASTS, HEIRLOOMS, HOMESTEAD, LAND_ORDER, TUNING, packetPrice, seasonCrops, type ForecastId, type HeirloomId } from '../src/data';
import { FIELD, newRun, plotAt, say, sleep, toggleShip, type Game, type Modal } from '../src/game';
import type { Order } from '../src/orders';
import { armFrost, initTips, renderActionTag, renderAll, renderToasts } from '../src/ui';
import { versionText } from '../src/version';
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
afterEach(() => { vi.useRealTimers(); });

/** A board of one order of each kind. */
function board(g: Game): Order[] {
  g.orders = [
    { kind: 'crop', crop: 'kale', count: 2, minQuality: 0, reward: 16, filled: false },
    { kind: 'family', family: 'Root', count: 3, minQuality: 1, reward: 40, seed: 'carrot', filled: false },
    { kind: 'sisters', count: 3, minQuality: 0, reward: 36, filled: true },
    { kind: 'variety', count: 4, minQuality: 0, reward: 30, filled: false },
  ];
  return g.orders;
}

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
    g.pack = { kind: 'forecast', forecasts: ['rain'] };
    renderAll(g);
    expect($('#overlay')!.className).toBe('open');
    renderAll(g);
    expect($('#overlay')!.className).toBe('open still');
  });
});

describe('panels and focus', () => {
  it('opens as a labelled dialog and puts everything behind it out of reach', () => {
    const g = farm();
    open(g, 'help');
    const modal = $('.modal')!;
    expect(modal.getAttribute('role')).toBe('dialog');
    expect(modal.getAttribute('aria-label')).toBe('How the farm works');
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

  it('leaves a mouse-clicked card unfocused, so Enter still sells', () => {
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
  it('shows the order board, tallies, hand, empty basket and empty forecast slots', () => {
    const g = farm();
    renderAll(g);
    expect(text('#right .board')).toContain('Week I · Spring');
    expect(text('#right .board .earned')).toBe('+$0');
    expect($$('#right .order-list .order')).toHaveLength(g.orders.length);
    expect($$('#tray .hand .card.mini')).toHaveLength(g.hand.length);
    expect($('#tray .hand .card.mini .count')!.textContent).toMatch(/^×\d/);
    expect(text('#right .basket')).toContain('Empty');
    expect($$('#right .tile.empty')).toHaveLength(TUNING.forecastSlots - g.forecasts.length);
    expect($('#right .tiles.fixtures')).toBeNull(); // nothing to show, so no heading either
    expect($('#right .tiles.heirlooms')).toBeNull();
    expect($('#overlay')!.className).toBe('');
    g.week = 14; // beyond the roman numeral table
    g.season = 2;
    renderAll(g);
    expect(text('#right .board')).toContain('Week 14 · Summer');
  });

  it('keeps the orders in the slim HUD line on a touch screen, and atop the right column otherwise', () => {
    const g = farm();
    document.documentElement.classList.add('touch');
    try {
      renderAll(g);
      expect($$('#hud .order-list .order')).toHaveLength(g.orders.length);
      expect($('#right .board')).toBeNull();
    } finally { document.documentElement.classList.remove('touch'); }
    renderAll(g);
    expect($('#hud .board')).toBeNull();
    expect($('#right .board')).not.toBeNull();
  });

  it('fades a floating panel while the farmer walks behind it', () => {
    const g = farm();
    const rect = (left: number, top: number, width: number, height: number) =>
      (() => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} })) as () => DOMRect;
    // the view is one screen (800 × 520) shown at its own size; the hand sits at its bottom left
    $('#stage')!.getBoundingClientRect = rect(0, 0, 800, 520);
    renderAll(g);
    // as the farmer walks, the fade is redone with the tag
    g.player = { x: 3, y: 11, facing: 'down' };
    const hand = $('#tray .hand')!;
    hand.getBoundingClientRect = rect(10, 400, 300, 110);
    renderActionTag(g);
    expect(hand.classList.contains('behind')).toBe(true);
    g.player = { x: 12, y: 3, facing: 'down' };
    renderActionTag(g);
    expect(hand.classList.contains('behind')).toBe(false);
  });

  it('lists each order with its swatch and pay, ticks off filled ones, and marks a seed reward', () => {
    const g = farm();
    board(g);
    g.weekEarned = 52;
    renderAll(g);
    const rows = $$('#right .order-list .order');
    // the quality an order asks for is a star in the panel; the hover card spells it out
    expect(rows.map(r => r.textContent!.replace(/\s+/g, ' ').trim())).toEqual([
      '2 Kale $16', '3 Roots ★ ✿ $40', 'Three Sisters ✓', '4 different crops $30',
    ]);
    expect(rows[2].className).toContain('filled');
    expect(rows[0].querySelector<HTMLElement>('.dot')!.style.background).not.toContain('gradient');
    expect(rows[2].querySelector<HTMLElement>('.dot')!.getAttribute('style')).toContain('conic-gradient');
    expect(rows[1].dataset.tip).toBe('Exactly 3 produce from the Root family, any crops. All Silver quality or better. Pays $40 and a Carrot seed. Fill it at the Shipping Bin.');
    expect(rows[2].dataset.tip).toContain('Filled.');
    expect(text('#right .earned')).toBe('+$52');
  });

  it('teaches the controls on the first day only', () => {
    const g = farm();
    renderAll(g);
    expect($('#tray .hint')).not.toBeNull();
    expect(text('#right .basket')).toContain('sell them at the bin');
    g.dayCount = 2;
    renderAll(g);
    expect($('#tray .hint')).toBeNull();
    expect(text('#right .basket')).not.toContain('sell them at the bin');
  });

  it('shows owned heirlooms, forecasts, the shed, produce and editions', () => {
    const g = farm();
    g.heirlooms = ['luckyClover'];
    g.forecasts = ['rain', 'longDay'];
    g.shed = { sprinkler: 1, scarecrow: 3 }; g.placing = 'scarecrow';
    g.hand[0].edition = 'gold';
    g.hand[1].crop = 'bean';
    stock(g, 4);
    renderAll(g);
    expect(text('#right')).toContain('Lucky Clover');
    expect($$('#right .tile.forecast .key').map(e => e.textContent)).toEqual(['Z', 'X']);
    expect($$('#right .tile.fixture')).toHaveLength(2);
    expect($('#right .tile.fixture.next')!.dataset.id).toBe('scarecrow');
    expect($('#right .tile.fixture.next .key')!.textContent).toBe('R');
    expect($$('#right .tile.fixture .count').map(e => e.textContent)).toEqual(['1', '3']);
    expect($('#tray .card.ed-gold .ed')!.textContent).toBe('gold');
    expect(text('#right .basket')).toContain('4/10');
    expect(text('#tray .card.seed')).toContain('$');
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

  it('explains an empty hand, and keeps the Pouch a button away', () => {
    const g = farm();
    renderAll(g);
    expect($('#tray [data-act=pouch]')!.dataset.tipKey).toBe('P');
    g.hand = [];
    renderAll(g);
    expect(text('#tray .hand')).toContain('No seeds to sow');
  });

  it('renders every heirloom, forecast and fixture', () => {
    const g = farm();
    g.heirlooms = Object.keys(HEIRLOOMS) as HeirloomId[];
    renderAll(g);
    for (const h of Object.values(HEIRLOOMS)) expect(text('#right')).toContain(h.name);
    g.shed = Object.fromEntries(Object.keys(FIXTURES).map(f => [f, 1]));
    renderAll(g);
    for (const f of Object.values(FIXTURES)) expect(text('#right')).toContain(f.name);
    for (const id of Object.keys(FORECASTS) as ForecastId[]) { g.forecasts = [id]; renderAll(g); expect(text('#right')).toContain(FORECASTS[id].name); }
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

  it('tags the facing tile with what E does, above or below it', () => {
    const g = farm();
    g.player = { x: 5, y: 5, facing: 'down' };
    renderAll(g);
    const tag = $('#action-tag')!;
    expect(tag.hidden).toBe(false);
    expect(text('#action-tag')).toBe('E Till');
    expect(tag.className).toContain('below');
    expect(tag.className).toContain('go');
    g.player = { x: 5, y: 7, facing: 'up' };
    plotAt(g, 5, 6)!.tilled = true;
    g.hand = [];
    renderAll(g);
    expect(text('#action-tag')).toBe('E No seed in hand');
    expect(tag.className).toContain('above');
    expect(tag.className).toContain('blocked');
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
    g.shed = { scarecrow: 1 }; g.placing = 'scarecrow';
    renderAll(g);
    expect($$('#pad .pad-extra button').map(b => b.dataset.act)).toEqual(['fertilise', 'place', 'untill']);
    expect(text('#pad [data-act="fertilise"]')).toContain('2');
    expect(text('#pad .pad-extra')).toContain('Un-till');
    plotAt(g, FIELD.x0, FIELD.y0)!.tilled = false;
    g.fixtures.push({ id: 'bench', x: FIELD.x0, y: FIELD.y0 });
    renderAll(g);
    expect(text('#pad .pad-extra')).toContain('Lift');
    expect(text('#pad .pad-extra')).not.toContain('Un-till');
    g.fixtures = [];
    g.player = { x: 1, y: 1, facing: 'up' }; // facing a tree: nothing to do there
    g.fertiliser = 0; g.shed = {}; g.placing = null;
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
    g.heirlooms = ['luckyClover'];
    renderAll(g);
    const card = $('#tip')!;
    const over = (sel: string) => $(sel)!.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
    expect(card.hidden).toBe(true);
    over('#right .tile.heirloom');
    expect(card.hidden).toBe(false);
    expect(text('#tip')).toContain('Lucky Clover');
    expect(text('#tip')).toContain(HEIRLOOMS.luckyClover.text);
    over('#tray .pouchbtn');
    expect(text('#tip')).toContain('Seed Pouch');
    expect(text('#tip kbd')).toBe('P');
    over('#right');
    expect(card.hidden).toBe(true);
    over('#right .tile.heirloom');
    g.heirlooms = [];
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
  it('handles an empty basket, and still shows the board', () => {
    const g = farm();
    board(g);
    open(g, 'ship');
    expect(text('#overlay')).toContain('Your basket is empty');
    expect($('[data-act=sellProduce]')!.hasAttribute('disabled')).toBe(true);
    expect($('[data-act=askSellAll]')!.hasAttribute('disabled')).toBe(true);
    expect($$('.order-rows .order')).toHaveLength(4);
    expect($$('.order-rows [data-act=fill]').every(b => b.hasAttribute('disabled'))).toBe(true);
    expect(text('.order-rows .order.filled')).toContain('Filled');
    expect(text('.order-rows')).toContain('Fill · $40 ✿');
  });

  it('prices each card, heirlooms included, and sells a selection as the main action', () => {
    const g = farm();
    board(g);
    g.heirlooms = ['goldenHoe'];
    stock(g, 3); // kale: Normal, Silver, Gold
    open(g, 'ship');
    expect($$('.modal .card.produce .yv').map(e => e.textContent)).toEqual(['$2', '$3', '$5']);
    toggleShip(g, 800);
    renderAll(g);
    expect($$('.modal .card.sel')).toHaveLength(1);
    expect(text('[data-act=sellProduce]')).toBe('Sell 1 for $2 Enter');
    expect($('[data-act=sellProduce]')!.className).toContain('primary');
    expect($('.ship .actions [data-act=fill]')).toBeNull();
  });

  it('when the pick fills an order, filling becomes the main action and selling steps aside', () => {
    const g = farm();
    board(g);
    stock(g, 2);
    toggleShip(g, 800); toggleShip(g, 801);
    open(g, 'ship');
    const main = $('.ship .actions [data-act=fill]')!;
    expect(main.dataset.i).toBe('0');
    expect(text('.ship .actions [data-act=fill]')).toBe('Fill: 2 Kale · $16 Enter');
    expect($('[data-act=sellProduce]')!.className).not.toContain('primary');
    expect(text('[data-act=sellProduce]')).toBe('Sell 2 for $5');
    expect($('.order-rows .order.ready')).not.toBeNull();
    expect($('.order-rows .order.ready [data-act=fill]')!.hasAttribute('disabled')).toBe(false);
  });
});

describe('the seed shelf', () => {
  it('lists each crop in season with how many seeds are held and the price of a packet', () => {
    const g = farm();
    g.money = packetPrice('radish');
    open(g, 'store');
    const rows = $$('.shelf li');
    expect(rows).toHaveLength(seasonCrops(0).length);
    const radish = $('.shelf [data-crop=radish]')!;
    expect(radish.textContent).toBe(`$${packetPrice('radish')}`);
    expect(radish.hasAttribute('disabled')).toBe(false);
    expect($('.shelf [data-crop=cabbage]')!.hasAttribute('disabled')).toBe(true);
    expect(text('.shelf')).toContain(`×${g.pouch.filter(s => s.crop === 'radish').length}`);
  });

  it('the bin no longer has a seed shelf: the store does, with the things for the farm beside it', () => {
    const g = farm();
    open(g, 'ship');
    expect($('.shelf')).toBeNull();
    g.money = 150;
    open(g, 'store');
    expect(text('.modal.store')).toContain('The Store');
    expect(text('.modal.store')).toContain('Purse $150');
    expect($$('.homestead [data-act=buyFixture]').map(b => b.dataset.id)).toEqual(HOMESTEAD);
    expect($('.homestead [data-id=sprinkler]')!.classList.contains('poor')).toBe(false);
    g.money = 5;
    renderAll(g);
    expect($('.homestead [data-id=sprinkler]')!.classList.contains('poor')).toBe(true);
    expect($('[data-act=close]')).not.toBeNull();
  });

  it('puts every basket item at the heap twice: to compost, and to save as a seed', () => {
    const g = farm();
    stock(g, 2);
    open(g, 'compost');
    expect($$('[data-act=compostProduce]')).toHaveLength(2);
    expect($$('[data-act=saveSeed]')).toHaveLength(2);
  });
});

describe('other modals', () => {
  it('compost lists seeds and produce, or says there are none', () => {
    const g = farm();
    stock(g, 1);
    open(g, 'compost');
    expect($$('[data-act=compostSeed]')).toHaveLength(g.hand.length);
    expect($$('[data-act=compostProduce]')).toHaveLength(1);
    g.hand = []; g.basket = [];
    open(g, 'compost');
    expect(text('.modal')).toContain('No seeds.');
    expect(text('.modal')).toContain('Empty.');
  });

  it('sleep warns about dry crops, and on the last night mentions open orders', () => {
    const g = farm();
    open(g, 'sleep');
    expect(text('.modal')).toContain('End the day?');
    expect(text('.modal')).not.toContain('unwatered');
    const plant = (x: number) => { plotAt(g, x, FIELD.y0)!.crop = { seed: g.hand[0], age: 0, target: 2, ripe: false }; };
    plant(FIELD.x0);
    open(g, 'sleep');
    expect(text('.modal')).toContain('1 unwatered crop will');
    expect(text('.modal')).not.toContain('still open');
    plant(FIELD.x0 + 1);
    board(g);
    g.dayInWeek = 5;
    open(g, 'sleep');
    expect(text('.modal')).toContain('2 unwatered crops');
    expect(text('.modal')).toContain('meet the Cart');
    expect(text('.modal')).toContain('3 orders still open');
    g.orders = g.orders.slice(0, 1);
    open(g, 'sleep');
    expect(text('.modal')).toContain('1 order still open');
    g.orders[0].filled = true;
    open(g, 'sleep');
    expect(text('.modal')).not.toContain('still open');
  });

  it('help and pouch', () => {
    const g = farm();
    open(g, 'help');
    expect(text('.modal')).toContain('Almanac');
    expect(text('.modal')).toContain('Redraw your hand');
    open(g, 'pouch');
    // like seeds stack: one card per crop and edition, its count on it
    expect($$('.modal .card.seed')).toHaveLength(new Set(g.pouch.map(s => `${s.crop}:${s.edition}`)).size);
    const counted = $$('.modal .card.seed').map(c => Number(c.querySelector('.count')?.textContent?.slice(1) ?? 1));
    expect(counted.reduce((x, y) => x + y, 0)).toBe(g.pouch.length);
  });
});

describe('screens', () => {
  it('intro', () => {
    const g = newRun(5);
    renderAll(g);
    expect($('[data-act=begin]')).not.toBeNull();
    expect($$('.modal.intro .step')).toHaveLength(3);
    expect(text('.modal.intro .version')).toBe('Yield ' + versionText()); // so a stale copy of the game shows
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

  it('the cart: the week in two numbers, stock, sold items, the homestead and owned heirlooms', () => {
    const g = farm();
    g.dayInWeek = TUNING.weekDays;
    sleep(g);
    g.summary = { earned: 57, filled: 2, orders: 3 };
    renderAll(g);
    expect(text('.modal.shop .payout')).toBe(' $57Earned this week 2 of 3Orders filled ');
    expect(text('.modal.shop')).not.toContain('Your heirlooms');
    expect(text('.modal.shop')).toContain('On to next week');
    expect($$('.shelf [data-act=buy]')).toHaveLength(4);
    expect($('[data-act=reroll]')).toBeNull();
    // the Cart's land: the west meadow, with its Shift key. Things for the farm are in the store.
    const wares = $$('.homestead [data-act=buyHome]');
    expect(wares).toHaveLength(1);
    expect(text('.homestead .ware.land')).toContain('West meadow');
    expect($('.homestead .ware.land .key')!.textContent).toBe('⇧1');
    expect($('.homestead [data-act=buyFixture]')).toBeNull();

    g.shop = [
      { kind: 'heirloom', id: 'luckyClover', cost: 4, sold: true },
      { kind: 'pack', id: 'seed', cost: 3, sold: true },
      { kind: 'pack', id: 'forecast', cost: 4, sold: false },
    ];
    g.heirlooms = ['rootCellar'];
    g.land = [...LAND_ORDER];
    g.week = TUNING.weeksPerSeason; g.summary = null; g.money = 0;
    renderAll(g);
    expect($$('.shelf .item.sold')).toHaveLength(2);
    expect($$('.shelf [data-act=buy]')).toHaveLength(1);
    expect(text('.modal.shop')).toContain('On into Summer');
    expect($('.modal.shop .payout')).toBeNull();
    expect($('.homestead')).toBeNull(); // all the land is cleared
    expect(text('.modal.shop')).toContain('Your heirlooms');
    expect($('.modal.shop .tile.heirloom')).not.toBeNull();
    g.shop = [];
    renderAll(g);
    expect(text('.shelf')).toContain('Every heirloom is yours');
  });

  it('each pack type', () => {
    const g = farm();
    g.phase = 'shop';
    g.pack = { kind: 'seed', seeds: [g.pouch[0]] };
    renderAll(g);
    expect(text('.modal.pack')).toContain('Seed Packet');
    g.pack = { kind: 'forecast', forecasts: ['rain'] };
    renderAll(g);
    expect(text('.modal.pack')).toContain('Forecast Pack');
  });
});
