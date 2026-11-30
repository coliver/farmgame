// DOM panels and overlays. Pure view: reads Game, writes HTML with data-act hooks.
import {
  CHARMS, CROPS, EDITION_TEXT, FIXTURES, FORECASTS, OMENS, PATTERNS, PATTERN_ORDER,
  QUALITY_NAME, SEASON_NAMES, TUNING, quotaFor, type CharmId, type CropId, type ForecastId,
} from './data';
import { isMusicOn, isMuted } from './audio';
import { PART_ORDER, PARTS, look, type Part } from './farmer';
import { PORTRAIT_H, PORTRAIT_W, cropIcon } from './render';
import { SORTS, sortMode, sortProduce, type SortMode } from './sort';
import {
  H, W, basketSize, clockText, dayLength, facingTile, interestCap, isOmenWeek, omenActive,
  plotAt, previewAction, shipPreview, weekDays, type Game, type Seed,
} from './game';
import { patternBase, type Produce, type ScoreResult } from './scoring';

const $ = (id: string) => document.getElementById(id)!;
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const roman = (n: number) => ROMAN[n] ?? String(n);
const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString() : n.toFixed(1));
const stars = (q: number) => ['', '★', '★★', '★★★'][q];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** The hover card's content: a name, what it does, and optionally the key that uses it. */
const tip = (title: string, text: string, key?: string) =>
  `data-tip-title="${esc(title)}" data-tip="${esc(text)}"${key ? ` data-tip-key="${esc(key)}"` : ''}`;

/** Each family has a colour, drawn as a band along the foot of a card, so it reads without a word. */
const FAMILY_COLOR: Record<string, string> = { Root: '#a8743a', Greens: '#5f7d3f', Fruit: '#b0473a', Field: '#c9a040' };
/** Growing days as dots, so a quick crop and a slow one look different at a glance. */
const dayPips = (n: number) => `<span class="pips" aria-hidden="true">${'<i></i>'.repeat(n)}</span>`;

/** Line icons for the HUD's small buttons, drawn in the current text colour. */
const ICONS = {
  help: '<circle cx="10" cy="10" r="7.5"/><path d="M7.6 7.8a2.5 2.5 0 1 1 3.3 2.4c-.6.3-.9.7-.9 1.4v.5"/><circle cx="10" cy="14.4" r=".5" class="fill"/>',
  farmer: '<path d="M3.5 8.2h13M6.4 8.2c0-2.7 1.5-4.6 3.6-4.6s3.6 1.9 3.6 4.6"/><circle cx="10" cy="10.8" r="2.5"/><path d="M4.6 18c.6-2.9 2.8-4.5 5.4-4.5s4.8 1.6 5.4 4.5"/>',
  sound: '<path d="M3 8h3l4-3.5v11L6 12H3z"/><path d="M13 7.6a3.4 3.4 0 0 1 0 4.8M15.2 5.4a6.5 6.5 0 0 1 0 9.2"/>',
  soundOff: '<path d="M3 8h3l4-3.5v11L6 12H3z"/><path d="M13.5 8l4 4M17.5 8l-4 4"/>',
  music: '<path d="M7.5 14.5V4.8l8-1.6v9.6"/><circle cx="5.6" cy="14.6" r="1.9"/><circle cx="13.6" cy="12.8" r="1.9"/>',
  musicOff: '<path d="M7.5 14.5V4.8l8-1.6v9.6"/><circle cx="5.6" cy="14.6" r="1.9"/><circle cx="13.6" cy="12.8" r="1.9"/><path d="M3 3l14 14"/>',
};
const icon = (k: keyof typeof ICONS) => `<svg viewBox="0 0 20 20" aria-hidden="true">${ICONS[k]}</svg>`;

// ---------------------------------------------------------------- score animation

interface Anim {
  res: ScoreResult; step: number; timer: number;
  rerender: () => void; onDone?: () => void; onStep?: (step: number) => void;
}
let anim: Anim | null = null;

/**
 * Milliseconds before line `step` is counted. The first lines are slow enough to follow, then the
 * count speeds up, so a long shipment builds instead of dragging. The total waits a beat.
 */
export function stepDelay(step: number, lines: number) {
  if (step > lines) return 320;
  return Math.max(80, Math.round(240 * 0.88 ** (step - 1)));
}

/** `onStep` hears each line as it is counted (1..n), then once more (n + 1) when the total lands. */
export function playScore(res: ScoreResult, rerender: () => void, onDone?: () => void, onStep?: (step: number) => void) {
  if (anim) clearTimeout(anim.timer);
  const a: Anim = { res, step: 0, timer: 0, rerender, onDone, onStep };
  anim = a;
  const next = () => {
    a.step++;
    onStep?.(a.step);
    if (a.step > res.lines.length) land(a);
    else a.timer = window.setTimeout(next, stepDelay(a.step + 1, res.lines.length));
    rerender();
  };
  a.timer = window.setTimeout(next, stepDelay(1, res.lines.length));
}
function land(a: Anim) {
  a.step = a.res.lines.length + 1;
  if (a.onDone) setTimeout(a.onDone, 1400);
}
/** Jump to the total. The skipped lines make no sound; the total sounds as usual. */
export function skipScore() {
  const a = anim;
  if (!a || a.step > a.res.lines.length) return;
  clearTimeout(a.timer);
  land(a);
  a.onStep?.(a.step);
  a.rerender();
}
export const animating = () => !!anim && anim.step <= anim.res.lines.length;
export function clearAnim() { if (anim) clearTimeout(anim.timer); anim = null; }

// ---------------------------------------------------------------- cards

/**
 * A card is a real button when it does something, so it can be reached and pressed from the
 * keyboard; otherwise a plain box. Its parts are spans, the only content a button may hold.
 */
function card(cls: string, attrs: string, inner: string, act?: string, data = '') {
  return act
    ? `<button type="button" class="card ${cls}" data-act="${act}" ${data} ${attrs}>${inner}</button>`
    : `<div class="card ${cls}" ${attrs}>${inner}</div>`;
}
/** The card's picture: the ripe crop where it can be drawn, else a plain coloured orb. */
const orb = (id: CropId) => {
  const url = cropIcon(id);
  return url ? `<span class="orb art" style="background-image:url(${url})"></span>` : '<span class="orb"></span>';
};
const keyBadge = (k?: string | number) => (k === undefined || k === '' ? '' : `<span class="key">${k}</span>`);

/** Seeds already shown in the hand: a newly drawn one is dealt in, the rest sit still. */
const dealt = new Set<number>();
let dealing = 0;

