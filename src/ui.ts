// DOM panels and overlays. Pure view: reads Game, writes HTML with data-act hooks.
import {
  CROPS, FEASTS, FEAST_ORDER, WORKS, WORK_ORDER, EDITION_TEXT, FIXTURES, FORECASTS, HEIRLOOMS, LAND,
  QUALITY_NAME, SEASON_NAMES, TUNING, WEATHER, inSeason, packetPrice, seasonCrops, seasonList,
  type CropId, type FixtureId, type ForecastId, type HeirloomId, type LandId, type Quality,
} from './data';
import {
  CROP_IDS, ENTRY_COUNT, HEIRLOOM_IDS, PAGES, PAGE_IDS, QUALITIES, SETS, STAMP_IDS, STAMP_NAME, countFound, cropEntry, foundInYear,
  heirloomEntry, isFound, orderEntry, yearOfSeason, type EntryId, type KeepsakeSet, type PageId, type StampId,
} from './almanac';
import { isMusicOn, isMuted } from './audio';
import { PART_ORDER, PARTS, look, type Part } from './farmer';
import { TILE, viewAt, viewSize } from './render';
import { PORTRAIT_H, PORTRAIT_W } from './figure';
import { cropIcon, fixtureIcon, landIcon, workIcon } from './icons';
import { versionText } from './version';
import { SORTS, sortMode, sortProduce, type SortMode } from './sort';
import {
  basketSize, canSize, clockText, dayLength, facingTile, fillable, fixtureAt, homestead, isDormant, priceOf,
  feastHosted, seasonIdx, sellBonus, storeStock, workStage, shedKinds, plotAt, previewAction, selectedProduce, type Game, type Seed,
} from './game';
import { SISTERS, orderRule, orderTitle, salePrice, saleTotal, type Order, type Produce } from './orders';

const $ = (id: string) => document.getElementById(id)!;
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const roman = (n: number) => ROMAN[n] ?? String(n);
const stars = (q: number) => ['', '★', '★★', '★★★'][q];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** The hover card's content: a name, what it does, and optionally the key that uses it. */
const tip = (title: string, text: string, key?: string) =>
  `data-tip-title="${esc(title)}" data-tip="${esc(text)}"${key ? ` data-tip-key="${esc(key)}"` : ''}`;

/** Each family has a colour, drawn as a band along the foot of a card, so it reads without a word. */
const FAMILY_COLOR: Record<string, string> = { Root: '#a8743a', Greens: '#5f7d3f', Fruit: '#b0473a', Field: '#c9a040' };
/** The four seasons' marks, lit for the seasons a crop grows in. */
const SEASON_GLYPH = ['❀', '☀', '❦', '❅'];
const seasonMarks = (crop: CropId) => `<span class="seasons" aria-hidden="true">${SEASON_GLYPH
  .map((g, i) => `<i class="s${i} ${(CROPS[crop].seasons as readonly number[]).includes(i) ? 'on' : ''}">${g}</i>`).join('')}</span>`;
/** Growing days as dots, so a quick crop and a slow one look different at a glance. */
const dayPips = (n: number) => `<span class="pips" aria-hidden="true">${'<i></i>'.repeat(n)}</span>`;

/** Line icons for the HUD's small buttons, drawn in the current text colour. */
const ICONS = {
  book: '<path d="M10 5.2C8 3.7 5.4 3.4 2.8 4v11.6c2.6-.6 5.2-.3 7.2 1.2 2-1.5 4.6-1.8 7.2-1.2V4c-2.6-.6-5.2-.3-7.2 1.2z"/><path d="M10 5.2v11.6"/>',
  help: '<circle cx="10" cy="10" r="7.5"/><path d="M7.6 7.8a2.5 2.5 0 1 1 3.3 2.4c-.6.3-.9.7-.9 1.4v.5"/><circle cx="10" cy="14.4" r=".5" class="fill"/>',
  farmer: '<path d="M3.5 8.2h13M6.4 8.2c0-2.7 1.5-4.6 3.6-4.6s3.6 1.9 3.6 4.6"/><circle cx="10" cy="10.8" r="2.5"/><path d="M4.6 18c.6-2.9 2.8-4.5 5.4-4.5s4.8 1.6 5.4 4.5"/>',
  sound: '<path d="M3 8h3l4-3.5v11L6 12H3z"/><path d="M13 7.6a3.4 3.4 0 0 1 0 4.8M15.2 5.4a6.5 6.5 0 0 1 0 9.2"/>',
  soundOff: '<path d="M3 8h3l4-3.5v11L6 12H3z"/><path d="M13.5 8l4 4M17.5 8l-4 4"/>',
  music: '<path d="M7.5 14.5V4.8l8-1.6v9.6"/><circle cx="5.6" cy="14.6" r="1.9"/><circle cx="13.6" cy="12.8" r="1.9"/>',
  musicOff: '<path d="M7.5 14.5V4.8l8-1.6v9.6"/><circle cx="5.6" cy="14.6" r="1.9"/><circle cx="13.6" cy="12.8" r="1.9"/><path d="M3 3l14 14"/>',
};
const icon = (k: keyof typeof ICONS) => `<svg viewBox="0 0 20 20" aria-hidden="true">${ICONS[k]}</svg>`;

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

function seedCard(s: Seed, i: number, opts: { selected?: boolean; act?: string; price?: string; mini?: boolean; key?: string | number; asleep?: boolean; count?: number } = {}) {
  const c = CROPS[s.crop];
  if (i === 0) dealing = 0;
  const deal = opts.act === 'seed' && !dealt.has(s.uid);
  if (deal) dealt.add(s.uid);
  const about = `${c.family} family. Grows in ${seasonList(c.id)}. Ripe in ${c.days} day${c.days > 1 ? 's' : ''}${c.regrow ? `, then regrows every ${c.regrow}` : ''}. Sells for $${c.price}.${s.edition !== 'none' ? ' ' + EDITION_TEXT[s.edition] : ''}${opts.asleep ? ' Out of season: it waits in the Pouch.' : ''}`;
  const key = opts.key ?? (opts.act === 'seed' && i < 9 ? i + 1 : undefined);
  return card(`seed ed-${s.edition} ${opts.selected ? 'sel' : ''} ${opts.mini ? 'mini' : ''}${deal ? ' deal' : ''}${opts.asleep ? ' asleep' : ''}`,
    `style="--c:${c.color};--fam:${FAMILY_COLOR[c.family]}${deal ? `;--d:${dealing++}` : ''}" ${tip(c.name, about)} ${opts.act === 'seed' ? `aria-pressed="${!!opts.selected}"` : ''}`, `
    ${orb(c.id)}
    <span class="name ${c.name.length > 8 ? 'long' : ''}">${c.name}</span>
    <span class="meta">${dayPips(c.days)}${c.regrow ? '<span class="regrow" aria-hidden="true">↻</span>' : ''}<span class="yv">$${c.price}</span></span>
    <span class="fam">${c.family}</span>
    ${opts.mini ? '' : seasonMarks(c.id)}
    <span class="sr-only">${about}</span>
    ${s.edition !== 'none' ? `<span class="ed">${s.edition}</span>` : ''}
    ${opts.count && opts.count > 1 ? `<span class="count" aria-hidden="true">×${opts.count}</span>` : ''}
    ${keyBadge(key)}
    ${opts.price ? `<span class="price">${opts.price}</span>` : ''}`, opts.act, `data-i="${i}"`);
}

/** A produce card. `price` is what it sells for here, heirlooms included. */
function produceCard(p: Produce, price: number, opts: { order?: number; act?: string } = {}) {
  const c = CROPS[p.crop];
  return card(`produce q${p.quality} ${opts.order ? 'sel' : ''}`,
    `style="--c:${c.color};--fam:${FAMILY_COLOR[c.family]}" ${tip(c.name, `${QUALITY_NAME[p.quality]} quality. ${c.family} family. Sells for $${price}.`)} data-uid="${p.uid}"
     ${opts.act === 'pick' ? `aria-pressed="${!!opts.order}"` : ''}`, `
    ${orb(c.id)}
    <span class="name ${c.name.length > 8 ? 'long' : ''}">${c.name}</span>
    <span class="stars">${stars(p.quality) || '&nbsp;'}</span>
    <span class="meta"><span class="yv">$${price}</span></span>
    <span class="sr-only">${c.family}</span>
    ${keyBadge(opts.order || undefined)}`, opts.act);
}

