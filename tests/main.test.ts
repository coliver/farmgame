// @vitest-environment jsdom
// Drives the real entry point through keyboard, mouse and animation frames.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as audio from '../src/audio';
import { TUNING, packetPrice } from '../src/data';
import { plotIndex, refreshHand, type Game } from '../src/game';
import type { View } from '../src/render';
import type { Steer } from '../src/touch';
import { mountPage, stubCanvas } from './dom';

let frames: FrameRequestCallback[] = [];
let game: () => Game;
let view: () => View;
let steer: (s: Steer | null) => void;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'performance'] });
  mountPage();
  stubCanvas();
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frames.push(cb); return 1; });
  Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: Promise.resolve() } });
  await import('../src/main');
  ({ game, view, steer } = (window as unknown as { __yield: { game: () => Game; view: () => View; steer: typeof steer } }).__yield);
});
afterAll(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const key = (code: string, extra: KeyboardEventInit = {}) =>
  window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true, ...extra }));
const keyUp = (code: string) => window.dispatchEvent(new KeyboardEvent('keyup', { code }));
const tap = (code: string) => { key(code); keyUp(code); };
const click = (act: string, data: Record<string, string> = {}) => {
  const extra = Object.entries(data).map(([k, v]) => `[data-${k}="${v}"]`).join('');
  let el = document.querySelector<HTMLElement>(`[data-act="${act}"]${extra}`);
  if (!el) { // actions whose button is not currently on screen
    el = document.createElement('button');
    el.dataset.act = act;
    Object.assign(el.dataset, data);
    document.body.appendChild(el);
    el.click();
    el.remove();
    return;
  }
  el.click();
};
const frame = (advance = 16) => {
  vi.advanceTimersByTime(advance);
  const due = frames; frames = [];
  due.forEach(f => f(performance.now()));
};

/** A farm starts with three kinds of seed; some tests want more cards in the tray. */
function moreSeeds(g: Game) {
  for (const [i, crop] of (['carrot', 'potato', 'cabbage', 'strawberry'] as const).entries()) g.pouch.push({ uid: 9000 + i, crop, edition: 'none' });
  refreshHand(g);
}

/** Return to a clean farm morning. */
function reset() {
  vi.advanceTimersByTime(20_000);
  window.dispatchEvent(new Event('blur'));
  click('newRun');
  click('begin');
}