function seedCard(s: Seed, i: number, opts: { selected?: boolean; act?: string; price?: string; mini?: boolean; key?: string | number } = {}) {
  const c = CROPS[s.crop];
  if (i === 0) dealing = 0;
  const deal = opts.act === 'seed' && !dealt.has(s.uid);
  if (deal) dealt.add(s.uid);
  const about = `${c.family} family. Ripe in ${c.days} day${c.days > 1 ? 's' : ''}${c.regrow ? `, then regrows every ${c.regrow}` : ''}. Yield ${c.yield}.${s.edition !== 'none' ? ' ' + EDITION_TEXT[s.edition] : ''}`;
  const key = opts.key ?? (opts.act === 'seed' && i < 9 ? i + 1 : undefined);
  return card(`seed ed-${s.edition} ${opts.selected ? 'sel' : ''} ${opts.mini ? 'mini' : ''}${deal ? ' deal' : ''}`,
    `style="--c:${c.color};--fam:${FAMILY_COLOR[c.family]}${deal ? `;--d:${dealing++}` : ''}" ${tip(c.name, about)} ${opts.act === 'seed' ? `aria-pressed="${!!opts.selected}"` : ''}`, `
    ${orb(c.id)}
    <span class="name ${c.name.length > 8 ? 'long' : ''}">${c.name}</span>
    <span class="meta">${dayPips(c.days)}${c.regrow ? '<span class="regrow" aria-hidden="true">↻</span>' : ''}<span class="yv">${c.yield}</span></span>
    <span class="fam">${c.family}</span>
    <span class="sr-only">${about}</span>
    ${s.edition !== 'none' ? `<span class="ed">${s.edition}</span>` : ''}
    ${keyBadge(key)}
    ${opts.price ? `<span class="price">${opts.price}</span>` : ''}`, opts.act, `data-i="${i}"`);
}

function produceCard(p: Produce, opts: { order?: number; act?: string; scoring?: boolean; dim?: boolean; extra?: string } = {}) {
  const c = CROPS[p.crop];
  return card(`produce q${p.quality} ${opts.order ? 'sel' : ''} ${opts.scoring ? 'scoring' : ''} ${opts.dim ? 'dim' : ''} ${opts.extra ?? ''}`,
    `style="--c:${c.color};--fam:${FAMILY_COLOR[c.family]}" ${tip(c.name, `${QUALITY_NAME[p.quality]} quality. ${c.family} family. Yield ${c.yield}.`)} data-uid="${p.uid}"
     ${opts.act === 'pick' ? `aria-pressed="${!!opts.order}"` : ''}`, `
    ${orb(c.id)}
    <span class="name ${c.name.length > 8 ? 'long' : ''}">${c.name}</span>
    <span class="stars">${stars(p.quality) || '&nbsp;'}</span>
    <span class="meta"><span class="yv">${c.yield}</span></span>
    <span class="sr-only">${c.family}</span>
    ${keyBadge(opts.order || undefined)}`, opts.act);
}

function charmCard(id: CharmId, i: number, opts: { act?: string; price?: string; disabled?: boolean; key?: string; armed?: boolean } = {}) {
  const c = CHARMS[id];
  return card(`charm ${opts.disabled ? 'disabled' : ''} ${opts.armed ? 'armed' : ''}`, '', `
    <span class="glyph">${c.glyph}</span>
    <span class="name">${c.name}</span>
    <span class="text">${c.text}</span>
    ${opts.price ? `<span class="price">${opts.price}</span>` : ''}
    ${keyBadge(opts.key)}`, opts.act, `data-i="${i}"`);
}

function forecastCard(id: ForecastId, i: number, opts: { act?: string; key?: string } = {}) {
  const f = FORECASTS[id];
  return card('forecast', '', `
    <span class="glyph">${f.glyph}</span>
    <span class="name">${f.name}</span>
    <span class="text">${f.text}</span>
    ${keyBadge(opts.key)}`, opts.act, `data-i="${i}"`);
}

const muteButton = () => `<button data-act="mute" aria-pressed="${!isMuted()}">Sound ${isMuted() ? 'off' : 'on'} <kbd>M</kbd></button>`;

/** A small round HUD button: an icon, its name for screen readers, its key in the hover card. */
function iconButton(act: string, ic: keyof typeof ICONS, name: string, key: string, pressed?: boolean) {
  return `<button type="button" class="icon-btn" data-act="${act}" aria-label="${name}" ${pressed === undefined ? '' : `aria-pressed="${pressed}"`}
    ${tip(name, '', key)}>${icon(ic)}</button>`;
}

// ---------------------------------------------------------------- panels

/** The first morning of a run teaches its controls; after that the hints step aside. */
const firstDay = (g: Game) => g.dayCount <= 1;

