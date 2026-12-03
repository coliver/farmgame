import './fonts.css';
import './style.css';
import { ambience, play, toggleMusic, toggleMuted } from './audio';
import {
  buy, buyFixture, buyHomestead, buyWork, buySeeds, choosePack, choosePlacing, compostProduce, compostSeed, cyclePlacing, fertilise, fillOrder, fillable, hostFeast, interact,
  leaveFair, leaveShop, newRun, nextStage, onPath, placeFixture, saveSeed, say, selectSeed, sellAll, sellSelected, skipPack,
  clockText, facingTile, inHouse, feastHosted, playerTile, sameRegion, sunUp, tick, walkBy, plotAt, seeAlmanac, sleep, toggleShip, untill, useForecast, walkable, type Dir, type Game,
} from './game';
import { PAGE_IDS, type PageId } from './almanac';
import { CH, CW, SLIDE_MS, draw, type View } from './render';
import { actFor, drawPortrait } from './figure';
import { look, randomLook, replaceLook, setLook, type Part } from './farmer';
import { loadGame, saveGame } from './save';
import { devWanted } from './dev-flag';
import { setSortMode, type SortMode } from './sort';
import { ACT_MS, CROPS, HOLDS, WORK_ORDER, type CropId, type FixtureId } from './data';
import {
  FEAST_KEYS, WORK_KEYS, armFrost, askSellAll, askWork, workAsked, frostArmed, initTips, openBook, pickEntry, renderActionTag, renderAll, renderToasts, sellAllAsked, turnPage, turnTo,
} from './ui';
import type { Steer } from './touch';

const canvas = document.getElementById('cv') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
/** The most pixels the canvas paints each frame: enough for 1920 × 1080 at full sharpness. */
const MAX_PIXELS = 2.2e6;
/**
 * On a desktop the canvas fills the window, at the screen's own density (capped, so a big dense
 * screen doesn't paint millions of pixels a frame), and the view takes its shape. The touch
 * layout keeps one screen's shape, drawn at twice the map's size.
 */
function fitCanvas() {
  let w = CW * 2, h = CH * 2;
  const r = canvas.getBoundingClientRect();
  if (!document.documentElement.classList.contains('touch') && r.width > 0 && r.height > 0) {
    const k = Math.min(Math.min(2, window.devicePixelRatio || 1), Math.sqrt(MAX_PIXELS / (r.width * r.height)));
    w = Math.round(r.width * k); h = Math.round(r.height * k);
  }
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
}
fitCanvas();
if (typeof ResizeObserver === 'function') new ResizeObserver(fitCanvas).observe(document.getElementById('stage')!);
else window.addEventListener('resize', fitCanvas);

const saved = loadGame();
let g: Game = saved ?? newRun();
if (saved?.phase === 'farm') say(g, 'Welcome back. Your farm is as you left it.');
const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const view: View = { fromX: g.player.x, fromY: g.player.y, movedAt: -1e9, strides: 0, act: null, calm };
// Debug hook for automated playtests.
(window as unknown as Record<string, unknown>).__yield = {
  game: () => g, view: () => view, steer: (s: Steer | null) => steer(s), walkable: (x: number, y: number) => walkable(g, x, y),
};

/** Every change to the run passes through here, so this is also where it is saved. */
function refresh() {
  for (const c of g.cues.splice(0)) {
    if (c === 'rain') view.rainAt = performance.now();
    if (c === 'newDay') view.dawnAt = performance.now();
    if (c === 'order' || c === 'fair' || c === 'keepsake' || c === 'feast') celebrate();
    play(c, c === 'step' ? footing() : 1);
  }
  renderAll(g);
  saveGame(g);
}

/** Footsteps crunch higher on the gravel path and the stones, and fall dull on turned soil. */
function footing() {
  const at = playerTile(g);
  if (onPath(g, at.x, at.y)) return 1.35;
  const plot = plotAt(g, at.x, at.y);
  if (plot) return plot.tilled ? 0.75 : 0.9;
  return 1;
}