function heirloomCard(id: HeirloomId, i: number, opts: { act?: string; price?: string; key?: string } = {}) {
  const c = HEIRLOOMS[id];
  return card('heirloom', '', `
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

/** The mark on a button that leads to something unread in the Almanac. */
const newDot = (show: boolean) => (show ? '<i class="new-dot" aria-hidden="true"></i><span class="sr-only">, new entries</span>' : '');

/** A small round HUD button: an icon, its name for screen readers, its key in the hover card. */
function iconButton(act: string, ic: keyof typeof ICONS, name: string, key: string, pressed?: boolean, fresh = false) {
  return `<button type="button" class="icon-btn" data-act="${act}" aria-label="${name}${fresh ? ', new entries' : ''}" ${pressed === undefined ? '' : `aria-pressed="${pressed}"`}
    ${tip(name, fresh ? 'New entries to see.' : '', key)}>${icon(ic)}${newDot(fresh)}</button>`;
}

// ---------------------------------------------------------------- panels

/** The first morning of a run teaches its controls; after that the hints step aside. */
const firstDay = (g: Game) => g.dayCount <= 1;

/** The order's swatch: its crop's colour, its family's, or a blend for mixed orders. */
function orderSwatch(o: Order) {
  const colors = o.kind === 'crop' ? [CROPS[o.crop!].color]
    : o.kind === 'family' ? [FAMILY_COLOR[o.family!]]
    : o.kind === 'sisters' ? SISTERS.map(c => CROPS[c].color)
    : Object.values(FAMILY_COLOR);
  const bg = colors.length === 1 ? colors[0] : `conic-gradient(${colors.join(', ')}, ${colors[0]})`;
  return `<i class="dot" style="background:${bg}" aria-hidden="true"></i>`;
}
const orderTip = (o: Order) => tip(orderTitle(o),
  `${orderRule(o)} Pays $${o.reward}${o.seed ? ` and a ${CROPS[o.seed].name} seed` : ''}.${o.filled ? ' Filled.' : ' Fill it at the Shipping Bin.'}`);

/** The touch layout keeps the week's orders in its slim HUD line; a desktop puts them atop the right column. */
const touchLayout = () => document.documentElement.classList.contains('touch');

/** The week's heading, its weather and its orders: in the HUD on touch, atop the right column on a desktop. */
function board(g: Game) {
  const wx = WEATHER[g.weather];
  const orders = g.orders.map(o => `<li class="order ${o.filled ? 'filled' : ''}" ${orderTip(o)}>${orderSwatch(o)}
    <span class="nm">${orderTitle(o)}</span> ${o.seed ? '<span class="gift" aria-label="and a seed">✿</span> ' : ''}<b>${o.filled ? '✓' : `$${o.reward}`}</b></li>`).join('');
  return `
    <div class="board">
      <div class="q-head"><span><span class="wx wx-${wx.id}" ${tip(wx.name, `${wx.text}. The weather changes with the week.`)}>${wx.glyph}<span class="sr-only"> ${wx.name}.</span></span> Week ${roman(g.week)} · ${SEASON_NAMES[seasonIdx(g)]}</span>
        <span class="earned" ${tip('This week', `$${g.weekEarned} earned from sales and orders.`)}>+$${g.weekEarned}</span></div>
      <ul class="order-list" aria-label="This week's orders">${orders}</ul>
    </div>`;
}

function renderHud(g: Game) {
  const frac = Math.min(1, g.minutes / dayLength(g));
  const days = Array.from({ length: TUNING.weekDays }, (_, i) =>
    `<i class="${i + 1 < g.dayInWeek ? 'past' : i + 1 === g.dayInWeek ? 'now' : ''}"></i>`).join('');
  const hoursLeft = Math.max(0, Math.floor((dayLength(g) - g.minutes) / 60));
  const left = hoursLeft ? `${hoursLeft}h until bed at 2 am.` : 'Bed at 2 am, very soon.';
  const drawer = !!document.getElementById('app')?.classList.contains('drawer-open');
  $('hud').innerHTML = `
    <div class="brand">Yield</div>
    ${touchLayout() ? board(g) : ''}
    <div class="clock" ${tip(`Day ${g.dayInWeek} of ${TUNING.weekDays}`, `${left} The clock pauses while a panel is open.`)}>
      <div class="time">${clockText(g)}</div>
      <div class="daybar"><i style="width:${(1 - frac) * 100}%"></i></div>
      <div class="days" aria-label="Day ${g.dayInWeek} of ${TUNING.weekDays}">${days}</div>
    </div>
    <div class="res">
      <span class="can ${g.can === 0 ? 'dry' : ''}" ${tip('Watering can', `${g.can} of ${canSize(g)} left. Refill at the well or the pond.`)}>
        <svg viewBox="0 0 12 16" aria-hidden="true"><path d="M6 1C4 5 1.5 7.6 1.5 10.5a4.5 4.5 0 0 0 9 0C10.5 7.6 8 5 6 1z"/></svg><b>${g.can}</b><span class="sr-only"> water in the can</span></span>
      <span class="money" ${tip('Purse', 'Earned at the Shipping Bin, spent at the Traveling Cart.')}>$<b>${g.money}</b></span>
      <span class="hud-menu">
        ${iconButton('almanac', 'book', 'Almanac', 'B', undefined, g.almanac.fresh.length > 0)}
        ${iconButton('help', 'help', 'Help', 'H')}
        ${iconButton('farmer', 'farmer', 'Your farmer', 'C')}
        ${iconButton('mute', isMuted() ? 'soundOff' : 'sound', 'Sound', 'M', !isMuted())}
        ${iconButton('music', isMusicOn() ? 'music' : 'musicOff', 'Music', 'N', isMusicOn())}
      </span>
      <button class="drawer-btn touch-only" data-act="drawer" aria-expanded="${drawer}">☰ Satchel${newDot(g.almanac.fresh.length > 0)}</button>
    </div>`;
}

/** An heirloom, forecast or fixture as a glyph tile, or a little picture where one is drawn. Its
 *  words live in the hover card, and in the drawer on a touch screen, where there is no hover. */
function tile(cls: string, glyph: string, name: string, text: string,
  opts: { act?: string; i?: number; key?: string; extra?: string; art?: string | null; data?: string } = {}) {
  const pic = opts.art ? `<span class="glyph art" style="background-image:url(${opts.art})" aria-hidden="true"></span>`
    : `<span class="glyph" aria-hidden="true">${glyph}</span>`;
  const inner = `${pic}
    <span class="body"><b>${name}</b><small>${text}</small></span>${opts.key ? `<span class="key">${opts.key}</span>` : ''}${opts.extra ?? ''}`;
  const attrs = `class="tile ${cls}" ${tip(name, text, opts.key)}`;
  return opts.act
    ? `<button type="button" ${attrs} data-act="${opts.act}" ${opts.i === undefined ? '' : `data-i="${opts.i}"`} ${opts.data ?? ''}>${inner}</button>`
    : `<div ${attrs}>${inner}</div>`;
}
const emptyTile = (cls: string) => `<div class="tile empty ${cls}" aria-hidden="true"></div>`;

// Hard Frost destroys a seed for good, so it waits for a second press on the same seed.
let frost: { slot: number; uid: number } | null = null;
export const frostArmed = () => frost;
export function armFrost(a: { slot: number; uid: number } | null) { frost = a; }

/** A work bought from the keyboard waits for the same key again: two of them also walk and act. */
let workWaiting: number | null = null;
export const workAsked = () => workWaiting;
export function askWork(i: number | null) { workWaiting = i; }
export const WORK_KEYS = ['Q', 'W', 'E', 'R'];

// Sell all waits for a yes before it empties the basket.
let sellAllWaiting = false;
export const sellAllAsked = () => sellAllWaiting;
export function askSellAll(on: boolean) { sellAllWaiting = on; }

/** A basket row's picture: the ripe crop where it can be drawn, else its coloured dot. */
const tallyPic = (id: CropId) => {
  const url = cropIcon(id);
  return url ? `<i class="dot art" style="background-image:url(${url})"></i>` : '<i class="dot"></i>';
};

/** The basket grouped by crop, most plentiful first: the counts are what orders ask for. */
function basketTally(g: Game) {
  const groups = new Map<CropId, Produce[]>();
  for (const p of g.basket) {
    const list = groups.get(p.crop);
    if (list) list.push(p); else groups.set(p.crop, [p]);
  }
  const rows = [...groups.values()].sort((a, b) => b.length - a.length || CROPS[b[0].crop].price - CROPS[a[0].crop].price);
  const head = `<div class="label">Basket <span class="count">${g.basket.length}/${basketSize(g)}</span></div>`;
  if (!rows.length) return `${head}<p class="muted">Empty${firstDay(g) ? '. Harvest ripe crops, then sell them at the bin' : ''}.</p>`;
  return `${head}<ul class="tally">${rows.map(r => {
    const c = CROPS[r[0].crop];
    const q = r.filter(p => p.quality).sort((a, b) => b.quality - a.quality)
      .map(p => `<span class="q${p.quality}" title="${QUALITY_NAME[p.quality]}">${stars(p.quality)}</span>`).join(' ');
    return `<li style="--c:${c.color}" ${tip(c.name, `${c.family} family. Sells for $${c.price} at Normal quality.`)}>${tallyPic(c.id)}<span class="nm">${c.name}</span><b>×${r.length}</b><span class="stars">${q}</span></li>`;
  }).join('')}</ul>`;
}

function renderRight(g: Game) {
  const heirlooms = g.heirlooms.map(id => tile('heirloom', HEIRLOOMS[id].glyph, HEIRLOOMS[id].name, HEIRLOOMS[id].text));
  const armedTarget = frost ? g.hand.find(s => s.uid === frost!.uid) : undefined;
  const fc = Array.from({ length: TUNING.forecastSlots }, (_, i) => {
    const id = g.forecasts[i];
    if (!id) return emptyTile('forecast');
    const armed = frost?.slot === i && armedTarget;
    return tile(`forecast ${armed ? 'armed' : ''}`, FORECASTS[id].glyph, FORECASTS[id].name, FORECASTS[id].text, { act: 'forecast', i, key: i ? 'X' : 'Z' });
  });
  const armedNote = frost && armedTarget
    ? `<p class="armed-note" role="status">Press ${frost.slot ? 'X' : 'Z'} again to remove ${CROPS[armedTarget.crop].name} for good</p>` : '';
  const kinds = shedKinds(g);
  const shed = kinds.map(f => {
    const next = f === g.placing;
    return tile(`fixture ${next ? 'next' : ''}`, FIXTURES[f].glyph, FIXTURES[f].name,
      `${FIXTURES[f].text}.${next ? ' R places it' : ' Choose it, then R places it'}${kinds.length > 1 ? '; T steps through the shed' : ''}. U lifts it again.`,
      { act: 'placing', data: `data-id="${f}" aria-pressed="${next}"`, key: next ? 'R' : undefined, art: fixtureIcon(f),
        extra: `<span class="count" aria-label="${g.shed[f]} in the shed">${g.shed[f]}</span>` });
  });
  const stores = [
    `<span ${tip('Compost', `${g.compostLeft} charge${g.compostLeft === 1 ? '' : 's'} left this week. Turn spare seeds or produce into fertiliser at the heap.`)}><i aria-hidden="true">♻</i><b>${g.compostLeft}</b><span class="sr-only"> compost charges</span></span>`,
    g.fertiliser ? `<span ${tip('Fertiliser', 'Fertilised soil grows Silver, then Gold, produce.', 'F')}><i aria-hidden="true">✱</i><b>${g.fertiliser}</b><span class="sr-only"> fertiliser</span></span>` : '',
  ].join('');
  $('right').innerHTML = `
    <button class="book-open touch-only" data-act="almanac">Almanac ${countFound(g.almanac, ALL_ENTRIES)}/${ENTRY_COUNT}${newDot(g.almanac.fresh.length > 0)}</button>
    ${touchLayout() ? '' : board(g)}
    <section class="plate kit">
      ${heirlooms.length ? `<div class="label">Heirlooms</div><div class="tiles heirlooms">${heirlooms.join('')}</div>` : ''}
      <div class="label">Forecasts</div>
      <div class="tiles forecasts">${fc.join('')}</div>
      ${armedNote}
      ${shed.length ? `<div class="label">The shed</div><div class="tiles fixtures">${shed.join('')}</div>` : ''}
      <div class="stores">${stores}</div>
    </section>
    <section class="plate basket">${basketTally(g)}</section>
    <div class="menu touch-only">
      <button data-act="pouch">Pouch</button>
      <button data-act="help">Help</button>
      ${muteButton()}
      <button data-act="music" aria-pressed="${isMusicOn()}">Music ${isMusicOn() ? 'on' : 'off'}</button>
      <button data-act="farmer">Farmer</button>
      <button data-act="restart">New farm</button>
    </div>`;
}

/** On a desktop these float over the field: the clock, the purse, the side panel and the seed hand. */
const FLOATING = ['#hud .clock', '#hud .res', '#right', '#tray .hand'];

/** Any floating panel fades while the farmer walks behind it, so they are never lost under one. */
function fadeOver(g: Game) {
  const stage = $('stage').getBoundingClientRect();
  const on = !touchLayout() && stage.width > 0;
  // where the farmer stands on the page, and how far around them to keep clear
  const k = stage.width / viewSize.w;
  const fx = stage.left + ((g.player.x + 0.5) * TILE - viewAt.x) * k;
  const fy = stage.top + ((g.player.y + 0.3) * TILE - viewAt.y) * k;
  const near = TILE * 0.8 * k;
  for (const sel of FLOATING) {
    const el = document.querySelector<HTMLElement>(sel);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    el.classList.toggle('behind', on && fx > r.left - near && fx < r.right + near && fy > r.top - near && fy < r.bottom + near);
  }
}

/**
 * A tag at the facing tile saying what E will do. It sits above the tile, or below it when the
 * player faces down and stands above it.
 */
export function renderActionTag(g: Game) {
  fadeOver(g);
  const el = $('action-tag');
  const a = g.phase === 'farm' && !g.modal ? previewAction(g) : null;
  el.hidden = !a;
  if (!a) return;
  const f = facingTile(g);
  // placed in the view, so the tag stays in sight at the edge of it
  const vw = viewSize.w / TILE, vh = viewSize.h / TILE; // the view's size, in tiles
  const x = f.x - viewAt.x / TILE, y = f.y - viewAt.y / TILE;
  const below = g.player.facing === 'down' || y <= 0;
  el.className = `${a.kind} ${below ? 'below' : 'above'}`;
  el.style.left = `${Math.min(88, Math.max(12, ((x + 0.5) / vw) * 100))}%`;
  el.style.top = `${(Math.min(vh, Math.max(0, below ? y + 1 : y)) / vh) * 100}%`;
  const html = `<kbd>E</kbd> ${a.label}`;
  if (el.innerHTML !== html) el.innerHTML = html;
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
  const placed = fixtureAt(g, x, y);
  const extra = [
    g.fertiliser > 0 ? `<button data-act="fertilise">Fertilise <b>${g.fertiliser}</b></button>` : '',
    g.placing ? `<button data-act="place">Place ${FIXTURES[g.placing].glyph}</button>` : '',
    placed ? `<button data-act="untill">Lift ${FIXTURES[placed.id].glyph}</button>` : '',
    !placed && plot?.tilled && !plot.crop ? '<button data-act="untill">Un-till</button>' : '',
    plot?.crop && isDormant(g, plot.crop) ? '<button data-act="untill">Pull up</button>' : '',
  ].join('');
  el.innerHTML = `
    ${extra ? `<div class="pad-extra">${extra}</div>` : ''}
    <button class="pad-act ${a?.kind ?? 'none'}" data-act="act">
      <span>${a ? a.label : 'Act'}</span>
    </button>`;
}

/** How many seeds of a card's crop and edition the Pouch holds. */
const heldOf = (g: Game, s: Seed) => g.pouch.filter(x => x.crop === s.crop && x.edition === s.edition).length;

function renderTray(g: Game) {
  $('tray').innerHTML = `
    <div class="hand" aria-label="Seeds to plant">
      <div class="cards">${g.hand.length ? g.hand.map((s, i) => seedCard(s, i, { selected: i === g.selected, act: 'seed', mini: true, count: heldOf(g, s) })).join('') : '<span class="muted">No seeds to sow. The store in town sells them by the packet.</span>'}</div>
      ${firstDay(g) && g.hand.length ? '<p class="hint keys-only">Press 1–9 or click to choose a seed, then E to plant it</p>' : ''}
      <button type="button" class="pouchbtn" data-act="pouch" aria-label="Open the Seed Pouch: ${g.pouch.length} seeds"
        ${tip('Seed Pouch', `${g.pouch.length} seed${g.pouch.length === 1 ? '' : 's'} in all, those out of season among them. Opens your Pouch.`, 'P')}>⚘</button>
    </div>`;
}

// ---------------------------------------------------------------- overlays

function sortBar() {
  return `<div class="sorts"><span>Sort by</span>${(Object.keys(SORTS) as SortMode[]).map(m => {
    const on = m === sortMode();
    return `<button data-act="sort" data-sort="${m}" aria-pressed="${on}" ${on ? 'class="on"' : ''}>${SORTS[m]}</button>`;
  }).join('')}</div>`;
}

/** One order on the bin's board, with a button that fills it when the picked produce matches. */
function orderRow(o: Order, i: number, ready: boolean) {
  return `<li class="order ${o.filled ? 'filled' : ''} ${ready ? 'ready' : ''}" ${orderTip(o)}>
    ${orderSwatch(o)}<span class="body"><b>${orderTitle(o)}</b><small>${orderRule(o)}</small></span>
    ${o.filled ? '<span class="done">Filled</span>'
      : `<button data-act="fill" data-i="${i}" ${ready ? 'class="primary"' : 'disabled'}>Fill · $${o.reward}${o.seed ? ' ✿' : ''}</button>`}
  </li>`;
}

/** One crop on the store's seed shelf: how many seeds you hold, and a button to buy a packet. */
function seedRow(g: Game, id: CropId) {
  const c = CROPS[id], price = packetPrice(id);
  const held = g.pouch.filter(s => s.crop === id).length;
  return `<li style="--c:${c.color}" ${tip(c.name, `${c.family} family. Ripe in ${c.days} day${c.days > 1 ? 's' : ''}${c.regrow ? `, then regrows every ${c.regrow}` : ''}. Sells for $${c.price}.`)}>
    ${tallyPic(c.id)}<span class="nm">${c.name}</span><b>×${held}</b>
    <button type="button" data-act="buySeeds" data-crop="${id}" aria-label="Buy a packet of ${c.name} seed for $${price}" ${g.money >= price ? '' : 'disabled'}>$${price}</button></li>`;
}

function shipModal(g: Game) {
  const sel = selectedProduce(g);
  const coins = saleTotal(sel, g.heirlooms, sellBonus(g));
  const ready = fillable(g);
  const first = ready.length ? g.orders[ready[0]] : null;
  const cards = g.basket.length ? sortProduce(g.basket, sortMode()).map(p => {
    const order = g.shipSel.indexOf(p.uid) + 1;
    return produceCard(p, priceOf(g, p), { order: order || undefined, act: 'pick' });
  }).join('') : '<span class="muted">Your basket is empty. Harvest something first.</span>';
  const sell = `<button ${first ? '' : 'class="primary"'} data-act="sellProduce" ${sel.length ? '' : 'disabled'}>${sel.length ? `Sell ${sel.length} for $${coins}` : 'Sell'}${first ? '' : ' <kbd>Enter</kbd>'}</button>`;
  const buttons = sellAllAsked() && g.basket.length
    ? `<p class="ask" role="alert">Sell all ${g.basket.length} for <b>$${saleTotal(g.basket, g.heirlooms, sellBonus(g))}</b>?</p>
          <button class="primary" data-act="sellAll">Yes, sell all <kbd>Enter</kbd></button>
          <button data-act="keepAll">Keep them <kbd>Esc</kbd></button>`
    : `${first ? `<button class="primary" data-act="fill" data-i="${ready[0]}">Fill: ${orderTitle(first)} · $${first.reward} <kbd>Enter</kbd></button>` : ''}
          ${sell}
          <button data-act="askSellAll" ${g.basket.length ? '' : 'disabled'}>Sell all</button>
          <button data-act="close">Leave <kbd>Esc</kbd></button>`;
  return `<div class="modal ship">
    <div class="kicker">The Shipping Bin</div>
    <h2>Sell, or fill an order</h2>
    <p class="muted">Pick produce to sell it for coins, or pick exactly what an order asks for: orders pay more.${sellBonus(g) ? ` <b>Market week:</b> everything sells for $${sellBonus(g)} more.` : ''}</p>
    <div class="ship-grid">
      <div>
        ${g.basket.length > 1 ? sortBar() : '<div class="sorts"></div>'}
        <div class="cards">${cards}</div>
        <div class="actions">
          ${buttons}
        </div>
      </div>
      <div class="side">
        <div class="label">This week's orders</div>
        <ul class="order-rows">${g.orders.map((o, i) => orderRow(o, i, ready.includes(i))).join('')}</ul>
      </div>
    </div>
  </div>`;
}

/** A thing for the farm, as a ware card: its picture, name and price. */
function wareCard(g: Game, id: FixtureId, cost: number) {
  const f = FIXTURES[id];
  return card(`ware ${g.money >= cost ? '' : 'poor'}`, tip(f.name, `${f.text}.${f.per > 1 ? ` A bundle of ${f.per}.` : ''}`),
    `${art(fixtureIcon(f.id), f.glyph)}<span class="name">${f.name}</span>${f.per > 1 ? `<span class="per">×${f.per}</span>` : ''}
    <span class="price">$${cost}</span><span class="sr-only">${f.text}</span>`, 'buyFixture', `data-id="${f.id}"`);
}

/** The store in town: seeds by the packet, and the things for the farm that are always in stock. */
function storeModal(g: Game) {
  return `<div class="modal store">
    <div class="kicker">Seeds &amp; Sundries</div>
    <h2>The Store</h2>
    <div class="tally-row"><div class="purse">Purse <b>$${g.money}</b></div></div>
    <div class="ship-grid">
      <div>
        <h4>For the farm</h4>
        <p class="muted">Take them home to the shed, then place them with <kbd>R</kbd>.</p>
        <div class="cards homestead">${storeStock().map(it => wareCard(g, it.id, it.cost)).join('')}</div>
      </div>
      <div class="side">
        <div class="label">Seed shelf · packets of ${TUNING.packet}</div>
        <ul class="shelf">${seasonCrops(seasonIdx(g)).map(c => seedRow(g, c)).join('')}</ul>
        <p class="muted">A packet fetches about half what its seeds would grow into.</p>
      </div>
    </div>
    <div class="actions"><button data-act="close" class="primary">Leave <kbd>Esc</kbd></button></div>
  </div>`;
}

function compostModal(g: Game) {
  return `<div class="modal compost">
    <div class="kicker">The Compost Heap</div>
    <h2>Rot is a kind of wealth</h2>
    <p class="muted">Charges left this week <b>${g.compostLeft}</b>. Each seed or produce you compost becomes one fertiliser, and is gone. Or save a seed from produce, for no charge: one produce, one seed.</p>
    <h4>Seeds</h4>
    <div class="cards">${g.hand.map((s, i) => seedCard(s, i, { act: 'compostSeed', count: heldOf(g, s) })).join('') || '<span class="muted">No seeds.</span>'}</div>
    <h4>Basket, to compost</h4>
    <div class="cards">${g.basket.map(p => produceCard(p, priceOf(g, p), { act: 'compostProduce' })).join('') || '<span class="muted">Empty.</span>'}</div>
    <h4>Basket, to save as a seed</h4>
    <div class="cards">${g.basket.map(p => produceCard(p, priceOf(g, p), { act: 'saveSeed' })).join('') || '<span class="muted">Empty.</span>'}</div>
    <div class="actions"><button data-act="close">Done <kbd>Esc</kbd></button></div>
  </div>`;
}

function sleepModal(g: Game) {
  const dry = g.plots.filter(p => p.crop && !p.crop.ripe && !p.watered && !isDormant(g, p.crop)).length;
  const last = g.dayInWeek >= TUNING.weekDays;
  const open = g.orders.filter(o => !o.filled).length;
  return `<div class="modal small">
    <div class="kicker">The Farmhouse</div>
    <h2>${last ? 'Sleep, and meet the Cart' : 'End the day?'}</h2>
    ${dry ? `<p>${dry} unwatered crop${dry > 1 ? 's' : ''} will not grow tonight.</p>` : ''}
    ${last && open ? `<p class="muted">${open} order${open > 1 ? 's' : ''} still open. Unfilled orders lapse quietly; a new board comes with the week.</p>` : ''}
    <div class="actions"><button class="primary" data-act="sleep">Sleep <kbd>Enter</kbd></button><button data-act="close">Stay up <kbd>Esc</kbd></button></div>
  </div>`;
}

function restartModal() {
  return `<div class="modal small">
    <div class="kicker">A fresh almanac</div>
    <h2>Abandon this farm?</h2>
    <p>Your saved farm and its Almanac are replaced by new ones. This cannot be undone.</p>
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
    <p class="muted">Looks only, kept for every farm.</p>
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
        <p><b>Seeds</b> live in your Pouch, and the tray offers every kind that grows this season, with how many you hold. Planting uses one. Buy more by the packet at the store in town, a walk west along the lane, or save a seed from produce at the compost heap. Water what you plant daily, and harvest when ripe.</p>
        <p><b>Sell anything</b> at the Shipping Bin. Better quality fetches more.</p>
        <p><b>Orders</b> come with each week: a few requests, such as three Carrots or the Three Sisters. Fill one at the bin for more than the produce would sell for. Unfilled orders simply lapse.</p>
        <p><b>The clock runs</b> from 6 am to 2 am, about 14 real minutes, and stops while a panel is open. The sun sets at 8 pm and the lamps come on. At 2 am you head home to sleep, or go to bed early at the farmhouse door.</p>
        <p><b>Seasons</b> turn every ${TUNING.weeksPerSeason} weeks, each with its own crops. You draw only seeds in season; the rest wait in your Pouch. A crop caught out of season sleeps in the ground until its season returns, and each new season brings a bundle of its seeds.</p>
        <p><b>Weather</b> changes with the week: showers that water for you, warm spells, long days, market weeks. None of it does harm.</p>
        <p>Each year ends with the <b>harvest fair</b>, a look back at the year and a prize. Then the farm carries on. At the fair you may also host a feast, which decks the farm and earns nothing.</p>
        <p><b>Compost</b> spare seeds or produce for fertiliser. Fertilised soil grows Silver, then Gold, produce.</p>
        <p>The <b>Almanac</b> records every crop at every quality, every kind of order you fill and every heirloom. Complete a set and a keepsake for the farm waits in your shed.</p>
        <p>The <b>store</b> in town, west along the lane past the road, sells seeds by the packet and things for the farm: Sprinklers, stepping stones, fences, flowers. Each weekend the <b>Traveling Cart</b> calls with Heirlooms to keep and seed and forecast packs. It can clear the bramble meadows, too, on the farm's four screens, and build <b>Works</b>: improvements to the farm that earn nothing.</p>
        <p><b>Place</b> what you buy on grass or untilled field, and lift it again whenever you like. Nothing is spent.</p>
        <p class="keys-only"><b>Hover</b> any card, heirloom, number or button to read what it does.</p>
      </div>
      <table class="keys touch-only">
        <tr><td>Drag on the left</td><td>Walk. A small push only turns you to face a tile.</td></tr>
        <tr><td>Big button</td><td>Till, plant, water, harvest, use. It names what it will do.</td></tr>
        <tr><td>Small buttons</td><td>Fertilise, place or lift, un-till or pull up, when you can</td></tr>
        <tr><td>Seed cards</td><td>Tap to select</td></tr>
        <tr><td>☰ Satchel</td><td>The Almanac, heirlooms, forecasts, the shed, basket, pouch</td></tr>
      </table>
      <table class="keys keys-only">
        <tr><td><kbd>WASD</kbd> / arrows</td><td>Walk</td></tr>
        <tr><td><kbd>E</kbd> / <kbd>Space</kbd></td><td>Till, plant, water, harvest, use</td></tr>
        <tr><td><kbd>F</kbd></td><td>Fertilise the plot ahead</td></tr>
        <tr><td><kbd>R</kbd> / <kbd>T</kbd></td><td>Place from the shed / choose what to place</td></tr>
        <tr><td><kbd>U</kbd></td><td>Lift what you placed, un-till an empty plot, or pull up a sleeping crop</td></tr>
        <tr><td><kbd>1</kbd>–<kbd>9</kbd> / <kbd>Tab</kbd></td><td>Select seed</td></tr>
        <tr><td><kbd>Q</kbd></td><td>Redraw your hand, once a day</td></tr>
        <tr><td><kbd>Z</kbd> / <kbd>X</kbd></td><td>Use forecast</td></tr>
        <tr><td><kbd>P</kbd></td><td>Seed Pouch</td></tr>
        <tr><td><kbd>B</kbd></td><td>The Almanac</td></tr>
        <tr><td><kbd>C</kbd></td><td>Dress your farmer</td></tr>
        <tr><td><kbd>M</kbd></td><td>Sound on / off</td></tr>
        <tr><td><kbd>N</kbd></td><td>Music on / off</td></tr>
        <tr><td><kbd>Esc</kbd></td><td>Close</td></tr>
      </table>
    </div>
    <div class="actions"><button class="primary" data-act="close">Understood <kbd>Esc</kbd></button><button data-act="restart">New farm</button></div>
    <p class="version">Yield ${versionText()}</p>
  </div>`;
}

const cropOrder = Object.keys(CROPS);

/** Seeds of one crop and edition, as one stack. */
function stacks(seeds: Seed[]) {
  const out = new Map<string, { seed: Seed; count: number }>();
  for (const s of seeds) {
    const k = `${s.crop}:${s.edition}`;
    const st = out.get(k);
    if (st) st.count++; else out.set(k, { seed: s, count: 1 });
  }
  return [...out.values()];
}

/** The Pouch: this season's seeds first, then the ones waiting for their season, dimmed. Like seeds stack. */
function pouchModal(g: Game) {
  const order = cropOrder;
  const now = seasonIdx(g);
  const sorted = [...g.pouch].sort((a, b) => order.indexOf(a.crop) - order.indexOf(b.crop));
  const awake = sorted.filter(s => inSeason(s.crop, now)), asleep = sorted.filter(s => !inSeason(s.crop, now));
  return `<div class="modal pouch">
    <div class="kicker">Your Seed Pouch · ${g.pouch.length} seeds</div>
    <h2>Your Seed Pouch</h2>
    <div class="cards wrap">${stacks(awake).map((st, i) => seedCard(st.seed, i, { count: st.count })).join('')}
      ${asleep.length ? `<h4 class="asleep-head">Waiting for their season · ${asleep.length}</h4>${stacks(asleep).map((st, i) => seedCard(st.seed, i, { asleep: true, count: st.count })).join('')}` : ''}</div>
    <div class="actions"><button class="primary" data-act="close">Close <kbd>Esc</kbd></button></div>
  </div>`;
}

// ---------------------------------------------------------------- the almanac

const ALL_ENTRIES = PAGE_IDS.flatMap(p => PAGES[p].entries);

/** Which page the book lies open at, and what was last tapped. Neither is part of the farm. */
let bookPage: PageId = 'crops';
let picked: string | null = null;
export function turnTo(page: PageId) { bookPage = page; picked = null; }
export function turnPage(step: number) {
  turnTo(PAGE_IDS[(PAGE_IDS.indexOf(bookPage) + step + PAGE_IDS.length) % PAGE_IDS.length]);
}
/** Open at the first page with something new, else where the book was left. */
export function openBook(g: Game) {
  turnTo(PAGE_IDS.find(p => PAGES[p].entries.some(e => g.almanac.fresh.includes(e))) ?? bookPage);
}
/** A touch screen has no hover: a tap puts an item's words under the page. */
export function pickEntry(id: string) { picked = id; }

/** One thing on a page: its name, and what to say about it. */
interface Note { title: string; text: string }

const dated = (season: number) => (season
  ? `${SEASON_NAMES[(season - 1) % 4]}, Year ${roman(yearOfSeason(season))}`
  : 'before the book was begun');
const foundText = (g: Game, id: EntryId) => `First found ${g.almanac.found[id] ? 'in ' : ''}${dated(g.almanac.found[id]!)}.`;

const HOW_QUALITY = [
  'Harvest one.',
  'Harvest it from enriched soil.',
  'Harvest it from soil enriched twice.',
  'Grow an Iridium seed, or let the Lucky Clover lift a Gold harvest.',
];
const HOW_STAMP: Record<StampId, string> = {
  crop: 'Fill an order for several of one crop.', Root: 'Fill an order for Roots.', Greens: 'Fill an order for Greens.',
  Fruit: 'Fill an order for Fruit.', Field: 'Fill an order for Field crops.', sisters: 'Fill a Three Sisters order.',
  variety: 'Fill an order for different crops.',
};

function cropNote(g: Game, id: CropId): Note {
  const c = CROPS[id];
  const where = `${c.family} family. Grows in ${seasonList(id)}.`;
  if (!isFound(g.almanac, cropEntry(id, 0))) return { title: c.name, text: `Not yet harvested. ${where}` };
  const n = g.almanac.harvested[id];
  const marks = QUALITIES.map(q => {
    const e = cropEntry(id, q);
    return `${QUALITY_NAME[q]}: ${isFound(g.almanac, e) ? dated(g.almanac.found[e]!) : 'not yet'}.`;
  }).join(' ');
  return { title: c.name, text: `${where}${n ? ` ${n} harvested.` : ''} ${marks}` };
}
function markNote(g: Game, id: CropId, q: Quality): Note {
  const e = cropEntry(id, q);
  return { title: `${QUALITY_NAME[q]} ${CROPS[id].name}`, text: isFound(g.almanac, e) ? foundText(g, e) : `Not yet found. ${HOW_QUALITY[q]}` };
}
function stampNote(g: Game, s: StampId): Note {
  const e = orderEntry(s);
  return { title: STAMP_NAME[s], text: isFound(g.almanac, e) ? foundText(g, e) : `Not yet stamped. ${HOW_STAMP[s]}` };
}
function heirloomNote(g: Game, h: HeirloomId): Note {
  const e = heirloomEntry(h), def = HEIRLOOMS[h];
  return { title: def.name, text: `${def.text}. ${isFound(g.almanac, e) ? foundText(g, e) : 'Not yet found. The Traveling Cart sells it.'}` };
}
function setNote(g: Game, s: KeepsakeSet): Note {
  const have = countFound(g.almanac, s.entries);
  return {
    title: FIXTURES[s.keepsake].name,
    text: `${s.goal}: ${have} of ${s.entries.length}. ${g.almanac.keepsakes.includes(s.keepsake)
      ? 'Yours. It is in your shed or on your farm.' : 'Complete the set and it waits in your shed.'}`,
  };
}
/** The words for a tapped item: `crop:kale`, `order:sisters`, `heirloom:seedTin` or `set:chest`. */
function noteFor(g: Game, id: string): Note | null {
  const [kind, key] = id.split(':');
  if (kind === 'crop') return cropNote(g, key as CropId);
  if (kind === 'order') return stampNote(g, key as StampId);
  if (kind === 'heirloom') return heirloomNote(g, key as HeirloomId);
  const set = SETS.find(s => s.keepsake === key);
  return set ? setNote(g, set) : null;
}

/** One thing on a page, reachable by mouse, keyboard and finger alike. */
function bookItem(cls: string, id: string, note: Note, inner: string, style = '') {
  return `<button type="button" class="book-item ${cls}" data-act="entry" data-id="${id}" ${style ? `style="${style}"` : ''}
    ${tip(note.title, note.text)}>${inner}<span class="sr-only">${note.title}. ${note.text}</span></button>`;
}
/** A crop's picture, or its colour where the canvas can't be read back. */
const plantArt = (id: CropId) => {
  const url = cropIcon(id);
  return url ? `<i class="plant art" style="background-image:url(${url})"></i>` : `<i class="plant" style="--c:${CROPS[id].color}"></i>`;
};
const state = (g: Game, id: EntryId) => (isFound(g.almanac, id) ? `found${g.almanac.fresh.includes(id) ? ' fresh' : ''}` : 'unfound');

function cropsPage(g: Game) {
  return `<div class="book-page crops">${CROP_IDS.map(id => {
    const seals = QUALITIES.map(q => {
      const note = markNote(g, id, q);
      return `<i class="mark q${q} ${state(g, cropEntry(id, q))}" ${tip(note.title, note.text)}></i>`;
    }).join('');
    const fresh = QUALITIES.some(q => g.almanac.fresh.includes(cropEntry(id, q)));
    return bookItem(`specimen ${isFound(g.almanac, cropEntry(id, 0)) ? 'found' : 'unfound'}${fresh ? ' fresh' : ''}`, `crop:${id}`,
      cropNote(g, id), `${plantArt(id)}<span class="marks" aria-hidden="true">${seals}</span>`);
  }).join('')}</div>`;
}

/** What is pressed into each order's wax: the crops it asks for, or ones that stand for them. */
const STAMP_ART: Record<StampId, CropId[]> = {
  crop: ['radish', 'radish', 'radish'], Root: ['carrot'], Greens: ['cabbage'], Fruit: ['strawberry'], Field: ['sunflower'],
  sisters: ['corn', 'bean', 'squash'], variety: ['beet', 'kale', 'tomato'],
};
const STAMP_WAX: Record<StampId, string> = {
  crop: '#9c3b2a', Root: FAMILY_COLOR.Root, Greens: FAMILY_COLOR.Greens, Fruit: FAMILY_COLOR.Fruit, Field: FAMILY_COLOR.Field,
  sisters: '#6f7f4a', variety: '#34466b',
};
function ordersPage(g: Game) {
  return `<div class="book-page orders">${STAMP_IDS.map(s => bookItem(`wax ${state(g, orderEntry(s))}`, `order:${s}`, stampNote(g, s),
    `<span class="press n${STAMP_ART[s].length}" aria-hidden="true">${STAMP_ART[s].map(plantArt).join('')}</span>`, `--wax:${STAMP_WAX[s]}`)).join('')}</div>`;
}

function heirloomsPage(g: Game) {
  return `<div class="book-page heirlooms">${HEIRLOOM_IDS.map(h => bookItem(`frame ${state(g, heirloomEntry(h))}`, `heirloom:${h}`,
    heirloomNote(g, h), `<span class="glyph" aria-hidden="true">${HEIRLOOMS[h].glyph}</span>`)).join('')}</div>`;
}

/** The keepsakes this page can earn: each one's picture, and how far its set has got. */
function keepsakeRow(g: Game, page: PageId) {
  return `<div class="keepsakes">${SETS.filter(s => s.page === page).map(s => {
    const earned = g.almanac.keepsakes.includes(s.keepsake);
    const f = FIXTURES[s.keepsake];
    return bookItem(`keepsake ${earned ? 'earned' : 'locked'}`, `set:${s.keepsake}`, setNote(g, s),
      `${art(fixtureIcon(s.keepsake), f.glyph)}<span class="progress" aria-hidden="true">${s.quality === undefined ? '' : `<i class="mark q${s.quality} found"></i>`}${earned
        ? '<b>✓</b>' : `<b>${countFound(g.almanac, s.entries)}</b>/${s.entries.length}`}</span>`);
  }).join('')}</div>`;
}

function almanacModal(g: Game) {
  const total = countFound(g.almanac, ALL_ENTRIES);
  const tabs = PAGE_IDS.map(p => {
    const { name, entries } = PAGES[p];
    const on = p === bookPage;
    return `<button type="button" class="${on ? 'on' : ''}" data-act="page" data-v="${p}" aria-pressed="${on}">${name}
      <small>${countFound(g.almanac, entries)}/${entries.length}</small>${newDot(!on && entries.some(e => g.almanac.fresh.includes(e)))}</button>`;
  }).join('');
  const page = bookPage === 'crops' ? cropsPage(g) : bookPage === 'orders' ? ordersPage(g) : heirloomsPage(g);
  const note = picked ? noteFor(g, picked) : null;
  return `<div class="modal almanac">
    <div class="kicker">${total} of ${ENTRY_COUNT} entries</div>
    <h2>The Almanac</h2>
    <div class="book-bar" aria-hidden="true"><i style="width:${(100 * total) / ENTRY_COUNT}%"></i></div>
    <div class="tabs" role="group" aria-label="Pages">${tabs}</div>
    ${page}
    ${keepsakeRow(g, bookPage)}
    <p class="caption touch-only" role="status">${note ? `<b>${note.title}.</b> ${note.text}` : 'Tap anything to read about it.'}</p>
    <div class="actions"><button class="primary" data-act="close">Close <kbd>Esc</kbd></button></div>
  </div>`;
}

function introScreen(g: Game) {
  return `<div class="modal intro">
    <div class="kicker">Almanac for the Year</div>
    <h1>Yield</h1>
    <p class="lede">The field is yours. Grow what you like.</p>
    <div class="cols">
      <ul>
        <li>Walk the farm, <b>till</b>, <b>plant</b>, <b>water</b>, and <b>harvest</b><span class="keys-only"> (E)</span>. The day runs from 6 am to 2 am.</li>
        <li><b>Sell</b> anything at the Shipping Bin. Better soil grows better produce, and better produce fetches more.</li>
        <li>Fill the week's <b>orders</b> for a little extra, and now and then a new seed.</li>
        <li>Each <b>season</b> brings its own crops and weather, and each year ends with a harvest fair.</li>
        <li>The <b>store</b> in town sells seeds and things for the farm. Each weekend the <b>Traveling Cart</b> calls with Heirlooms, packs and land.</li>
      </ul>
      <div class="omen-card">
        <div class="kicker">This week's orders</div>
        <ul class="order-list">${g.orders.map(o => `<li class="order" ${orderTip(o)}>${orderSwatch(o)}<span class="nm">${orderTitle(o)}</span> <b>$${o.reward}</b></li>`).join('')}</ul>
      </div>
    </div>
    <div class="actions"><button class="primary" data-act="begin">Begin the Spring <kbd>Enter</kbd></button><button data-act="farmer">Your farmer <kbd>C</kbd></button>${muteButton()}</div>
    <p class="version">Yield ${versionText()}</p>
  </div>`;
}

function shopScreen(g: Game) {
  const p = g.summary;
  const nextSeason = g.week >= TUNING.weeksPerSeason;
  const items = g.shop.map((it, i) => {
    const price = it.sold ? 'Sold' : `$${it.cost}`;
    const act = it.sold ? undefined : 'buy';
    const key = it.sold ? undefined : String(i + 1);
    let inner: string;
    if (it.kind === 'heirloom') inner = heirloomCard(it.id as HeirloomId, i, { act, price, key });
    else {
      const [glyph, name, text] = it.id === 'seed'
        ? [PACKS.seed[0], PACKS.seed[1], `Choose 1 of 3 ${SEASON_NAMES[nextSeason ? g.season % 4 : seasonIdx(g)]} seeds for your Pouch`]
        : PACKS[it.id as 'seed'];
      inner = card(it.kind, '', `<span class="glyph">${glyph}</span><span class="name">${name}</span>
        <span class="text">${text}</span><span class="price">${price}</span>${keyBadge(key)}`, act, `data-i="${i}"`);
    }
    return `<div class="item ${it.sold ? 'sold' : ''}">${inner}</div>`;
  });
  const home = homestead(g).map((it, i) => {
    const key = i < 9 ? `⇧${i + 1}` : undefined;
    const l = LAND[it.id as LandId];
    const text = `Clear the bramble for ${(l.x1 - l.x0 + 1) * (l.y1 - l.y0 + 1)} more plots of field`;
    return card('ware land', tip(l.name, text, key), `${art(landIcon(), '❦')}<span class="name">${l.name}</span>
      <span class="price">$${it.cost}</span>${keyBadge(key)}<span class="sr-only">${text}</span>`, 'buyHome', `data-i="${i}"`);
  });
  const owned = g.heirlooms.map(id => tile('heirloom', HEIRLOOMS[id].glyph, HEIRLOOMS[id].name, HEIRLOOMS[id].text));
  return `<div class="modal shop">
    <div class="kicker">The weekend</div>
    <h2>The Traveling Cart</h2>
    <div class="tally-row">${p ? `<div class="payout">
      <span class="coin"><b>$${p.earned}</b><small>Earned this week</small></span>
      <span class="coin"><b>${p.filled} of ${p.orders}</b><small>Orders filled</small></span>
    </div>` : ''}
    <div class="purse">Purse <b>$${g.money}</b></div></div>
    ${p?.bundle?.length ? `<div class="bundle">
      <h4>${SEASON_NAMES[g.season % 4]}'s seeds, a gift for your Pouch</h4>
      <div class="cards">${[...p.bundle].sort((a, b) => cropOrder.indexOf(a.crop) - cropOrder.indexOf(b.crop))
        .map((s, i) => seedCard(s, i, { mini: true })).join('')}</div>
    </div>` : ''}
    <div class="cards shelf">${items.length ? items.join('') : '<span class="muted">Every heirloom is yours.</span>'}</div>
    ${home.length ? `<h4>Land</h4>
    <div class="cards homestead">${home.join('')}</div>` : ''}
    <h4>Works</h4>
    <div class="cards works">${worksRow(g)}</div>
    <div class="actions">
      <button class="primary" data-act="leave">${nextSeason ? `On into ${SEASON_NAMES[g.season % 4]}` : 'On to next week'} <kbd>Enter</kbd></button>
    </div>
    ${owned.length ? `<h4>Your heirlooms</h4><div class="tiles heirlooms">${owned.join('')}</div>` : ''}
  </div>`;
}
/** The next stage of each work, as a wide card: its picture, name, price and stages built. */
function worksRow(g: Game) {
  return WORK_ORDER.map((id, i) => {
    const work = WORKS[id], built = workStage(g, id), next = work.stages[built];
    const stage = next ? built : built - 1;
    const { name, text } = work.stages[stage];
    const key = next ? WORK_KEYS[i] : undefined;
    const asked = !!next && workAsked() === i;
    const about = next ? `${text}. Stage ${built + 1} of ${work.stages.length}. It earns nothing: it is for the farm's own sake.`
      : `All ${work.stages.length} stages are built.`;
    const pips = work.stages.map((_, n) => `<i class="${n < built ? 'on' : ''}"></i>`).join('');
    return card(`work ${next ? '' : 'done'} ${asked ? 'asked' : ''}`, tip(`${work.name}: ${name}`, about, key),
      `${art(workIcon(id, stage), '❖')}<span class="body"><span class="name">${next ? name : work.name}</span>
        <span class="stages" aria-label="${built} of ${work.stages.length} built">${pips}</span></span>
        <span class="price">${!next ? '✓' : asked ? `${key} again · $${next.cost}` : `$${next.cost}`}</span>${keyBadge(key)}<span class="sr-only">${about}</span>`,
      next ? 'buyWork' : undefined, `data-i="${i}"`);
  }).join('');
}

