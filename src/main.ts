import './fonts.css';
import './style.css';
import { ambience, play, toggleMusic, toggleMuted } from './audio';
import {
  buy, choosePack, compostProduce, compostSeed, continueFromVictory, fertilise, interact,
  leaveShop, move, newRun, placeFixture, reroll, say, selectSeed, sellCharm, ship, skipPack,
  dayLength, facingTile, plotAt, tileAt, sleep, toggleShip, untill, useForecast, walkable, type Dir, type Game,
} from './game';
import { CH, CW, actFor, draw, drawPortrait, type View } from './render';
import { look, randomLook, replaceLook, setLook, type Part } from './farmer';
import { loadGame, saveGame } from './save';
import { setSortMode, type SortMode } from './sort';
import { CROPS } from './data';
import {
  animating, armFrost, armSell, armedSell, clearAnim, frostArmed, initTips, playScore, renderAll, renderToasts, skipScore,
} from './ui';
import type { ScoreResult } from './scoring';
import type { Steer } from './touch';

const canvas = document.getElementById('cv') as HTMLCanvasElement;
/** Draw at twice the map's size so the canvas stays sharp when scaled up or on dense screens. */
const SCALE = 2;
canvas.width = CW * SCALE; canvas.height = CH * SCALE;
const ctx = canvas.getContext('2d')!;

const saved = loadGame();
let g: Game = saved ?? newRun();
if (saved?.phase === 'farm') say(g, 'Welcome back. Your farm is as you left it.');
const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const view: View = { px: 0, py: 0, fromX: g.player.x, fromY: g.player.y, movedAt: 0, strides: 0, act: null, calm };
// Debug hook for automated playtests.
(window as unknown as Record<string, unknown>).__yield = {
  game: () => g, view: () => view, steer: (s: Steer | null) => steer(s), walkable: (x: number, y: number) => walkable(g, x, y),
};

/** Every change to the run passes through here, so this is also where it is saved. */
function refresh() {
  for (const c of g.cues.splice(0)) {
    if (c === 'rain') view.rainAt = performance.now();
    if (c === 'newDay') view.dawnAt = performance.now();
    if (c === 'crows') view.crowsAt = performance.now();
    if (c === 'victory') celebrate();
    play(c, c === 'step' ? footing() : 1);
  }
  renderAll(g);
  saveGame(g);
}

/** Footsteps crunch higher on the gravel path, and fall dull on turned soil. */
function footing() {
  const t = tileAt(g.player.x, g.player.y);
  if (t === 'path') return 1.35;
  if (t === 'field') return plotAt(g, g.player.x, g.player.y)?.tilled ? 0.75 : 0.9;
  return 1;
}

function begin() {
  g.phase = 'farm';
  say(g, 'Spring, day one. Till the field and plant your seeds.');
  play('open');
}

function openPanel(modal: 'help' | 'pouch' | 'restart' | 'farmer') {
  g.modal = modal;
  setDrawer(false);
  play('open');
}

/** The farmer panel opens from the title page or the farm, never over the Cart or an end screen. */
function openFarmer() {
  if (g.phase === 'intro' ? !g.modal : farming()) openPanel('farmer');
}