function begin() {
  g.phase = 'farm';
  say(g, 'Spring, day one. Till the field and plant your seeds.');
  play('open');
}

function openPanel(modal: 'help' | 'pouch' | 'restart' | 'farmer' | 'almanac') {
  g.modal = modal;
  setDrawer(false);
  play('open');
}

function openAlmanac() {
  if (!farming()) return;
  openBook(g);
  openPanel('almanac');
}

/** The farmer panel opens from the title page or the farm, never over the Cart. */
function openFarmer() {
  if (g.phase === 'intro' ? !g.modal : farming()) openPanel('farmer');
}

function closePanel() {
  if (g.modal === 'almanac') seeAlmanac(g); // read: nothing in it is new now
  const store = g.modal === 'store';
  g.modal = null;
  askSellAll(false);
  play(store ? 'shopBell' : 'close'); // out of the store, past its bell again
}

function mute() {
  const off = toggleMuted();
  say(g, off ? 'Sound off.' : 'Sound on.');
  play('select'); // silent when muting
}

function music() {
  say(g, toggleMusic() ? 'Music on.' : 'Music off.');
  play('select');
}

/** A farming action's pose is still playing, and holds the farmer until it ends. */
function busy(now = performance.now()) {
  const a = view.act;
  return !!a && HOLDS.has(a.kind) && now - a.at < ACT_MS[a.kind];
}

/** A farming action: refused while the last one's pose still plays. */
function work(fn: () => void) {
  if (!busy()) after(fn);
}

function after(fn: () => void) {
  const day = g.dayCount;
  // The tile and crop are noted first: a harvest has lifted the crop by the time it is drawn.
  const tile = farming() ? facingTile(g) : null;
  const crop = tile ? plotAt(g, tile.x, tile.y)?.crop?.seed.crop : undefined;
  fn();
  if (g.dayCount !== day) { view.fromX = g.player.x; view.fromY = g.player.y; view.act = null; }
  else if (tile) {
    for (const c of g.cues) {
      const kind = actFor(c);
      if (kind) view.act = { kind, at: performance.now(), x: tile.x, y: tile.y, crop };
    }
  }
  refresh();
}

// ---------------------------------------------------------------- keyboard

const KEY_DIR: Record<string, Dir> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
/** The direction keys held now, in the order they were pressed. */
const held: Dir[] = [];

function pressDir(dir: Dir) {
  if (!held.includes(dir)) held.unshift(dir);
}
function releaseDir(dir: Dir) {
  const i = held.indexOf(dir);
  if (i >= 0) held.splice(i, 1);
}

/** Where the keys or the stick push the farmer: a vector, or null when nothing is held. */
function pushed(): { x: number; y: number } | null {
  if (stick) return { x: stick.vx, y: stick.vy };
  const x = (held.includes('right') ? 1 : 0) - (held.includes('left') ? 1 : 0);
  const y = (held.includes('down') ? 1 : 0) - (held.includes('up') ? 1 : 0);
  return x || y ? { x, y } : null;
}

/** Walked distance since the last footfall, and the stride the legs are in. A stride is 0.8 of a tile. */
const STRIDE = 0.8;
let strideAt = 0;
/** After crossing onto another screen the farmer walks on a little by themselves while the view
 *  slides, so they are fully in it when it stops; the keys are not heard until then. */
let sliding: { until: number; x: number; y: number } | null = null;