/** A ware's picture: drawn where the canvas allows, else its glyph. */
const art = (url: string | null, glyph: string) => url
  ? `<span class="glyph art" style="background-image:url(${url})" aria-hidden="true"></span>`
  : `<span class="glyph" aria-hidden="true">${glyph}</span>`;
const PACKS: Record<'seed' | 'forecast', [string, string, string]> = {
  seed: ['✿', 'Seed Packet', 'Choose 1 of 3 seeds for your Pouch'],
  forecast: ['☂', 'Forecast Pack', 'Choose 1 of 2 forecasts'],
};

export const FEAST_KEYS = ['Q', 'W', 'E'];
/** The year's one feast: three sizes to choose from, or the one that was hosted. */
function feastRow(g: Game) {
  const hosted = feastHosted(g);
  if (hosted) return `<p class="muted" role="status">The ${FEASTS[hosted].name.toLowerCase()} is laid. The farm stays decked for the first week of Spring.</p>`;
  const cards = FEAST_ORDER.map((id, i) => {
    const f = FEASTS[id], key = FEAST_KEYS[i], asked = workAsked() === i;
    const about = `${f.text}, for the first week of Spring, and a pennant on the farmhouse for good. It earns nothing.`;
    return card(`feast-card ${asked ? 'asked' : ''}`, `style="--c:${f.color}" ${tip(f.name, about, key)}`,
      `<i class="flag" aria-hidden="true"></i><span class="name">${f.name}</span><span class="price">${asked ? `${key} again · $${f.cost}` : `$${f.cost}`}</span>${keyBadge(key)}<span class="sr-only">${about}</span>`,
      'feast', `data-i="${i}"`);
  }).join('');
  return `<h4>Host a feast, if you like <small>Purse $${g.money}</small></h4><div class="cards feasts">${cards}</div>`;
}