describe('main', () => {
  beforeEach(reset);

  it('starts from the intro with Enter or the button', () => {
    click('newRun');
    expect(game().phase).toBe('intro');
    tap('KeyE'); // ignored outside the farm
    tap('Enter');
    expect(game().phase).toBe('farm');
    tap('Enter'); // nothing to confirm while farming
    expect(game().phase).toBe('farm');
  });

  it('numpad Enter confirms everything Enter does', () => {
    click('newRun');
    tap('NumpadEnter'); expect(game().phase).toBe('farm');
    const g = game();
    g.basket = [{ uid: 1, crop: 'kale', quality: 0 }];
    g.modal = 'ship';
    click('pick', { uid: '1' });
    tap('NumpadEnter'); expect(g.basket).toHaveLength(0);
    g.modal = 'sleep';
    tap('NumpadEnter'); expect(g.dayInWeek).toBe(2);
    g.phase = 'shop';
    tap('NumpadEnter'); expect(g.phase).toBe('farm');
    expect(g.week).toBe(2);
  });

  it('holding a direction walks at the walking speed, facing that way; letting go stops', () => {
    const g = game();
    g.player = { x: 5, y: 5, facing: 'down' }; // on the grass, not the quicker lane
    frame(16);
    key('ArrowRight');
    key('ArrowRight', { repeat: true });
    key('ArrowRight'); // already held
    for (let i = 0; i < 5; i++) frame(100);
    expect(g.player.facing).toBe('right');
    expect(g.player.x).toBeCloseTo(5 + TUNING.walkSpeed * 0.5, 1);
    expect(view().walking).toBe(true);
    keyUp('ArrowRight');
    keyUp('ArrowRight'); // releasing twice is harmless
    frame(100);
    const x = g.player.x;
    frame(500);
    expect(g.player.x).toBe(x);
    expect(view().walking).toBe(false);
  });

  it('two keys walk on the diagonal, no faster than one', () => {
    const g = game();
    g.player = { x: 5, y: 5, facing: 'down' };
    frame(16);
    key('ArrowRight'); key('ArrowDown');
    for (let i = 0; i < 4; i++) frame(50);
    const d = TUNING.walkSpeed * 0.2;
    expect(g.player.x).toBeCloseTo(5 + d / Math.SQRT2, 1);
    expect(g.player.y).toBeCloseTo(5 + d / Math.SQRT2, 1);
    keyUp('ArrowRight'); keyUp('ArrowDown');
  });

  it('a stride is a footfall: the dust puff, and the leading leg changing', () => {
    const g = game();
    g.player = { x: 5, y: 5, facing: 'down' };
    frame(16);
    const strides = view().strides ?? 0;
    key('ArrowLeft');
    for (let i = 0; i < 7; i++) frame(100);
    keyUp('ArrowLeft');
    // 0.7 s at 4 tiles a second is 2.8 tiles, 3.5 strides of 0.8
    expect((view().strides ?? 0) - strides).toBe(3);
    expect(view().movedAt).toBeGreaterThan(0);
  });

  it('bumping a wall or passing out snaps the view home', () => {
    const g = game();
    g.player = { x: 2, y: 4, facing: 'up' };
    frame(16);
    key('KeyW'); // the farmhouse wall
    for (let i = 0; i < 8; i++) frame(100);
    keyUp('KeyW');
    expect(g.player.y).toBeCloseTo(3.4, 1); // stopped with their feet against the wall's tile
    expect(g.player.x).toBe(2);
    frame();
    g.minutes = 20 * 60 - 1; // 1:59 am
    g.player = { x: 8, y: 5, facing: 'right' };
    frame(250); frame(250); frame(250);
    expect(g.dayInWeek).toBe(2);
    expect(view()).toMatchObject({ fromX: g.player.x, fromY: g.player.y, act: null });
  });

  it('plays a pose for each farming action, which holds the farmer until it ends', () => {
    const g = game();
    g.player = { x: 5, y: 5, facing: 'down' };
    tap('KeyE');
    expect(view().act).toMatchObject({ kind: 'till', x: 5, y: 6 });
    frame(100); // mid-swing: E waits
    tap('KeyE');
    expect(view().act?.kind).toBe('till');
    frame(300);
    tap('KeyE');
    expect(view().act?.kind).toBe('plant');
    frame(400);
    const p = g.plots[plotIndex(5, 6)];
    p.crop!.ripe = true;
    const crop = p.crop!.seed.crop;
    tap('KeyE');
    expect(view().act).toMatchObject({ kind: 'harvest', crop }); // noted before the crop was lifted
    frame(100);
    const at = g.player.x;
    key('KeyD'); // mid-pose: the walk waits
    frame(100);
    expect(g.player.x).toBe(at);
    expect(view().act?.kind).toBe('harvest');
    frame(400); // the pose is over
    frame(100);
    expect(g.player.x).toBeGreaterThan(at);
    expect(view().act).toBeNull(); // walking off ends any pose at once
    keyUp('KeyD');
    tap('KeyP'); // a panel opens without a pose
    expect(view().act).toBeNull();
  });

  it('the joystick turns on a small push, walks on a full one, and stops on release', () => {
    const g = game();
    g.player = { x: 5, y: 5, facing: 'down' };
    frame(16);
    steer({ dir: 'right', walk: false, vx: 1, vy: 0 });
    expect(g.player).toMatchObject({ x: 5, facing: 'right' });
    frame(300);
    expect(g.player.x).toBe(5); // a small push only turns
    steer({ dir: 'right', walk: true, vx: 1, vy: 0 });
    for (let i = 0; i < 3; i++) frame(100);
    expect(g.player.x).toBeCloseTo(5 + TUNING.walkSpeed * 0.3, 1); // held: the frame loop keeps walking
    steer({ dir: 'up', walk: true, vx: 0.707, vy: -0.707 }); // a diagonal push walks on the diagonal
    const x = g.player.x, y = g.player.y;
    frame(100);
    expect(g.player.x).toBeGreaterThan(x);
    expect(g.player.y).toBeLessThan(y);
    steer({ dir: 'up', walk: false, vx: 0, vy: -1 }); // eased off: stops walking, keeps facing
    const y2 = g.player.y;
    frame(300);
    expect(g.player.y).toBe(y2);
    expect(g.player.facing).toBe('up');
    steer(null);
    frame(300);
    expect(g.player.y).toBe(y2);
    g.modal = 'help';
    steer({ dir: 'left', walk: true, vx: -1, vy: 0 }); // ignored behind a panel
    expect(g.player.facing).toBe('up');
    steer(null);
    g.modal = null;
  });

  it('the touch buttons act, fertilise, place and un-till; the drawer opens and closes', () => {
    const g = game();
    g.player = { x: 5, y: 5, facing: 'down' };
    click('act');
    expect(g.plots[plotIndex(5, 6)].tilled).toBe(true);
    expect(view().act?.kind).toBe('till'); // the touch button plays the same pose as E
    g.fertiliser = 1;
    frame(400);
    click('fertilise');
    expect(g.fertiliser).toBe(0);
    frame(400);
    click('untill');
    expect(g.plots[plotIndex(5, 6)].tilled).toBe(false);
    g.shed = { scarecrow: 1, bench: 1 }; g.placing = 'scarecrow';
    click('placing', { id: 'bench' });
    expect(g.placing).toBe('bench');
    click('placing', { id: 'lantern' }); // not in the shed
    expect(g.placing).toBe('bench');
    click('place');
    expect(g.fixtures).toEqual([{ id: 'bench', x: 5, y: 6 }]);
    expect(view().act?.kind).toBe('place');
    click('untill'); // lifts it back into the shed
    expect(g.fixtures).toHaveLength(0);
    expect(g.shed.bench).toBe(1);
    expect(view().act?.kind).toBe('lift');
    click('place');
    expect(g.fixtures).toHaveLength(1);
    const app = document.getElementById('app')!;
    click('drawer');
    expect(app.classList.contains('drawer-open')).toBe(true);
    expect(document.querySelector('#hud [data-act="drawer"]')!.getAttribute('aria-expanded')).toBe('true');
    click('help'); // a panel opened from the drawer closes it
    expect(app.classList.contains('drawer-open')).toBe(false);
    click('close');
    g.modal = 'help';
    click('act'); // farm buttons do nothing behind a panel
    click('fertilise'); click('place'); click('untill');
    expect(g.fixtures).toHaveLength(1);
    g.modal = null;
  });

  it('farm keys: select, till, plant, fertilise, place, forecast', () => {
    const g = game();
    moreSeeds(g);
    g.player = { x: 5, y: 5, facing: 'down' };
    tap('Digit3'); expect(g.selected).toBe(2);
    tap('Tab'); expect(g.selected).toBe(3);
    key('Tab', { shiftKey: true }); expect(g.selected).toBe(2);
    tap('KeyE'); frame(400); tap('Space');
    expect(g.plots[plotIndex(5, 6)].crop).not.toBeNull();
    g.fertiliser = 1;
    frame(400);
    tap('KeyF'); expect(g.fertiliser).toBe(0);
    g.player.x = 7;
    frame(400);
    tap('KeyE'); frame(400); tap('KeyU');
    expect(g.plots[plotIndex(7, 6)].tilled).toBe(false);
    g.shed = { scarecrow: 1, bench: 1, lantern: 1 }; g.placing = 'scarecrow';
    tap('KeyT'); expect(g.placing).toBe('lantern'); // the shed keeps the Cart's order, and wraps
    key('KeyT', { shiftKey: true }); key('KeyT', { shiftKey: true }); expect(g.placing).toBe('bench');
    g.player.x = 6;
    tap('KeyR'); expect(g.fixtures).toEqual([{ id: 'bench', x: 6, y: 6 }]);
    g.forecasts = ['longDay', 'longDay'];
    tap('KeyZ'); tap('KeyX');
    expect(g.forecasts).toHaveLength(1);
    key('KeyE', { repeat: true });
    tap('KeyK'); // unbound
    const selected = g.selected;
    g.hand = [];
    tap('Tab');
    expect(g.selected).toBe(selected);
  });

  it('help and pouch open from keys or buttons and close with Escape or Close', () => {
    const g = game();
    tap('KeyH'); expect(g.modal).toBe('help');
    tap('KeyE'); // farm keys ignored behind a modal
    tap('Escape'); expect(g.modal).toBeNull();
    tap('KeyP'); expect(g.modal).toBe('pouch');
    click('close'); expect(g.modal).toBeNull();
    tap('Escape'); expect(g.modal).toBeNull();
    click('help'); expect(g.modal).toBe('help');
    click('pouch'); expect(g.modal).toBe('pouch');
  });

  it('the farmer panel opens from the title page or the farm, changes the look and paints the portrait', () => {
    const g = game();
    tap('KeyH'); tap('KeyC'); expect(g.modal).toBe('help'); // not over another panel
    tap('Escape');
    tap('KeyC'); expect(g.modal).toBe('farmer');
    click('look', { part: 'hat', v: 'cap' });
    expect(document.querySelector('[data-part="hat"][data-v="cap"]')!.getAttribute('aria-pressed')).toBe('true');
    click('look', { part: 'hat', v: 'sombrero' }); // not an option: ignored
    frame();
    expect(view().look?.hat).toBe('cap');
    const shuffle = vi.spyOn(audio, 'play');
    click('randomLook');
    expect(shuffle).toHaveBeenCalledWith('redraw');
    shuffle.mockRestore();
    tap('KeyE'); expect(g.modal).toBe('farmer'); // farm keys ignored
    tap('Enter'); expect(g.modal).toBeNull(); // Enter closes it, as Done does
    click('farmer'); expect(g.modal).toBe('farmer');
    click('close'); expect(g.modal).toBeNull();

    // On the title page, Enter closes the panel and does not begin the run.
    click('newRun');
    const fresh = game();
    expect(fresh.phase).toBe('intro');
    tap('KeyC'); expect(fresh.modal).toBe('farmer');
    tap('Enter'); expect(fresh.modal).toBeNull(); expect(fresh.phase).toBe('intro');
    tap('Enter'); expect(fresh.phase).toBe('farm');

    // Not over the Cart.
    fresh.phase = 'shop';
    tap('KeyC'); click('farmer'); expect(fresh.modal).toBeNull();
  });

  it('clicking seeds, forecasts and empty space', () => {
    const g = game();
    moreSeeds(g);
    click('seed', { i: '4' }); expect(g.selected).toBe(4);
    g.forecasts = ['longDay'];
    click('forecast', { i: '0' }); expect(g.forecasts).toHaveLength(0);
    g.forecasts = ['longDay']; g.modal = 'help';
    click('forecast', { i: '0' }); expect(g.forecasts).toHaveLength(1);
    document.body.click();
  });

  it('compost buttons', () => {
    const g = game();
    g.basket = [{ uid: 55, crop: 'kale', quality: 0 }];
    g.modal = 'compost';
    click('compostSeed', { i: '0' });
    click('compostProduce', { uid: '55' });
    expect(g.fertiliser).toBe(2);
    g.basket = [{ uid: 56, crop: 'kale', quality: 0 }];
    const pouch = g.pouch.length;
    click('saveSeed', { uid: '56' });
    expect(g.pouch).toHaveLength(pouch + 1);
  });

  it('buys a packet from the seed shelf', () => {
    const g = game();
    g.money = 50;
    g.modal = 'ship';
    const pouch = g.pouch.length;
    click('buySeeds', { crop: 'carrot' });
    expect(g.pouch).toHaveLength(pouch + TUNING.packet);
    expect(g.money).toBe(50 - packetPrice('carrot'));
  });

  it('sells by clicking or Enter, and closes with Escape', () => {
    const g = game();
    g.basket = [{ uid: 1, crop: 'kale', quality: 0 }, { uid: 2, crop: 'carrot', quality: 0 }];
    g.player = { x: 6, y: 4, facing: 'up' };
    tap('KeyE');
    expect(g.modal).toBe('ship');
    const money = g.money;
    tap('Enter'); // nothing picked
    expect(g.money).toBe(money);
    click('pick', { uid: '1' });
    click('sellProduce');
    expect(g.money).toBe(money + 2);
    click('pick', { uid: '2' });
    tap('Enter');
    expect(g.money).toBe(money + 5);
    expect(g.basket).toHaveLength(0);
    tap('Escape');
    expect(g.modal).toBeNull();
  });

  it('Sell all asks first, then sells the whole basket on a yes, by button or Enter', () => {
    const g = game();
    const asking = () => !!document.querySelector('.ship [data-act="sellAll"]');
    const stock = () => { g.basket = [{ uid: 1, crop: 'kale', quality: 0 }, { uid: 2, crop: 'carrot', quality: 0 }]; };
    /** Walk up to the bin with a full basket, so the panel is drawn with it. */
    const open = () => { stock(); g.player = { x: 6, y: 4, facing: 'up' }; tap('KeyE'); };
    open();
    const money = g.money;
    click('pick', { uid: '1' }); // a part pick makes no difference: all means all

    click('askSellAll');
    expect(asking()).toBe(true);
    expect(g.basket).toHaveLength(2);
    expect(document.querySelector('.ship .ask')!.textContent).toBe('Sell all 2 for $5?');
    click('sellAll');
    expect(g.basket).toHaveLength(0);
    expect(g.money).toBe(money + 5);
    expect(asking()).toBe(false);

    tap('Escape');
    open();
    click('askSellAll');
    key('Enter', { repeat: true }); // a held key does not answer
    expect(asking()).toBe(true);
    expect(g.basket).toHaveLength(2);
    tap('NumpadEnter');
    expect(g.basket).toHaveLength(0);
    expect(g.money).toBe(money + 10);
  });

  it('Sell all is called off by Keep them, Escape, another click or closing the bin', () => {
    const g = game();
    const asking = () => !!document.querySelector('.ship [data-act="sellAll"]');
    g.basket = [{ uid: 1, crop: 'kale', quality: 0 }];
    g.player = { x: 6, y: 4, facing: 'up' };
    tap('KeyE');
    const money = g.money;
    const ask = () => { click('askSellAll'); expect(asking()).toBe(true); };

    ask(); click('keepAll');
    expect(asking()).toBe(false);
    ask(); tap('Escape');
    expect(asking()).toBe(false);
    expect(g.modal).toBe('ship'); // only the question closes
    ask(); click('pick', { uid: '1' });
    expect(asking()).toBe(false);
    click('sellAll'); // a yes with no question waiting does nothing
    ask();
    document.querySelector('.ship [data-act="sellAll"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
    expect(asking()).toBe(true); // the tail of a double-click is not a yes
    click('close');
    tap('KeyE');
    expect(asking()).toBe(false);
    expect(g.basket).toHaveLength(1);
    expect(g.money).toBe(money);
  });

  it('Enter fills an order the pick matches, rather than selling it; so does its Fill button', () => {
    const g = game();
    g.orders = [
      { kind: 'crop', crop: 'kale', count: 2, minQuality: 0, reward: 16, filled: false },
      { kind: 'crop', crop: 'carrot', count: 1, minQuality: 0, reward: 12, filled: false },
    ];
    g.basket = [{ uid: 1, crop: 'kale', quality: 0 }, { uid: 2, crop: 'kale', quality: 0 }, { uid: 3, crop: 'carrot', quality: 0 }];
    g.modal = 'ship';
    const money = g.money;
    click('pick', { uid: '1' }); click('pick', { uid: '2' });
    tap('Enter');
    expect(g.orders[0].filled).toBe(true);
    expect(g.money).toBe(money + 16);
    expect(document.querySelector('.confetti')).not.toBeNull(); // a filled order showers leaves
    vi.advanceTimersByTime(4000);
    expect(document.querySelector('.confetti')).toBeNull();
    click('pick', { uid: '3' });
    click('fill', { i: '1' });
    expect(g.orders[1].filled).toBe(true);
    expect(g.money).toBe(money + 28);
  });

  it('sorting reorders the cards but not the basket or the picking order', () => {
    const g = game();
    g.basket = [{ uid: 1, crop: 'radish', quality: 0 }, { uid: 2, crop: 'kale', quality: 0 }, { uid: 3, crop: 'kale', quality: 2 }];
    g.player = { x: 6, y: 4, facing: 'up' };
    tap('KeyE');
    const order = () => [...document.querySelectorAll<HTMLElement>('.modal.ship .card.produce')].map(c => c.dataset.uid);
    expect(order()).toEqual(['1', '2', '3']);
    click('pick', { uid: '1' });
    click('sort', { sort: 'crop' });
    expect(order()).toEqual(['3', '2', '1']);
    expect(document.querySelector('.sorts .on')!.textContent).toBe('Crop');
    click('pick', { uid: '3' });
    expect(g.shipSel).toEqual([1, 3]);
    expect(g.basket.map(p => p.uid)).toEqual([1, 2, 3]);
    click('sort', { sort: 'harvest' });
    expect(order()).toEqual(['1', '2', '3']);
  });

  it('sleeps by key and by button', () => {
    const g = game();
    g.modal = 'sleep'; tap('Enter'); expect(g.dayInWeek).toBe(2);
    g.modal = 'sleep'; click('sleep'); expect(g.dayInWeek).toBe(3);
  });

  it('the cart: buy, choose, skip, clear land, stock the shed and leave into the next season', () => {
    const g = game();
    g.week = 3; g.dayInWeek = 5;
    click('sleep');
    expect(g.phase).toBe('shop');

    g.money = 0;
    click('buy', { i: '0' });
    expect(document.querySelector('.flash')!.textContent).toBe('Not enough money.');
    vi.advanceTimersByTime(2000);
    expect(document.querySelector('.flash')).toBeNull();

    g.money = 5000;
    click('buy', { i: '0' }); expect(g.heirlooms).toHaveLength(1);
    expect(document.querySelector('[data-act=sell]')).toBeNull(); // heirlooms are kept
    click('buyHome', { i: '0' }); expect(g.land).toEqual(['west']);
    click('buyHome', { i: '0' }); expect(g.land).toEqual(['west', 'east']);

    g.pack = { kind: 'forecast', forecasts: ['rain'] };
    g.forecasts = ['rain', 'rain'];
    click('choose', { i: '0' });
    expect(document.querySelector('.flash')!.textContent).toMatch(/full/);
    click('skip'); expect(g.pack).toBeNull();
    g.pack = { kind: 'seed', seeds: [{ uid: 4242, crop: 'cabbage', edition: 'none' }] };
    click('choose', { i: '0' }); expect(g.pouch.some(s => s.uid === 4242)).toBe(true);

    click('leave');
    expect(g.phase).toBe('farm');
    expect(g.season).toBe(2);
  });

  it('the cart from the keyboard: number keys buy, Shift buys for the farm, Enter leaves', () => {
    const g = game();
    g.dayInWeek = 5;
    click('sleep');
    expect(g.phase).toBe('shop');
    g.money = 100;
    g.forecasts = [];
    g.shop = [
      { kind: 'heirloom', id: 'luckyClover', cost: 4, sold: false },
      { kind: 'heirloom', id: 'rootCellar', cost: 5, sold: false },
      { kind: 'heirloom', id: 'copperCan', cost: 6, sold: false },
      { kind: 'pack', id: 'forecast', cost: 4, sold: false },
      { kind: 'pack', id: 'seed', cost: 3, sold: false },
    ];
    tap('Digit1');
    expect(g.heirlooms).toEqual(['luckyClover']);
    tap('Digit3');
    expect(g.heirlooms).toEqual(['luckyClover', 'copperCan']);
    tap('Digit9'); // nothing there
    g.money = 1000;
    key('Digit2', { shiftKey: true }); // nothing but land is sold here
    expect(g.shed).toEqual({});
    key('Digit1', { shiftKey: true });
    expect(g.land).toEqual(['west']);
    g.money = 100;
    const money = g.money;
    tap('KeyR'); tap('KeyQ'); // unbound on the cart
    expect(g.money).toBe(money);
    tap('Digit4'); // opens the forecast pack
    expect(g.pack?.kind).toBe('forecast');
    tap('Digit9'); // out of range: the pack stays open
    expect(g.pack).not.toBeNull();
    const id = g.pack!.forecasts![1];
    tap('Digit2');
    expect(g.forecasts).toEqual([id]);
    tap('Digit5'); // the seed packet
    tap('Escape');
    expect(g.pack).toBeNull();
    tap('Enter');
    expect(g.phase).toBe('farm');
    expect(g.week).toBe(2);
  });

  it('a focused button on a panel presses itself; the shortcut for that key stands aside', () => {
    const g = game();
    g.basket = [{ uid: 1, crop: 'kale', quality: 0 }];
    g.modal = 'ship';
    click('pick', { uid: '1' });
    const btn = document.querySelector<HTMLElement>('[data-act=sellProduce]')!;
    btn.focus();
    btn.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true, cancelable: true }));
    expect(g.basket).toHaveLength(1); // jsdom has no native press; the point is the shortcut did not sell
    const space = new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true });
    btn.dispatchEvent(space);
    expect(space.defaultPrevented).toBe(false);
  });

  it('Tab belongs to the seed hand on the farm and to the browser on a panel', () => {
    const farmTab = new KeyboardEvent('keydown', { code: 'Tab', cancelable: true });
    window.dispatchEvent(farmTab);
    expect(farmTab.defaultPrevented).toBe(true);
    tap('KeyH');
    const panelTab = new KeyboardEvent('keydown', { code: 'Tab', cancelable: true });
    window.dispatchEvent(panelTab);
    expect(panelTab.defaultPrevented).toBe(false);
  });

  it('Hard Frost asks first: it acts only on a second press, on the same seed', () => {
    const g = game();
    g.forecasts = ['hardFrost', 'rain'];
    const pouch = g.pouch.length;
    tap('Digit1');
    tap('KeyZ');
    expect(g.pouch).toHaveLength(pouch);
    expect(g.log[g.log.length - 1].text).toMatch(/Press Z again to confirm/);
    tap('Digit2'); // a different seed: the first press no longer counts
    tap('KeyZ');
    expect(g.pouch).toHaveLength(pouch);
    keyUp('ShiftLeft'); key('ShiftLeft'); // modifiers do not call it off
    const doomed = g.hand[g.selected].uid;
    tap('KeyZ');
    expect(g.pouch).toHaveLength(pouch - 1);
    expect(g.pouch.some(s => s.uid === doomed)).toBe(false);

    g.forecasts = ['hardFrost'];
    click('forecast', { i: '0' });
    tap('KeyH'); tap('Escape'); // another key calls it off
    click('forecast', { i: '0' });
    expect(g.forecasts).toHaveLength(1);
    click('seed', { i: '0' }); // so does another click
    click('forecast', { i: '0' });
    expect(g.forecasts).toHaveLength(1);
    click('forecast', { i: '0' });
    expect(g.forecasts).toHaveLength(0);

    g.forecasts = ['hardFrost'];
    g.hand = [];
    tap('KeyZ'); // no seed selected: Hard Frost explains itself and is not armed
    expect(g.forecasts).toHaveLength(1);
  });

  it('M and the button toggle sound; modified or repeated presses do not', () => {
    expect(audio.isMuted()).toBe(false);
    tap('KeyM');
    expect(audio.isMuted()).toBe(true);
    expect(document.querySelector('#right .menu [data-act="mute"]')!.textContent).toContain('off');
    expect(document.querySelector('#hud [data-act="mute"]')!.getAttribute('aria-pressed')).toBe('false');
    key('KeyM', { repeat: true });
    key('KeyM', { ctrlKey: true });
    expect(audio.isMuted()).toBe(true);
    click('mute');
    expect(audio.isMuted()).toBe(false);
  });

  it('plays cues once: a sale rings, a filled order gets its fanfare', () => {
    const play = vi.spyOn(audio, 'play');
    const g = game();
    g.orders = [{ kind: 'crop', crop: 'kale', count: 1, minQuality: 0, reward: 8, filled: false }];
    g.basket = [{ uid: 1, crop: 'kale', quality: 1 }, { uid: 2, crop: 'radish', quality: 0 }];
    g.modal = 'ship';
    click('pick', { uid: '2' });
    click('sellProduce');
    click('pick', { uid: '1' });
    click('fill', { i: '0' });
    expect(play.mock.calls.map(c => c[0])).toEqual(['select', 'sell', 'select', 'order', 'stamp']);
    expect(g.cues).toEqual([]);
    play.mockRestore();
  });

  it('redraws toasts on a timer', () => {
    frame(500);
    frame(500);
    expect(frames).toHaveLength(1);
  });
});