/** Walk for `dt` ms: by the keys or stick, or on through a screen change. Moves the walk cycle too. */
function walkFrame(now: number, dt: number) {
  let push = farming() ? pushed() : null;
  if (sliding && now < sliding.until) push = sliding;
  else sliding = null;
  if (!push || busy(now)) { view.walking = false; return; }
  const before = playerTile(g);
  const walked = walkBy(g, push.x, push.y, dt);
  const after = playerTile(g);
  // through the farmhouse door the view cuts, so there is nothing to walk on into
  const door = inHouse(before.x, before.y) !== inHouse(after.x, after.y);
  if (g.cues.length) refresh(); // the door's sound, now, not at the clock's next minute
  view.walking = walked > 1e-6;
  if (!view.walking) return;
  view.act = null; // walking off ends any pose at once
  strideAt += walked / STRIDE;
  view.walkPhase = strideAt % 1;
  const strides = Math.floor(strideAt);
  if (strides !== (view.strides ?? 0)) {
    view.strides = strides;
    view.fromX = g.player.x; view.fromY = g.player.y; view.movedAt = now;
    if (!door) play('step', footing()); // the door is heard instead
  }
  if (!sameRegion(before, after) && !sliding && !door) {
    // the dominant way they were going
    const horizontal = Math.abs(push.x) >= Math.abs(push.y);
    sliding = { until: now + (view.calm ? 120 : SLIDE_MS), x: horizontal ? Math.sign(push.x) : 0, y: horizontal ? 0 : Math.sign(push.y) };
  }
}

const farming = () => g.phase === 'farm' && !g.modal;
const panelOpen = () => g.phase !== 'farm' || !!g.modal;

/**
 * Use a forecast. Hard Frost removes the selected seed for good, so its first press only names
 * the seed it would take; a second press of the same slot, on the same seed, uses it.
 */
function tryForecast(slot: number) {
  const seed = g.hand[g.selected];
  if (g.forecasts[slot] === 'hardFrost' && seed) {
    const armed = frostArmed();
    if (armed?.slot !== slot || armed.uid !== seed.uid) {
      armFrost({ slot, uid: seed.uid });
      say(g, `Hard Frost will remove ${CROPS[seed.crop].name} from your Pouch for good. Press ${slot ? 'X' : 'Z'} again to confirm.`);
      play('select');
      return;
    }
  }
  armFrost(null);
  const id = g.forecasts[slot], before = g.forecasts.length;
  useForecast(g, slot);
  if (id && id !== 'rain' && g.forecasts.length < before) {
    view.weather = { id, at: performance.now() };
    play(id);
  }
}

/** With the book open: B shuts it, the arrows or 1–3 turn its pages. */
function bookKey(e: KeyboardEvent) {
  const dir = KEY_DIR[e.code];
  const digit = /^Digit([1-3])$/.exec(e.code);
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (dir) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyB' || e.code === 'Enter' || e.code === 'NumpadEnter') closePanel();
  else if (dir === 'left' || dir === 'right') { turnPage(dir === 'left' ? -1 : 1); play('select'); }
  else if (digit) { turnTo(PAGE_IDS[Number(digit[1]) - 1]); play('select'); }
  else return;
  refresh();
}

/** A feast from the keyboard, on the same key twice. True if the key was one of theirs. */
function fairFeastKey(e: KeyboardEvent) {
  if (e.repeat || /^(Shift|Control|Alt|Meta)/.test(e.code)) return false;
  const asked = workAsked();
  askWork(null);
  const i = FEAST_KEYS.findIndex(k => e.code === `Key${k}`);
  if (i < 0 || e.ctrlKey || e.metaKey || e.altKey || feastHosted(g)) { if (asked !== null) refresh(); return false; }
  if (asked === i) { const err = hostFeast(g, i); if (err) flash(err); }
  else { askWork(i); play('select'); }
  refresh();
  return true;
}

/** Is there a stage left to buy in Cart place `i`? */
const nextWork = (i: number) => !!WORK_ORDER[i] && !!nextStage(g, WORK_ORDER[i]);

/** The Traveling Cart and its packs: number keys pick, as the seed hand does on the farm. With
 *  Shift, they buy from the homestead stock. */