/** The harvest fair: the year in a few big numbers, its best produce, and a prize seed to choose. */
function fairScreen(g: Game) {
  const f = g.fair!;
  const best = f.best ? CROPS[f.best.crop] : null;
  // a sum in the tens of thousands is set smaller, to stay inside its rosette
  const ribbon = (value: string | number, label: string) =>
    `<span class="ribbon ${String(value).startsWith('$') && String(value).length > 5 ? 'long' : ''}"><b>${value}</b><small>${label}</small></span>`;
  const prize = g.pack?.seeds;
  return `<div class="modal fair">
    <div class="kicker">The close of Year ${roman(f.year)}</div>
    <h2>The Harvest Fair</h2>
    <div class="ribbons">
      ${ribbon(`$${f.earned}`, 'earned this year')}
      ${ribbon(f.harvested, 'produce harvested')}
      ${ribbon(f.ordersFilled, `order${f.ordersFilled === 1 ? '' : 's'} filled`)}
      ${ribbon(`${f.kinds.length}<i>/${Object.keys(CROPS).length}</i>`, 'kinds of crop grown')}
      ${ribbon(foundInYear(g.almanac, f.year), 'new in the Almanac')}
    </div>
    ${best ? `<div class="best"><span class="rosette" aria-hidden="true">✪</span>
      ${produceCard({ uid: 0, crop: best.id, quality: f.best!.quality }, salePrice({ uid: 0, crop: best.id, quality: f.best!.quality }, []))}
      <span><b>Best in show</b><small>${QUALITY_NAME[f.best!.quality]} ${best.name}</small></span></div>` : ''}
    <div class="fair-choices"><div>${prize ? `<h4>Your prize: choose a seed for the Spring</h4>
      <div class="cards prize">${prize.map((s, i) => seedCard(s, i, { act: 'choose', key: i + 1 })).join('')}</div>`
      : '<p class="muted">Your prize seed is in your Pouch, waiting for the Spring.</p>'}</div>
    <div class="fair-feast">${feastRow(g)}</div></div>
    <div class="actions"><button class="primary" data-act="leaveFair">On to the Cart <kbd>Enter</kbd></button></div>
  </div>`;
}