function closePanel() {
  g.modal = null;
  clearAnim();
  play('close');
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
const held: Dir[] = [];
let lastStep = 0;
const STEP_MS = 135;

/** A direction pressed. A new direction only turns, so you can face a plot without stepping onto
 *  it; while the direction stays held, the frame loop walks. */
function pressDir(dir: Dir) {
  if (held.includes(dir)) return;
  held.unshift(dir);
  const now = performance.now();
  if (g.player.facing !== dir) { g.player.facing = dir; lastStep = now + 60; refresh(); }
  else tryStep(dir, now);
}
function releaseDir(dir: Dir) {
  const i = held.indexOf(dir);
  if (i >= 0) held.splice(i, 1);
}

function tryStep(dir: Dir, now: number) {
  const fx = g.player.x, fy = g.player.y, day = g.dayCount;
  const moved = move(g, dir);
  if (moved && g.dayCount === day) {
    view.fromX = fx; view.fromY = fy; view.movedAt = now;
    view.strides = (view.strides ?? 0) + 1;
    view.act = null; // walking off ends any pose at once
  }
  else { view.fromX = g.player.x; view.fromY = g.player.y; }
  lastStep = now;
  refresh();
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

/** A charm sells on its second press, so one stray click or key cannot throw it away. */
function trySell(i: number) {
  if (!g.charms[i]) return;
  if (armedSell() === i) { sellCharm(g, i); armSell(-1); }
  else { armSell(i); play('select'); }
}

/** The Traveling Cart and its packs: number keys pick, as the seed hand does on the farm. */
function cartKey(e: KeyboardEvent) {
  if (e.repeat) return;
  const digit = /^Digit([1-9])$/.exec(e.code);
  const i = digit ? Number(digit[1]) - 1 : -1;
  if (g.pack) {
    if (i >= 0) { const err = choosePack(g, i); if (err) flash(err); refresh(); }
    return;
  }
  if (i >= 0 && e.shiftKey) trySell(i);
  else if (i >= 0) { armSell(-1); const err = buy(g, i); if (err) flash(err); }
  else if (e.code === 'KeyR') { armSell(-1); reroll(g); }
  else return;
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
    if (g.modal && !animating()) { closePanel(); refresh(); }
    else if (g.phase === 'shop' && g.pack) { skipPack(g); play('close'); refresh(); }
    else if (g.phase === 'shop' && armedSell() >= 0) { armSell(-1); refresh(); }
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
  if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && (g.phase === 'intro' || farming())) {
    openFarmer(); refresh();
    return;
  }
  if (confirmKey) {
    if (g.phase === 'intro') { begin(); refresh(); }
    else if (g.phase === 'victory') { continueFromVictory(g); refresh(); }
    else if (g.phase === 'gameover') { startNewRun(); refresh(); }
    else if (g.phase === 'shop' && !g.pack) { armSell(-1); after(() => leaveShop(g)); }
    else if (g.modal === 'sleep') after(() => sleep(g));
    else if (g.modal === 'ship') { if (animating()) skipScore(); else doShip(); }
    return;
  }
  if (e.code === 'Space' && g.modal === 'ship' && animating()) { skipScore(); return; }
  if (g.phase === 'shop') { cartKey(e); return; }
  if (!farming()) return;
  // Any other key on the farm calls off a Hard Frost waiting for its second press.
  if (e.code !== 'KeyZ' && e.code !== 'KeyX' && !/^(Shift|Control|Alt|Meta)/.test(e.code)) armFrost(null);

  if (dir) {
    if (!e.repeat) pressDir(dir);
    return;
  }
  if (e.repeat) return;
  switch (e.code) {
    case 'KeyE': case 'Space': after(() => interact(g)); break;
    case 'KeyF': after(() => fertilise(g)); break;
    case 'KeyR': after(() => placeFixture(g)); break;
    case 'KeyU': after(() => untill(g)); break;
    case 'KeyZ': after(() => tryForecast(0)); break;
    case 'KeyX': after(() => tryForecast(1)); break;
    case 'KeyH': openPanel('help'); refresh(); break;
    case 'KeyP': openPanel('pouch'); refresh(); break;
    case 'Tab': if (g.hand.length) { selectSeed(g, (g.selected + (e.shiftKey ? -1 : 1) + g.hand.length) % g.hand.length); refresh(); } break;
    default:
      if (/^Digit[1-9]$/.test(e.code)) { selectSeed(g, Number(e.code.slice(5)) - 1); refresh(); }
  }
});
window.addEventListener('keyup', e => {
  const dir = KEY_DIR[e.code];
  if (dir) releaseDir(dir);
});
window.addEventListener('blur', () => { held.length = 0; stickDir = null; });

// ---------------------------------------------------------------- touch

/** The direction the joystick is walking in, if it is pushed far enough to walk. */
let stickDir: Dir | null = null;

/** The joystick moved. A small push turns the farmer; a full push walks, as a held key does. */
function steer(s: Steer | null) {
  if (s && !farming()) return;
  if (s) armFrost(null);
  const walk = s?.walk ? s.dir : null;
  if (walk !== stickDir) {
    if (stickDir) releaseDir(stickDir);
    stickDir = walk;
    if (walk) { pressDir(walk); return; }
  }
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
  if (!on || stickReady) return;
  stickReady = true;
  import('./touch').then(t => t.attachStick(document.getElementById('stick-zone')!, steer));
}
useTouch();
coarse?.addEventListener?.('change', useTouch);

// ---------------------------------------------------------------- clicks