function cartKey(e: KeyboardEvent) {
  if (e.repeat || /^(Shift|Control|Alt|Meta)/.test(e.code)) return;
  const asked = workAsked();
  askWork(null); // any other key calls off a work waiting for its second press
  const work = WORK_KEYS.findIndex(k => e.code === `Key${k}`);
  if (work >= 0 && !g.pack && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (asked === work) { const err = buyWork(g, work); if (err) flash(err); }
    else if (nextWork(work)) { askWork(work); play('select'); }
    refresh();
    return;
  }
  if (asked !== null) refresh();
  const digit = /^Digit([1-9])$/.exec(e.code);
  const i = digit ? Number(digit[1]) - 1 : -1;
  if (i < 0) return;
  if (g.pack) { const err = choosePack(g, i); if (err) flash(err); refresh(); return; }
  const err = e.shiftKey ? buyHomestead(g, i) : buy(g, i);
  if (err) flash(err);
  refresh();
}

window.addEventListener('keydown', e => {
  const dir = KEY_DIR[e.code];
  const confirmKey = e.code === 'Enter' || e.code === 'NumpadEnter';
  // On a panel, a button reached with Tab presses itself with Enter or Space; the shortcut
  // for the same key must not fire as well.
  if (panelOpen() && (confirmKey || e.code === 'Space') && e.target instanceof Element && e.target.closest('button')) return;
  if (dir && farming()) e.preventDefault();
  if (e.code === 'Space' || (e.code === 'Tab' && farming())) e.preventDefault();

  if (e.code === 'Escape') {
    if (g.modal === 'ship' && sellAllAsked()) { askSellAll(false); play('close'); refresh(); } // the bin stays open
    else if (g.modal) { closePanel(); refresh(); }
    else if (g.phase === 'shop' && g.pack) { skipPack(g); play('close'); refresh(); }
    return;
  }
  if (e.code === 'KeyN') {
    if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { music(); refresh(); }
    return;
  }
  if (e.code === 'KeyM') {
    if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { mute(); refresh(); }
    return;
  }
  if (g.modal === 'farmer') {
    if (confirmKey) { closePanel(); refresh(); }
    return;
  }
  if (g.modal === 'almanac') { bookKey(e); return; }
  if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && (g.phase === 'intro' || farming())) {
    openFarmer(); refresh();
    return;
  }
  if (confirmKey) {
    if (g.phase === 'intro') { begin(); refresh(); }
    else if (g.phase === 'fair') { askWork(null); leaveFair(g); refresh(); }
    else if (g.phase === 'shop' && !g.pack) { askWork(null); after(() => leaveShop(g)); }
    else if (g.modal === 'sleep') after(() => sleep(g));
    else if (g.modal === 'ship') { binConfirm(e.repeat); refresh(); }
    return;
  }
  if (g.phase === 'shop') { cartKey(e); return; }
  if (g.phase === 'fair') {
    if (fairFeastKey(e)) return;
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit && !e.repeat && g.pack) { choosePack(g, Number(digit[1]) - 1); refresh(); }
    return;
  }
  if (!farming()) return;
  // Any other key on the farm calls off a Hard Frost waiting for its second press.
  if (e.code !== 'KeyZ' && e.code !== 'KeyX' && !/^(Shift|Control|Alt|Meta)/.test(e.code)) armFrost(null);

  if (dir) {
    pressDir(dir);
    return;
  }
  if (e.repeat) return;
  switch (e.code) {
    case 'KeyE': case 'Space': work(() => interact(g)); break;
    case 'KeyF': work(() => fertilise(g)); break;
    case 'KeyR': after(() => placeFixture(g)); break;
    case 'KeyU': work(() => untill(g)); break;
    case 'KeyT': cyclePlacing(g, e.shiftKey ? -1 : 1); refresh(); break;
    case 'KeyZ': after(() => tryForecast(0)); break;
    case 'KeyX': after(() => tryForecast(1)); break;
    case 'KeyH': openPanel('help'); refresh(); break;
    case 'KeyP': openPanel('pouch'); refresh(); break;
    case 'KeyB': if (!e.ctrlKey && !e.metaKey && !e.altKey) { openAlmanac(); refresh(); } break;
    case 'Tab': if (g.hand.length) { selectSeed(g, (g.selected + (e.shiftKey ? -1 : 1) + g.hand.length) % g.hand.length); refresh(); } break;
    default:
      if (/^Digit[1-9]$/.test(e.code)) { selectSeed(g, Number(e.code.slice(5)) - 1); refresh(); }
  }
});
window.addEventListener('keyup', e => {
  const dir = KEY_DIR[e.code];
  if (dir) releaseDir(dir);
});
window.addEventListener('blur', () => { held.length = 0; stick = null; });