function packScreen(g: Game) {
  const pk = g.pack!;
  let cards = '';
  if (pk.seeds) cards = pk.seeds.map((s, i) => seedCard(s, i, { act: 'choose', key: i + 1 })).join('');
  if (pk.forecasts) cards = pk.forecasts.map((f, i) => forecastCard(f, i, { act: 'choose', key: String(i + 1) })).join('');
  const title = PACKS[pk.kind][1];
  return `<div class="modal pack">
    <div class="kicker">Opened</div><h2>${title}</h2><p class="muted">Choose one.</p>
    <div class="cards">${cards}</div>
    <div class="actions"><button data-act="skip">Skip <kbd>Esc</kbd></button></div>
  </div>`;
}

/** A selector that finds "the same" control again after the overlay is rebuilt. */
function controlKey(el: HTMLElement): string | null {
  const btn = el.closest<HTMLElement>('[data-act]');
  if (!btn) return null;
  return ['act', 'i', 'id', 'uid', 'sort', 'part', 'v'].filter(k => btn.dataset[k] !== undefined)
    .map(k => `[data-${k}="${btn.dataset[k]}"]`).join('');
}
/** Keyboard focus only: a card focused by a mouse click must not keep Enter from selling. */
function keyboardFocused(el: Element) {
  try { return el.matches(':focus-visible'); } catch { return true; }
}