function renderHud(g: Game) {
  const frac = Math.min(1, g.minutes / dayLength(g));
  const pct = Math.min(100, (g.weekScore / g.quota) * 100);
  const weekName = isOmenWeek(g) ? 'Omen Week' : `Week ${roman(g.week)}`;
  const shipTotal = Math.max(g.shipmentsLeft, TUNING.shipments + (g.charms.includes('nightMarket') ? 1 : 0));
  const ships = Array.from({ length: shipTotal }, (_, i) => `<i class="${i < g.shipmentsLeft ? '' : 'used'}"></i>`).join('');
  const days = Array.from({ length: weekDays(g) }, (_, i) =>
    `<i class="${i + 1 < g.dayInWeek ? 'past' : i + 1 === g.dayInWeek ? 'now' : ''}"></i>`).join('');
  const hoursLeft = Math.max(0, Math.floor((dayLength(g) - g.minutes) / 60));
  const drawer = !!document.getElementById('app')?.classList.contains('drawer-open');
  $('hud').innerHTML = `
    <div class="brand">Yield</div>
    <div class="quota ${g.weekCleared ? 'cleared' : ''}" ${tip(`Season ${roman(g.season)} · ${weekName}`,
      `Ship ${fmt(g.quota)} before the week's last night. ${g.shipmentsLeft} shipment${g.shipmentsLeft === 1 ? '' : 's'} left.`)}>
      <div class="q-head"><span>${weekName} · ${SEASON_NAMES[(g.season - 1) % 4]}</span>
        <span class="ships" aria-label="${g.shipmentsLeft} shipments left">${ships}</span></div>
      <div class="q-nums"><b>${fmt(g.weekScore)}</b><span class="of">/</span><span class="target">${fmt(g.quota)}</span>${g.weekCleared ? '<em>met</em>' : ''}</div>
      <div class="bar"><i style="width:${pct}%"></i></div>
    </div>
    <div class="clock" ${tip(`Day ${g.dayInWeek} of ${weekDays(g)}`, `${hoursLeft}h of daylight left. Every step and action spends it.`)}>
      <div class="time">${clockText(g)}</div>
      <div class="daybar"><i style="width:${(1 - frac) * 100}%"></i></div>
      <div class="days" aria-label="Day ${g.dayInWeek} of ${weekDays(g)}">${days}</div>
    </div>
    <div class="res">
      <span class="can ${g.can === 0 ? 'dry' : ''}" ${tip('Watering can', `${g.can} of ${TUNING.canMax} left. Refill at the well or the pond.`)}>
        <svg viewBox="0 0 12 16" aria-hidden="true"><path d="M6 1C4 5 1.5 7.6 1.5 10.5a4.5 4.5 0 0 0 9 0C10.5 7.6 8 5 6 1z"/></svg><b>${g.can}</b><span class="sr-only"> water in the can</span></span>
      <span class="money" ${tip('Purse', 'Spent at the Traveling Cart between weeks.')}>$<b>${g.money}</b></span>
      <span class="hud-menu">
        ${iconButton('help', 'help', 'Help', 'H')}
        ${iconButton('farmer', 'farmer', 'Your farmer', 'C')}
        ${iconButton('mute', isMuted() ? 'soundOff' : 'sound', 'Sound', 'M', !isMuted())}
        ${iconButton('music', isMusicOn() ? 'music' : 'musicOff', 'Music', 'N', isMusicOn())}
      </span>
      <button class="drawer-btn touch-only" data-act="drawer" aria-expanded="${drawer}">☰ Almanac</button>
    </div>`;
}

/** A charm, forecast or fixture as a glyph tile. Its words live in the hover card, and in the
 *  drawer on a touch screen, where there is no hover. */
function tile(cls: string, glyph: string, name: string, text: string, opts: { act?: string; i?: number; key?: string; extra?: string } = {}) {
  const inner = `<span class="glyph" aria-hidden="true">${glyph}</span>
    <span class="body"><b>${name}</b><small>${text}</small></span>${opts.key ? `<span class="key">${opts.key}</span>` : ''}${opts.extra ?? ''}`;
  const attrs = `class="tile ${cls}" ${tip(name, text, opts.key)}`;
  return opts.act
    ? `<button type="button" ${attrs} data-act="${opts.act}" data-i="${opts.i}">${inner}</button>`
    : `<div ${attrs}>${inner}</div>`;
}
const emptyTile = (cls: string) => `<div class="tile empty ${cls}" aria-hidden="true"></div>`;

// Hard Frost destroys a seed for good, so it waits for a second press on the same seed.
let frost: { slot: number; uid: number } | null = null;
export const frostArmed = () => frost;
export function armFrost(a: { slot: number; uid: number } | null) { frost = a; }

/** The basket grouped by crop, most plentiful first: the counts are what patterns are built from. */
function basketTally(g: Game) {
  const groups = new Map<CropId, Produce[]>();
  for (const p of g.basket) {
    const list = groups.get(p.crop);
    if (list) list.push(p); else groups.set(p.crop, [p]);
  }
  const rows = [...groups.values()].sort((a, b) => b.length - a.length || CROPS[b[0].crop].yield - CROPS[a[0].crop].yield);
  const head = `<div class="label">Basket <span class="count">${g.basket.length}/${basketSize(g)}</span></div>`;
  if (!rows.length) return `${head}<p class="muted">Empty${firstDay(g) ? '. Harvest ripe crops, then ship them at the bin' : ''}.</p>`;
  return `${head}<ul class="tally">${rows.map(r => {
    const c = CROPS[r[0].crop];
    const q = r.filter(p => p.quality).sort((a, b) => b.quality - a.quality)
      .map(p => `<span class="q${p.quality}" title="${QUALITY_NAME[p.quality]}">${stars(p.quality)}</span>`).join(' ');
    return `<li style="--c:${c.color}" ${tip(c.name, `${c.family} family. Yield ${c.yield}.`)}><i class="dot"></i><span class="nm">${c.name}</span><b>×${r.length}</b><span class="stars">${q}</span></li>`;
  }).join('')}</ul>`;
}

function renderRight(g: Game) {
  const taxed = omenActive(g, 'taxCollector');
  const omen = OMENS[g.omen];
  const omenNow = isOmenWeek(g);
  const weeksTo = 3 - g.week;
  const when = omenNow ? omen.text : weeksTo === 1 ? 'Strikes next week' : `Strikes in ${weeksTo} weeks`;
  const charms = Array.from({ length: TUNING.charmSlots }, (_, i) => {
    const id = g.charms[i];
    return id ? tile(`charm ${taxed ? 'disabled' : ''}`, CHARMS[id].glyph, CHARMS[id].name, CHARMS[id].text) : emptyTile('charm');
  });
  const armedTarget = frost ? g.hand.find(s => s.uid === frost!.uid) : undefined;
  const fc = Array.from({ length: TUNING.forecastSlots }, (_, i) => {
    const id = g.forecasts[i];
    if (!id) return emptyTile('forecast');
    const armed = frost?.slot === i && armedTarget;
    return tile(`forecast ${armed ? 'armed' : ''}`, FORECASTS[id].glyph, FORECASTS[id].name, FORECASTS[id].text, { act: 'forecast', i, key: i ? 'X' : 'Z' });
  });
  const armedNote = frost && armedTarget
    ? `<p class="armed-note" role="status">Press ${frost.slot ? 'X' : 'Z'} again to remove ${CROPS[armedTarget.crop].name} for good</p>` : '';
  const fixtures = g.fixtureInv.map((f, i) => tile(`fixture ${i === 0 ? 'next' : ''}`, FIXTURES[f].glyph, FIXTURES[f].name,
    FIXTURES[f].text + (i === 0 ? '. Placed next' : ''), { key: i === 0 ? 'R' : undefined }));
  const stores = [
    `<span ${tip('Compost', `${g.compostLeft} charge${g.compostLeft === 1 ? '' : 's'} left this week. Turn spare seeds or produce into fertiliser at the heap.`)}><i aria-hidden="true">♻</i><b>${g.compostLeft}</b><span class="sr-only"> compost charges</span></span>`,
    g.fertiliser ? `<span ${tip('Fertiliser', 'Fertilised soil grows Silver, then Gold, produce.', 'F')}><i aria-hidden="true">✱</i><b>${g.fertiliser}</b><span class="sr-only"> fertiliser</span></span>` : '',
  ].join('');
  $('right').innerHTML = `
    <section class="plate omen-badge ${omenNow ? 'active' : ''}" ${tip(omen.name, `${omen.text}. ${omenNow ? 'In force this week.' : 'Strikes in the Omen Week, the last of the season.'}`)}>
      <span class="glyph" aria-hidden="true">${omen.glyph}</span>
      <span class="body"><b>${omen.name}</b><small>${when}</small></span>
    </section>
    <section class="plate kit">
      <div class="label">Charms ${taxed ? '<em>disabled by the Tax Collector</em>' : ''}</div>
      <div class="tiles charms">${charms.join('')}</div>
      <div class="label">Forecasts</div>
      <div class="tiles forecasts">${fc.join('')}</div>
      ${armedNote}
      ${fixtures.length ? `<div class="label">Fixtures</div><div class="tiles fixtures">${fixtures.join('')}</div>` : ''}
      <div class="stores">${stores}</div>
    </section>
    <section class="plate basket">${basketTally(g)}</section>
    <div class="menu touch-only">
      <button data-act="pouch">Pouch</button>
      <button data-act="help">Help</button>
      ${muteButton()}
      <button data-act="music" aria-pressed="${isMusicOn()}">Music ${isMusicOn() ? 'on' : 'off'}</button>
      <button data-act="farmer">Farmer</button>
      <button data-act="restart">New run</button>
    </div>`;
}

/**
 * A tag at the facing tile saying what E will do and what it costs, so daylight is spent on
 * purpose. It sits above the tile, or below it when the player faces down and stands above it.
 */
function renderActionTag(g: Game) {
  const el = $('action-tag');
  const a = g.phase === 'farm' && !g.modal ? previewAction(g) : null;
  el.hidden = !a;
  if (!a) return;
  const { x, y } = facingTile(g);
  const below = g.player.facing === 'down' || y <= 0;
  el.className = `${a.kind} ${below ? 'below' : 'above'} ${a.endsDay ? 'late' : ''}`;
  el.style.left = `${Math.min(88, Math.max(12, ((x + 0.5) / W) * 100))}%`;
  el.style.top = `${((below ? y + 1 : y) / H) * 100}%`;
  el.innerHTML = `<kbd>E</kbd> ${a.label}${a.minutes ? ` <span class="min">${a.minutes} min</span>` : ''}${a.endsDay ? ' <em>ends the day</em>' : ''}`;
}

/**
 * The touch buttons beside the field. Act does what E does and names it; Fertilise, Place and
 * Un-till show only when there is something for them to do.
 */
function renderPad(g: Game) {
  const el = $('pad');
  if (g.phase !== 'farm' || g.modal) { el.innerHTML = ''; return; }
  const a = previewAction(g);
  const { x, y } = facingTile(g);
  const plot = plotAt(g, x, y);
  const extra = [
    g.fertiliser > 0 ? `<button data-act="fertilise">Fertilise <b>${g.fertiliser}</b></button>` : '',
    g.fixtureInv.length ? `<button data-act="place">Place ${FIXTURES[g.fixtureInv[0]].glyph}</button>` : '',
    plot?.tilled && !plot.crop ? '<button data-act="untill">Un-till</button>' : '',
  ].join('');
  el.innerHTML = `
    ${extra ? `<div class="pad-extra">${extra}</div>` : ''}
    <button class="pad-act ${a?.kind ?? 'none'}" data-act="act">
      <span>${a ? a.label : 'Act'}</span>${a?.minutes ? `<small>${a.minutes} min</small>` : ''}
    </button>`;
}

function renderTray(g: Game) {
  $('tray').innerHTML = `
    <div class="hand" aria-label="Seed hand">
      <div class="cards">${g.hand.length ? g.hand.map((s, i) => seedCard(s, i, { selected: i === g.selected, act: 'seed', mini: true })).join('') : `<span class="muted">${g.drawPile.length ? 'Hand empty. You draw again tomorrow morning.' : 'No seeds left this week. Compost or harvest instead.'}</span>`}</div>
      ${firstDay(g) && g.hand.length ? '<p class="hint keys-only">Press 1–9 or click to choose a seed, then E to plant it</p>' : ''}
      <button type="button" class="deck" data-act="pouch" aria-label="Seed pile: ${g.drawPile.length} left. Open the Pouch"
        ${tip('Seed pile', `${g.drawPile.length} seed${g.drawPile.length === 1 ? '' : 's'} left to draw this week. Opens your Pouch.`, 'P')}>
        <span class="back" aria-hidden="true"></span><b>${g.drawPile.length}</b></button>
    </div>`;
}

// ---------------------------------------------------------------- overlays

function patternTable(g: Game, highlight?: string) {
  return `<table class="patterns">${[...PATTERN_ORDER].reverse().map(id => {
    const b = patternBase(id, g.levels[id]);
    // The rule shows on the matched row; the others keep theirs in the hover card.
    const hl = id === highlight;
    return `<tr class="${hl ? 'hl' : ''}" ${tip(PATTERNS[id].name, PATTERNS[id].rule)}><td>${PATTERNS[id].name}${hl ? `<small>${PATTERNS[id].rule}</small>` : ''}</td>
      <td class="lv">${g.levels[id] > 1 ? `Lv ${g.levels[id]}` : ''}</td><td class="y">${b.yield}</td><td>×</td><td class="q">${b.quality}</td></tr>`;
  }).join('')}</table>`;
}

/** "+9 Yield" → { amount: '+9', kind: 'y' }. Lines that change nothing (a retrigger) give null. */
function lineDelta(text: string): { amount: string; kind: 'y' | 'q' } | null {
  const m = /([+×][\d.]+) (Yield|Quality)/.exec(text);
  return m ? { amount: m[1], kind: m[2] === 'Yield' ? 'y' : 'q' } : null;
}

/**
 * The Yield × Quality boxes. While counting (`step` given) they show the running totals, a box
 * bumps when its number changes, and a caption names the line just counted. Once the total lands
 * the full breakdown is one click away. Every state has the same height, so nothing jumps.
 */
function scoreBox(res: ScoreResult | null, g: Game, step?: number) {
  if (!res) return `<div class="scorebox empty"><div class="pattern">Select produce to see the pattern</div>
    <div class="yq"><span class="y">0</span><span class="x">×</span><span class="q">0</span></div>
    <div class="caption">&nbsp;</div><div class="total">&nbsp;</div></div>`;
  const counting = step !== undefined && step <= res.lines.length;
  const done = step === undefined || !counting;
  const line = counting && step > 0 ? res.lines[step - 1] : null;
  const prev = line ? res.lines[step! - 2] : null;
  const y = line ? line.yield : done ? res.yield : 0, q = line ? line.quality : done ? res.quality : 0;
  const bumpY = !!line && (!prev || prev.yield !== line.yield);
  const bumpQ = !!line && (!prev || prev.quality !== line.quality);
  const caption = line ? `<b>${line.source}</b> ${line.text}`
    : '&nbsp;';
  const breakdown = step !== undefined && done
    ? `<details class="breakdown"><summary>Breakdown</summary><ol class="lines">${res.lines.map(l => `<li><b>${l.source}</b> ${l.text}</li>`).join('')}</ol></details>`
    : '';
  return `<div class="scorebox ${done && step !== undefined ? 'done' : ''}">
    <div class="pattern">${PATTERNS[res.pattern].name} <small>Lv ${g.levels[res.pattern]}</small></div>
    <div class="yq"><span class="y ${bumpY ? 'bump' : ''}">${fmt(y)}</span><span class="x">×</span><span class="q ${bumpQ ? 'bump' : ''}">${fmt(q)}</span></div>
    <div class="caption" aria-live="off">${done && step !== undefined ? breakdown : caption}</div>
    <div class="total">${done && step !== undefined ? '= ' + fmt(res.total) : step === undefined ? '= ' + fmt(res.total) : '&nbsp;'}</div>
  </div>`;
}

/** The charms in play, so each one can light up on the lines it adds. */
function charmStrip(g: Game, lit?: CharmId) {
  const charms = omenActive(g, 'taxCollector') ? [] : g.charms;
  if (!charms.length) return '';
  return `<div class="charm-strip">${charms.map(c =>
    `<span class="chip ${c === lit ? 'lit' : ''}" ${tip(CHARMS[c].name, CHARMS[c].text)}>${CHARMS[c].glyph} ${CHARMS[c].name}</span>`).join('')}</div>`;
}

function sortBar() {
  return `<div class="sorts"><span>Sort by</span>${(Object.keys(SORTS) as SortMode[]).map(m => {
    const on = m === sortMode();
    return `<button data-act="sort" data-sort="${m}" aria-pressed="${on}" ${on ? 'class="on"' : ''}>${SORTS[m]}</button>`;
  }).join('')}</div>`;
}

function shipModal(g: Game) {
  const ani = anim && g.lastResult === anim.res ? anim : null;
  const preview = ani ? null : shipPreview(g);
  const res = ani ? ani.res : preview;
  const busy = animating();
  const cleared = g.weekCleared;
  const line = ani && ani.step >= 1 && ani.step <= ani.res.lines.length ? ani.res.lines[ani.step - 1] : null;
  // The tally already holds this shipment; while it is being counted, show the week before it.
  const tally = busy ? g.weekScore - ani!.res.total : g.weekScore;

  let cards: string;
  if (ani) {
    // The shipped produce stays on the table while it scores, in the order it was picked.
    const delta = line ? lineDelta(line.text) : null;
    const played = ani.res.shipped.map(p => {
      const now = !!line && line.uid === p.uid;
      const pop = now ? `<span class="pop ${delta?.kind ?? 'again'}">${delta?.amount ?? 'again'}</span>` : '';
      return `<div class="played-card">${produceCard(p, {
        extra: `${ani.res.scoringUids.includes(p.uid) ? 'scored' : 'idle'} ${now ? 'counting' : ''}`,
      })}${pop}</div>`;
    }).join('');
    const rest = sortProduce(g.basket, sortMode()).map(p => produceCard(p, { act: busy || cleared ? undefined : 'pick', dim: true })).join('');
    cards = `<div class="cards played" aria-label="Shipped">${played}</div>
      ${rest ? `<div class="cards rest">${rest}</div>` : ''}`;
  } else {
    const scoringUids = res?.scoringUids ?? [];
    cards = `<div class="cards">${g.basket.length ? sortProduce(g.basket, sortMode()).map(p => {
      const order = g.shipSel.indexOf(p.uid) + 1;
      return produceCard(p, { order: order || undefined, act: cleared ? undefined : 'pick', scoring: scoringUids.includes(p.uid) });
    }).join('') : '<span class="muted">Your basket is empty.</span>'}</div>`;
  }

  return `<div class="modal ship ${busy ? 'busy' : ''}">
    <div class="kicker">The Shipping Bin</div>
    <h2>Choose up to five</h2>
    <p class="muted">Shipments left <b>${g.shipmentsLeft}</b> · Week tally <b>${fmt(tally)}</b> / ${fmt(g.quota)}
      ${omenActive(g, 'locusts') && g.shipmentsToday === 0 ? ' · <em class="bad">The Locusts will devour this shipment</em>' : ''}</p>
    <div class="ship-grid">
      <div>
        ${g.basket.length > 1 && !busy ? sortBar() : '<div class="sorts"></div>'}
        ${cards}
        ${charmStrip(g, line?.charm)}
        ${scoreBox(res, g, ani ? ani.step : undefined)}
        ${cleared && !busy ? '<p class="good">Quota met! Sleep to meet the Traveling Cart.</p>' : ''}
        <div class="actions">
          ${busy
            ? '<button data-act="skipScore">Skip to total <kbd>Enter</kbd></button>'
            : `<button class="primary" data-act="ship" ${!preview || cleared || g.shipmentsLeft <= 0 ? 'disabled' : ''}>Ship <kbd>Enter</kbd></button>`}
          <button data-act="close" ${busy ? 'disabled' : ''}>Leave <kbd>Esc</kbd></button>
        </div>
      </div>
      <div class="side">${patternTable(g, res?.pattern)}</div>
    </div>
  </div>`;
}

function compostModal(g: Game) {
  return `<div class="modal compost">
    <div class="kicker">The Compost Heap</div>
    <h2>Rot is a kind of wealth</h2>
    <p class="muted">Charges left this week <b>${g.compostLeft}</b>. Each seed or produce you compost becomes one fertiliser. Composted seeds are replaced from the pile; they return to your Pouch next week.</p>
    <h4>Seed hand</h4>
    <div class="cards">${g.hand.map((s, i) => seedCard(s, i, { act: 'compostSeed' })).join('') || '<span class="muted">No seeds.</span>'}</div>
    <h4>Basket</h4>
    <div class="cards">${g.basket.map(p => produceCard(p, { act: 'compostProduce' })).join('') || '<span class="muted">Empty.</span>'}</div>
    <div class="actions"><button data-act="close">Done <kbd>Esc</kbd></button></div>
  </div>`;
}

function sleepModal(g: Game) {
  const dry = g.plots.filter(p => p.crop && !p.crop.ripe && !p.watered).length;
  const last = g.dayInWeek >= weekDays(g);
  const warn = last && !g.weekCleared
    ? `<p class="bad">This is the last day of the week. Sleeping now without meeting the quota ends the run.</p>` : '';
  return `<div class="modal small">
    <div class="kicker">The Farmhouse</div>
    <h2>${g.weekCleared ? 'Sleep, and meet the Cart' : 'End the day?'}</h2>
    ${dry ? `<p>${dry} unwatered crop${dry > 1 ? 's' : ''} will not grow tonight.</p>` : ''}
    ${warn}
    <div class="actions"><button class="primary" data-act="sleep">Sleep <kbd>Enter</kbd></button><button data-act="close">Stay up <kbd>Esc</kbd></button></div>
  </div>`;
}

function restartModal() {
  return `<div class="modal small">
    <div class="kicker">A fresh almanac</div>
    <h2>Abandon this farm?</h2>
    <p>Your saved run is replaced. This cannot be undone.</p>
    <div class="actions"><button class="primary" data-act="close">Keep farming <kbd>Esc</kbd></button><button data-act="newRun">Start over</button></div>
  </div>`;
}

/** One row of choices: colour swatches, or named buttons for hair styles and hats. */
function lookRow(part: Part) {
  const now = look()[part];
  const { name, options } = PARTS[part];
  const buttons = options.map(o => {
    const on = o.id === now;
    const data = `data-act="look" data-part="${part}" data-v="${o.id}" aria-pressed="${on}"`;
    return 'color' in o
      ? `<button type="button" class="swatch ${on ? 'on' : ''}" ${data} title="${o.name}" style="--c:${o.color}"><span class="sr-only">${o.name}</span></button>`
      : `<button type="button" class="opt ${on ? 'on' : ''}" ${data}>${o.name}</button>`;
  }).join('');
  return `<div class="look-row" role="group" aria-label="${name}"><span class="look-name">${name}</span><div class="look-opts">${buttons}</div></div>`;
}

function farmerModal() {
  return `<div class="modal farmer">
    <div class="kicker">The Farmer</div>
    <h2>Who tends this farm?</h2>
    <p class="muted">Looks only: the almanac keeps them for every run.</p>
    <canvas id="farmer-preview" width="${PORTRAIT_W * 4}" height="${PORTRAIT_H * 4}" role="img"
      aria-label="Your farmer from the front, the side and behind"></canvas>
    <div class="looks">${PART_ORDER.map(lookRow).join('')}</div>
    <div class="actions"><button class="primary" data-act="close">Done <kbd>Esc</kbd></button><button data-act="randomLook">Draw lots</button></div>
  </div>`;
}

function helpModal() {
  return `<div class="modal help">
    <div class="kicker">How to play</div>
    <h2>The Almanac's Instructions</h2>
    <div class="cols">
      <div>
        <p>Each week has a <b>Quota</b>. Meet it with shipments before the week's last night or the run ends.</p>
        <p><b>Seeds are cards.</b> Each morning you draw up to ${TUNING.handSize} from your Pouch. Plant them, water them daily, and harvest when ripe.</p>
        <p><b>Produce is your hand.</b> At the Shipping Bin, pick up to 5. Matching crops form a <b>pattern</b> (Pair, Trio, Three Sisters, Rainbow...). Score = <span class="y">Yield</span> × <span class="q">Quality</span>.</p>
        <p><b>Every step and action spends daylight.</b> Lay out your farm so the well, bin and plots are close together.</p>
        <p><b>Compost</b> spare seeds or produce for fertiliser. Fertilised soil grows Silver, then Gold, produce.</p>
        <p>Between weeks, the <b>Traveling Cart</b> sells Charms, Fixtures and Packs.</p>
        <p class="keys-only"><b>Hover</b> any card, charm, number or button to read what it does.</p>
      </div>
      <table class="keys touch-only">
        <tr><td>Drag on the left</td><td>Walk. A small push only turns you to face a tile.</td></tr>
        <tr><td>Big button</td><td>Till, plant, water, harvest, use. It names what it will do.</td></tr>
        <tr><td>Small buttons</td><td>Fertilise, place a fixture, un-till, when you can</td></tr>
        <tr><td>Seed cards</td><td>Tap to select</td></tr>
        <tr><td>☰ Almanac</td><td>Quota, charms, forecasts, basket, pouch</td></tr>
      </table>
      <table class="keys keys-only">
        <tr><td><kbd>WASD</kbd> / arrows</td><td>Walk</td></tr>
        <tr><td><kbd>E</kbd> / <kbd>Space</kbd></td><td>Till, plant, water, harvest, use</td></tr>
        <tr><td><kbd>F</kbd></td><td>Fertilise the plot ahead</td></tr>
        <tr><td><kbd>R</kbd></td><td>Place a fixture</td></tr>
        <tr><td><kbd>U</kbd></td><td>Un-till an empty plot</td></tr>
        <tr><td><kbd>1</kbd>–<kbd>9</kbd> / <kbd>Tab</kbd></td><td>Select seed</td></tr>
        <tr><td><kbd>Z</kbd> / <kbd>X</kbd></td><td>Use forecast</td></tr>
        <tr><td><kbd>P</kbd></td><td>Pouch &amp; pattern levels</td></tr>
        <tr><td><kbd>C</kbd></td><td>Dress your farmer</td></tr>
        <tr><td><kbd>M</kbd></td><td>Sound on / off</td></tr>
        <tr><td><kbd>N</kbd></td><td>Music on / off</td></tr>
        <tr><td><kbd>Esc</kbd></td><td>Close</td></tr>
      </table>
    </div>
    <div class="actions"><button class="primary" data-act="close">Understood <kbd>Esc</kbd></button><button data-act="restart">New run</button></div>
  </div>`;
}

function pouchModal(g: Game) {
  const order = Object.keys(CROPS);
  const sorted = [...g.pouch].sort((a, b) => order.indexOf(a.crop) - order.indexOf(b.crop));
  return `<div class="modal pouch">
    <div class="kicker">Your Seed Pouch · ${g.pouch.length} seeds</div>
    <h2>Pouch &amp; Almanac</h2>
    <div class="ship-grid">
      <div class="cards wrap">${sorted.map((s, i) => seedCard(s, i)).join('')}</div>
      <div class="side">${patternTable(g)}</div>
    </div>
    <div class="actions"><button class="primary" data-act="close">Close <kbd>Esc</kbd></button></div>
  </div>`;
}

function introScreen(g: Game) {
  const omen = OMENS[g.omen];
  return `<div class="modal intro">
    <div class="kicker">Almanac for the Year</div>
    <h1>Yield</h1>
    <p class="lede">Seeds are cards. Produce is your hand. The bin keeps the score.</p>
    <div class="cols">
      <ul>
        <li>Walk the farm, <b>till</b>, <b>plant</b>, <b>water</b>, and <b>harvest</b><span class="keys-only"> (E)</span>. Every step costs daylight.</li>
        <li>Ship produce at the bin in <b>patterns</b>: Pairs, Trios, Three Sisters, Rainbows.</li>
        <li>Meet each week's <b>Quota</b> within ${TUNING.weekDays} days and ${TUNING.shipments} shipments.</li>
        <li>Buy <b>Charms</b> at the Traveling Cart and break the numbers.</li>
      </ul>
      <div class="omen-card">
        <div class="kicker">This season's omen</div>
        <div class="omen-glyph">${omen.glyph}</div>
        <h3>${omen.name}</h3>
        <p>${omen.text}</p>
      </div>
    </div>
    <div class="actions"><button class="primary" data-act="begin">Begin the Spring <kbd>Enter</kbd></button><button data-act="farmer">Your farmer <kbd>C</kbd></button>${muteButton()}</div>
  </div>`;
}

// The owned charm waiting on a second press to be sold, or -1. Lives here, not in the run,
// because it is a moment of the interface: any other action forgets it.
let armed = -1;
export const armedSell = () => armed;
export function armSell(i: number) { armed = i; }

function shopScreen(g: Game) {
  const p = g.payout;
  const nextSeason = g.week === 3;
  const nextQuota = nextSeason ? quotaFor(g.season + 1, 1) : quotaFor(g.season, g.week + 1);
  const items = g.shop.map((it, i) => {
    const price = it.sold ? 'Sold' : `$${it.cost}`;
    const act = it.sold ? undefined : 'buy';
    const key = it.sold ? undefined : String(i + 1);
    let inner: string;
    if (it.kind === 'charm') inner = charmCard(it.id as CharmId, i, { act, price, key });
    else {
      const fx = FIXTURES[it.id as 'sprinkler'];
      const [glyph, name, text] = it.kind === 'fixture'
        ? [fx.glyph, fx.name, fx.text]
        : PACKS[it.id as 'seed'];
      inner = card(it.kind, '', `<span class="glyph">${glyph}</span><span class="name">${name}</span>
        <span class="text">${text}</span><span class="price">${price}</span>${keyBadge(key)}`, act, `data-i="${i}"`);
    }
    return `<div class="item ${it.sold ? 'sold' : ''}">${inner}</div>`;
  });
  const owned = g.charms.map((c, i) => {
    const value = Math.floor(CHARMS[c].cost / 2);
    return charmCard(c, i, { act: 'sell', armed: armed === i, price: armed === i ? `Sell for $${value}?` : `Sell $${value}`, key: `⇧${i + 1}` });
  });
  return `<div class="modal shop">
    <div class="kicker">Between weeks</div>
    <h2>The Traveling Cart</h2>
    ${p ? `<div class="payout">
      <span class="coin"><b>+$${p.base}</b><small>Week reward</small></span>
      ${p.shipments ? `<span class="coin"><b>+$${p.shipments}</b><small>Unused shipments</small></span>` : ''}
      ${p.interest ? `<span class="coin" ${tip('Interest', `$1 for every $5 you held, up to $${interestCap(g)}.`)}><b>+$${p.interest}</b><small>Interest</small></span>` : ''}
    </div>` : ''}
    <div class="purse">Purse <b>$${g.money}</b></div>
    <div class="cards shelf">${items.join('')}</div>
    <div class="actions">
      <button data-act="reroll" ${g.money < g.rerollCost ? 'disabled' : ''}>Reroll charms $${g.rerollCost} <kbd>R</kbd></button>
      <button class="primary" data-act="leave">${nextSeason ? 'Into the next season' : 'Next week'} · quota ${fmt(nextQuota)} <kbd>Enter</kbd></button>
    </div>
    <h4>Your charms</h4>
    <div class="cards">${owned.length ? owned.join('') : '<span class="muted">None yet.</span>'}</div>
  </div>`;
}
const PACKS: Record<'seed' | 'almanac' | 'forecast', [string, string, string]> = {
  seed: ['✿', 'Seed Packet', 'Choose 1 of 3 seeds for your Pouch'],
  almanac: ['☉', 'Almanac Pack', 'Choose 1 of 3 patterns to level up'],
  forecast: ['☂', 'Forecast Pack', 'Choose 1 of 2 forecasts'],
};

function packScreen(g: Game) {
  const pk = g.pack!;
  let cards = '';
  if (pk.seeds) cards = pk.seeds.map((s, i) => seedCard(s, i, { act: 'choose', key: i + 1 })).join('');
  if (pk.patterns) cards = pk.patterns.map((id, i) => {
    const now = patternBase(id, g.levels[id]), next = patternBase(id, g.levels[id] + 1);
    return card('page', '', `
      <span class="num">${roman(g.levels[id] + 1)}</span><span class="glyph">☉</span>
      <span class="name">${PATTERNS[id].name}</span><span class="text">${PATTERNS[id].rule}</span>
      <span class="text"><span class="y">${now.yield}→${next.yield}</span> × <span class="q">${now.quality}→${next.quality}</span></span>
      ${keyBadge(i + 1)}`, 'choose', `data-i="${i}"`);
  }).join('');
  if (pk.forecasts) cards = pk.forecasts.map((f, i) => forecastCard(f, i, { act: 'choose', key: String(i + 1) })).join('');
  const title = PACKS[pk.kind][1];
  return `<div class="modal pack">
    <div class="kicker">Opened</div><h2>${title}</h2><p class="muted">Choose one.</p>
    <div class="cards">${cards}</div>
    <div class="actions"><button data-act="skip">Skip <kbd>Esc</kbd></button></div>
  </div>`;
}

function endScreen(g: Game, won: boolean) {
  return `<div class="modal end ${won ? 'won' : 'lost'}">
    <div class="kicker">${won ? 'The almanac records' : 'The almanac records, sadly'}</div>
    <h1>${won ? 'Spring is in the cellar' : 'The quota went unmet'}</h1>
    <p class="lede">${won ? 'You survived the first season and its omen. The year goes on, and the numbers only grow.' : `Your farm fell short in Season ${roman(g.season)}, ${isOmenWeek(g) ? 'the Omen Week' : 'Week ' + roman(g.week)}.`}</p>
    <div class="tallies big">
      <div><span>Best shipment</span><b>${fmt(g.stats.bestShipment)}</b></div>
      <div><span>Total shipped</span><b>${fmt(g.stats.totalShipped)}</b></div>
      <div><span>Days farmed</span><b>${g.dayCount}</b></div>
      <div><span>Charms</span><b>${g.charms.length}</b></div>
    </div>
    <div class="actions">
      ${won ? '<button class="primary" data-act="continue">Continue to the Cart (endless) <kbd>Enter</kbd></button>' : ''}
      <button ${won ? '' : 'class="primary"'} data-act="newRun">New run${won ? '' : ' <kbd>Enter</kbd>'}</button>
    </div>
  </div>`;
}

/** A selector that finds "the same" control again after the overlay is rebuilt. */
function controlKey(el: HTMLElement): string | null {
  const btn = el.closest<HTMLElement>('[data-act]');
  if (!btn) return null;
  return ['act', 'i', 'uid', 'sort', 'part', 'v'].filter(k => btn.dataset[k] !== undefined)
    .map(k => `[data-${k}="${btn.dataset[k]}"]`).join('');
}
/** Keyboard focus only: a card focused by a mouse click must not keep Enter from shipping. */
function keyboardFocused(el: Element) {
  try { return el.matches(':focus-visible'); } catch { return true; }
}

function renderOverlay(g: Game) {
  let html = '';
  if (g.modal === 'farmer') html = farmerModal();
  else if (g.phase === 'intro') html = introScreen(g);
  else if (g.phase === 'victory') html = endScreen(g, true);
  else if (g.phase === 'gameover') html = endScreen(g, false);
  else if (g.phase === 'shop') html = g.pack ? packScreen(g) : shopScreen(g);
  else if (g.modal === 'ship') html = shipModal(g);
  else if (g.modal === 'compost') html = compostModal(g);
  else if (g.modal === 'sleep') html = sleepModal(g);
  else if (g.modal === 'help') html = helpModal();
  else if (g.modal === 'pouch') html = pouchModal(g);
  else if (g.modal === 'restart') html = restartModal();
  const ov = $('overlay');
  // The panel is rebuilt on every render. Its entrance must play only when a different screen
  // appears, or it blinks out on each click and each counted score line.
  const screen = !html ? '' : g.modal === 'farmer' || g.phase === 'farm' ? String(g.modal) : g.phase === 'shop' && g.pack ? 'pack' : g.phase;
  const same = !!html && ov.dataset.screen === screen;
  if (!same) armed = -1;

  // Rebuilding also throws away keyboard focus and the scroll position. Note both, put them back.
  const active = document.activeElement as HTMLElement | null;
  const focusKey = same && active && ov.contains(active) && keyboardFocused(active) ? controlKey(active) : null;
  const hadFocus = !!active && ov.contains(active);
  const scroll = same ? ov.querySelector('.modal')?.scrollTop ?? 0 : 0;

  ov.className = !html ? '' : same ? 'open still' : 'open';
  ov.dataset.screen = screen;
  ov.innerHTML = html;
  // Everything behind an open panel is out of reach of Tab and of screen readers.
  for (const id of ['hud', 'main']) $(id).toggleAttribute('inert', !!html);

  const modal = ov.querySelector<HTMLElement>('.modal');
  if (!modal) return;
  const heading = modal.querySelector('h1, h2');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', heading?.textContent?.trim() ?? '');
  modal.tabIndex = -1;
  modal.scrollTop = scroll;
  const again = focusKey ? modal.querySelector<HTMLElement>(focusKey) : null;
  if (again) again.focus({ preventScroll: true });
  // A new screen, or focus lost with the rebuild: hold focus on the panel itself, so Tab starts
  // inside it and Enter still means "confirm" rather than pressing whichever card had it.
  else if (!same || hadFocus) modal.focus({ preventScroll: true });
}

// Toasts fade on a timer and are redrawn constantly, so screen readers hear each message once,
// through a separate live region, instead of reading the toast stack.
let announced = -Infinity;
function announce(g: Game) {
  const fresh = g.log.filter(l => l.at > announced);
  if (!fresh.length) return;
  announced = fresh[fresh.length - 1].at;
  $('announce').textContent = fresh.map(l => l.text).join(' ');
}

export function renderToasts(g: Game) {
  announce(g);
  const now = performance.now();
  $('toasts').innerHTML = g.log.filter(l => now - l.at < 4200).slice(-3)
    .map(l => `<div class="toast ${l.tone}" style="opacity:${Math.min(1, (4200 - (now - l.at)) / 600)}">${l.text}</div>`).join('');
}

// ---------------------------------------------------------------- hover cards

/**
 * One floating card serves every [data-tip]: a name, what it does, and its key. It follows the
 * mouse and keyboard focus only; a touch screen reads the same words in the drawer instead.
 */
let tipAnchor: HTMLElement | null = null;

function showTip(el: HTMLElement | null) {
  const box = document.getElementById('tip');
  if (!box) return;
  if (!el || !el.isConnected || el.closest('[inert]')) { tipAnchor = null; box.hidden = true; return; }
  tipAnchor = el;
  const { tipTitle = '', tip: text = '', tipKey } = el.dataset;
  box.innerHTML = `<b>${esc(tipTitle)}</b>${text ? `<span>${esc(text)}</span>` : ''}${tipKey ? `<kbd>${esc(tipKey)}</kbd>` : ''}`;
  box.hidden = false;
  const r = el.getBoundingClientRect(), t = box.getBoundingClientRect();
  const above = r.top - t.height - 8 >= 4;
  const left = Math.min(window.innerWidth - t.width - 8, Math.max(8, r.left + r.width / 2 - t.width / 2));
  box.style.left = `${left}px`;
  box.style.top = `${above ? r.top - t.height - 8 : r.bottom + 8}px`;
}

export function initTips() {
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    showTip((e.target as Element).closest?.<HTMLElement>('[data-tip]') ?? null);
  });
  document.documentElement.addEventListener('pointerleave', () => showTip(null));
  document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') showTip(null); });
  document.addEventListener('focusin', e => {
    const el = (e.target as Element).closest?.<HTMLElement>('[data-tip]') ?? null;
    if (el && keyboardFocused(el)) showTip(el);
  });
  document.addEventListener('focusout', () => { if (tipAnchor && tipAnchor.contains(document.activeElement)) return; showTip(null); });
}

/** The panels are rebuilt on every change, so find the element under the pointer again. */
function refreshTip() {
  if (!tipAnchor) return;
  if (tipAnchor.isConnected) { showTip(tipAnchor); return; }
  let again: HTMLElement | null = null;
  try { again = [...document.querySelectorAll<HTMLElement>('[data-tip]:hover')].pop() ?? null; } catch { /* no :hover */ }
  showTip(again);
}

export function renderAll(g: Game) {
  renderHud(g);
  renderRight(g);
  renderTray(g);
  renderPad(g);
  renderActionTag(g);
  renderOverlay(g);
  renderToasts(g);
  refreshTip();
}