// ---------------------------------------------------------------- touch

/** The joystick's push, if it is far enough to walk. */
let stick: Steer | null = null;

/** The joystick moved. A small push turns the farmer; a full push walks, as held keys do. */
function steer(s: Steer | null) {
  if (s && !farming()) return;
  if (s) armFrost(null);
  stick = s?.walk ? s : null;
  if (s && !s.walk && g.player.facing !== s.dir) { g.player.facing = s.dir; refresh(); }
}

/** The side panels fold into a drawer on touch screens; this opens and closes it. */
function setDrawer(open: boolean) {
  document.getElementById('app')!.classList.toggle('drawer-open', open);
  document.querySelector('#hud [data-act="drawer"]')?.setAttribute('aria-expanded', String(open));
}

// Phones and tablets get the joystick and the touch layout. The library loads only for them.
const coarse = window.matchMedia?.('(pointer: coarse)');
let stickReady = false;
function useTouch() {
  const on = !!coarse?.matches;
  document.documentElement.classList.toggle('touch', on);
  fitCanvas();
  if (!on || stickReady) return;
  stickReady = true;
  import('./touch').then(t => t.attachStick(document.getElementById('stick-zone')!, steer));
}
useTouch();
coarse?.addEventListener?.('change', useTouch);

// ---------------------------------------------------------------- clicks

/**
 * Enter at the bin: say yes to a waiting Sell all. Otherwise fill the first order the picked
 * produce fills, since orders pay more; else sell it.
 */
function binConfirm(repeat: boolean) {
  if (sellAllAsked()) {
    if (!repeat) { askSellAll(false); sellAll(g); } // a held key must not answer for the player
    return;
  }
  const ready = fillable(g);
  if (ready.length) fillOrder(g, ready[0]);
  else sellSelected(g);
}

document.addEventListener('click', e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el) return;
  const i = Number(el.dataset.i);
  const uid = Number(el.dataset.uid);
  if (el.dataset.act !== 'forecast') armFrost(null);
  const asked = sellAllAsked();
  askSellAll(false); // any other click calls off a waiting Sell all
  askWork(null);
  switch (el.dataset.act) {
    case 'begin': begin(); break;
    case 'act': if (farming()) work(() => interact(g)); return;
    case 'fertilise': if (farming()) work(() => fertilise(g)); return;
    case 'place': if (farming()) after(() => placeFixture(g)); return;
    case 'untill': if (farming()) work(() => untill(g)); return;
    case 'drawer': setDrawer(!document.getElementById('app')!.classList.contains('drawer-open')); return;
    case 'seed': selectSeed(g, i); break;
    case 'forecast': if (farming()) after(() => tryForecast(i)); return;
    case 'pick': toggleShip(g, uid); break;
    case 'sellProduce': sellSelected(g); break;
    case 'askSellAll': askSellAll(true); play('select'); break;
    // The second click of a double-click must not answer the question the first one asked.
    case 'sellAll': if (e.detail > 1) askSellAll(asked); else if (asked) sellAll(g); break;
    case 'keepAll': play('close'); break;
    case 'fill': fillOrder(g, i); break;
    case 'close': closePanel(); break;
    case 'sleep': after(() => sleep(g)); return;
    case 'compostSeed': compostSeed(g, i); break;
    case 'compostProduce': compostProduce(g, uid); break;
    case 'saveSeed': saveSeed(g, uid); break;
    case 'buySeeds': buySeeds(g, el.dataset.crop as CropId); break;
    case 'help': openPanel('help'); break;
    case 'pouch': openPanel('pouch'); break;
    case 'almanac': openAlmanac(); break;
    case 'page': turnTo(el.dataset.v as PageId); play('select'); break;
    case 'entry': pickEntry(el.dataset.id!); break;
    case 'mute': mute(); break;
    case 'music': music(); break;
    case 'sort': setSortMode(el.dataset.sort as SortMode); play('select'); break;
    case 'restart': openPanel('restart'); break;
    case 'farmer': openFarmer(); break;
    case 'look': if (setLook(el.dataset.part as Part, el.dataset.v ?? '')) play('select'); break;
    case 'randomLook': replaceLook(randomLook()); play('redraw'); break;
    case 'buy': { const err = buy(g, i); if (err) flash(err); break; }
    case 'buyFixture': { const err = buyFixture(g, el.dataset.id as FixtureId); if (err) flash(err); break; }
    case 'buyHome': { const err = buyHomestead(g, i); if (err) flash(err); break; }
    case 'feast': { const err = hostFeast(g, i); if (err) flash(err); break; }
    case 'buyWork': { const err = buyWork(g, i); if (err) flash(err); break; }
    case 'placing': choosePlacing(g, el.dataset.id as FixtureId); break;
    case 'choose': { const err = choosePack(g, i); if (err) flash(err); break; }
    case 'skip': skipPack(g); play('close'); break;
    case 'leave': after(() => leaveShop(g)); return;
    case 'leaveFair': leaveFair(g); break;
    case 'newRun': startNewRun(); break;
  }
  refresh();
});