function renderOverlay(g: Game) {
  let html = '';
  if (g.modal === 'farmer') html = farmerModal();
  else if (g.phase === 'intro') html = introScreen(g);
  else if (g.phase === 'fair') html = fairScreen(g);
  else if (g.phase === 'shop') html = g.pack ? packScreen(g) : shopScreen(g);
  else if (g.modal === 'ship') html = shipModal(g);
  else if (g.modal === 'compost') html = compostModal(g);
  else if (g.modal === 'store') html = storeModal(g);
  else if (g.modal === 'sleep') html = sleepModal(g);
  else if (g.modal === 'help') html = helpModal();
  else if (g.modal === 'pouch') html = pouchModal(g);
  else if (g.modal === 'restart') html = restartModal();
  else if (g.modal === 'almanac') html = almanacModal(g);
  const ov = $('overlay');
  // The panel is rebuilt on every render. Its entrance must play only when a different screen
  // appears, or it blinks out on each click.
  const screen = !html ? '' : g.modal === 'farmer' || g.phase === 'farm' ? String(g.modal) : g.phase === 'shop' && g.pack ? 'pack' : g.phase;
  const same = !!html && ov.dataset.screen === screen;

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
  const recent = g.log.filter(l => now - l.at < 4200);
  const fade = (at: number) => Math.min(1, (4200 - (now - at)) / 600);
  $('toasts').innerHTML = recent.filter(l => l.tone !== 'stamp').slice(-3)
    .map(l => `<div class="toast ${l.tone}" style="opacity:${fade(l.at)}">${l.text}</div>`).join('');
  // The Almanac's notices sit above any panel, since orders and heirlooms are won inside one. They
  // are redrawn as often as toasts, so each carries its age, and its entrance carries on from there.
  $('stamps').innerHTML = recent.filter(l => l.tone === 'stamp').slice(-3)
    .map(l => `<div class="stamp" style="opacity:${fade(l.at)};animation-delay:-${Math.round(now - l.at)}ms">${l.text}</div>`).join('');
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