/** Each counted line climbs a semitone; the total lands with a chord, and a fanfare if it met the quota. */
function scoreSound(run: Game, res: ScoreResult, step: number) {
  if (step > res.lines.length) {
    play(res.total > 0 ? 'total' : 'deny');
    if (run.weekCleared) { play('quotaMet'); celebrate(); }
    return;
  }
  const line = res.lines[step - 1], prev = res.lines[step - 2];
  play(prev && line.quality !== prev.quality ? 'mult' : 'chip', 2 ** (Math.min(step - 1, 24) / 12));
}

function doShip() {
  if (animating()) return;
  const run = g;
  const res = ship(run);
  const endRun = () => {
    if (g !== run) return; // a new run started while the score was on screen
    g.modal = null; g.phase = 'gameover'; clearAnim(); play('gameOver'); refresh();
  };
  if (res) playScore(res, refresh, run.doomed ? endRun : undefined, step => scoreSound(run, res, step));
  refresh();
}

document.addEventListener('click', e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  // A click anywhere on the bin while the score is counting jumps to the total.
  if (!el) { if (animating() && (e.target as HTMLElement).closest('.modal.ship')) skipScore(); return; }
  const i = Number(el.dataset.i);
  const uid = Number(el.dataset.uid);
  if (el.dataset.act !== 'sell') armSell(-1);
  if (el.dataset.act !== 'forecast') armFrost(null);
  switch (el.dataset.act) {
    case 'begin': begin(); break;
    case 'act': if (farming()) after(() => interact(g)); return;
    case 'fertilise': if (farming()) after(() => fertilise(g)); return;
    case 'place': if (farming()) after(() => placeFixture(g)); return;
    case 'untill': if (farming()) after(() => untill(g)); return;
    case 'drawer': setDrawer(!document.getElementById('app')!.classList.contains('drawer-open')); return;
    case 'seed': selectSeed(g, i); break;
    case 'forecast': if (farming()) after(() => tryForecast(i)); return;
    case 'pick': if (!animating()) { clearAnim(); g.lastResult = null; toggleShip(g, uid); } break;
    case 'ship': doShip(); return;
    case 'skipScore': skipScore(); return;
    case 'close': if (!animating()) closePanel(); break;
    case 'sleep': after(() => sleep(g)); return;
    case 'compostSeed': compostSeed(g, i); break;
    case 'compostProduce': compostProduce(g, uid); break;
    case 'help': openPanel('help'); break;
    case 'pouch': openPanel('pouch'); break;
    case 'mute': mute(); break;
    case 'music': music(); break;
    case 'sort': setSortMode(el.dataset.sort as SortMode); play('select'); break;
    case 'restart': openPanel('restart'); break;
    case 'farmer': openFarmer(); break;
    case 'look': if (setLook(el.dataset.part as Part, el.dataset.v ?? '')) play('select'); break;
    case 'randomLook': replaceLook(randomLook()); play('reroll'); break;
    case 'buy': { const err = buy(g, i); if (err) flash(err); break; }
    case 'choose': { const err = choosePack(g, i); if (err) flash(err); break; }
    case 'skip': skipPack(g); play('close'); break;
    case 'reroll': reroll(g); break;
    case 'sell': trySell(i); break;
    case 'leave': after(() => leaveShop(g)); return;
    case 'continue': continueFromVictory(g); break;
    case 'newRun': startNewRun(); break;
  }
  refresh();
});

function startNewRun() {
  g = newRun(); clearAnim(); play('open');
  view.fromX = g.player.x; view.fromY = g.player.y; view.act = null;
}

/** The week's quota is met: a shower of leaves and petals falls across the screen. */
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

let lastToast = 0;
function frame(now: number) {
  if (farming() && held.length && now - lastStep >= STEP_MS) tryStep(held[0], now);
  view.look = look();
  draw(ctx, g, view, now, SCALE);
  const portrait = g.modal === 'farmer' ? document.getElementById('farmer-preview') as HTMLCanvasElement | null : null;
  if (portrait) drawPortrait(portrait, view.look, now, calm);
  ambience({ active: farming(), day: g.minutes / dayLength(g), season: (g.season - 1) % 4 });
  if (now - lastToast > 200) { renderToasts(g); lastToast = now; }
  requestAnimationFrame(frame);
}

initTips();
refresh();
document.fonts?.ready.then(() => refresh());
requestAnimationFrame(frame);