function startNewRun() {
  g = newRun(); play('open');
  view.fromX = g.player.x; view.fromY = g.player.y; view.act = null;
}

/** An order is filled: a shower of leaves and petals falls across the screen. */
function celebrate() {
  if (calm) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#c08a2e', '#9c3b2a', '#7d8f5a', '#e9a6a0', '#ffd36b', '#34466b'];
  for (let i = 0; i < 36; i++) {
    const leaf = document.createElement('i');
    leaf.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % colors.length]};` +
      `animation-delay:${Math.random() * 0.6}s;animation-duration:${1.6 + Math.random() * 1.2}s;--sway:${(Math.random() - 0.5) * 160}px;--spin:${(Math.random() - 0.5) * 1080}deg`;
    box.appendChild(leaf);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3200);
}

function flash(text: string) {
  const el = document.createElement('div');
  el.className = 'flash';
  el.textContent = text;
  document.body.appendChild(el); // outside #overlay, which re-renders after every click
  setTimeout(() => el.remove(), 1800);
}

// ---------------------------------------------------------------- loop

let lastToast = 0, lastFrame = 0;
function frame(now: number) {
  // the clock: a long gap (a hidden tab, a stall) counts as a moment, not as lost time
  const dt = lastFrame ? Math.min(250, now - lastFrame) : 0;
  lastFrame = now;
  const day = g.dayCount, shown = clockText(g);
  tick(g, dt);
  if (g.dayCount !== day) { view.fromX = g.player.x; view.fromY = g.player.y; view.act = null; }
  if (g.dayCount !== day || clockText(g) !== shown) refresh();
  walkFrame(now, dt);
  view.look = look();
  draw(ctx, g, view, now);
  if (view.walking) renderActionTag(g); // the view moves with the farmer, so the tag keeps to its tile
  const portrait = g.modal === 'farmer' ? document.getElementById('farmer-preview') as HTMLCanvasElement | null : null;
  if (portrait) drawPortrait(portrait, view.look, now, calm);
  ambience({ active: farming(), day: sunUp(g), season: (g.season - 1) % 4 });
  if (now - lastToast > 200) { renderToasts(g); lastToast = now; }
  requestAnimationFrame(frame);
}

// The dev menu is for testing: it loads only when asked for with ?dev in the address.
if (devWanted()) import('./dev').then(d => d.mountDevMenu({ game: () => g, refresh }));

initTips();
refresh();
document.fonts?.ready.then(() => refresh());
requestAnimationFrame(frame);
