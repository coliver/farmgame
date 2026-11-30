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
  const title = `${c.name} · ${c.family}${c.regrow ? ', regrows' : ''}${s.edition !== 'none' ? ' · ' + EDITION_TEXT[s.edition] : ''}`;
  const key = opts.key ?? (opts.act === 'seed' && i < 9 ? i + 1 : undefined);
  return card(`seed ed-${s.edition} ${opts.selected ? 'sel' : ''} ${opts.mini ? 'mini' : ''}${deal ? ' deal' : ''}`,
    `style="--c:${c.color}${deal ? `;--d:${dealing++}` : ''}" title="${title}" ${opts.act === 'seed' ? `aria-pressed="${!!opts.selected}"` : ''}`, `
    ${orb(c.id)}
    <span class="name ${c.name.length > 8 ? 'long' : ''}">${c.name}</span>
    <span class="meta"><span>◷${c.days}d</span><span class="yv">Y${c.yield}</span></span>
    <span class="fam">${c.family}${c.regrow ? ' · regrows' : ''}</span>
    ${s.edition !== 'none' ? `<span class="ed">${s.edition}</span>` : ''}
    ${keyBadge(key)}
    ${opts.price ? `<span class="price">${opts.price}</span>` : ''}`, opts.act, `data-i="${i}"`);
}

function produceCard(p: Produce, opts: { order?: number; act?: string; scoring?: boolean; dim?: boolean; extra?: string } = {}) {
  const c = CROPS[p.crop];
  return card(`produce q${p.quality} ${opts.order ? 'sel' : ''} ${opts.scoring ? 'scoring' : ''} ${opts.dim ? 'dim' : ''} ${opts.extra ?? ''}`,
    `style="--c:${c.color}" title="${c.name} · ${QUALITY_NAME[p.quality]} · ${c.family}" data-uid="${p.uid}"
     ${opts.act === 'pick' ? `aria-pressed="${!!opts.order}"` : ''}`, `
    ${orb(c.id)}
    <span class="name ${c.name.length > 8 ? 'long' : ''}">${c.name}</span>
    <span class="stars">${stars(p.quality) || '&nbsp;'}</span>
    <span class="meta"><span class="yv">Y${c.yield}</span><span>${c.family}</span></span>
    ${keyBadge(opts.order || undefined)}`, opts.act);
}

function charmCard(id: CharmId, i: number, opts: { act?: string; price?: string; disabled?: boolean; key?: string; armed?: boolean } = {}) {
  const c = CHARMS[id];
  return card(`charm ${opts.disabled ? 'disabled' : ''} ${opts.armed ? 'armed' : ''}`, `title="${c.name}: ${c.text}"`, `
    <span class="num">${roman(i + 1)}</span>
    <span class="glyph">${c.glyph}</span>
    <span class="name">${c.name}</span>
    <span class="text">${c.text}</span>
    ${opts.price ? `<span class="price">${opts.price}</span>` : ''}
    ${keyBadge(opts.key)}`, opts.act, `data-i="${i}"`);
}

function forecastCard(id: ForecastId, i: number, opts: { act?: string; key?: string } = {}) {
  const f = FORECASTS[id];
  return card('forecast', `title="${f.name}: ${f.text}"`, `
    <span class="glyph">${f.glyph}</span>
    <span class="name">${f.name}</span>
    <span class="text">${f.text}</span>
    ${keyBadge(opts.key)}`, opts.act, `data-i="${i}"`);
}

const muteButton = () => `<button data-act="mute" aria-pressed="${!isMuted()}">Sound ${isMuted() ? 'off' : 'on'} <kbd>M</kbd></button>`;

// ---------------------------------------------------------------- panels

function renderHud(g: Game) {
  const frac = Math.min(1, g.minutes / dayLength(g));
  $('hud').innerHTML = `
    <div class="brand">Yield<small>a farmer's almanac of chance</small></div>
    <div class="clock">
      <div class="time">${clockText(g)}</div>
      <div class="daybar"><i style="width:${(1 - frac) * 100}%"></i></div>
      <div class="sub">Day ${g.dayInWeek} of ${weekDays(g)} · ${Math.max(0, Math.floor((dayLength(g) - g.minutes) / 60))}h daylight left</div>
    </div>
    <div class="res">
      <span title="Watering can">❍ Can <b>${g.can}/${TUNING.canMax}</b></span>
      <span class="money" title="Money">$<b>${g.money}</b></span>
      <button class="drawer-btn touch-only" data-act="drawer" aria-expanded="${!!document.getElementById('app')?.classList.contains('drawer-open')}">☰ Almanac</button>
    </div>`;
}

function renderLeft(g: Game) {
  const pct = Math.min(100, (g.weekScore / g.quota) * 100);
  const omen = OMENS[g.omen];
  const weekName = isOmenWeek(g) ? 'Omen Week' : `Week ${roman(g.week)}`;
  $('left').innerHTML = `
    <section class="plate quota ${g.weekCleared ? 'cleared' : ''}">
      <div class="kicker">Season ${roman(g.season)} · ${SEASON_NAMES[(g.season - 1) % 4]}</div>
      <h2>${weekName}</h2>
      <div class="quota-label">Quota</div>
      <div class="quota-num">${fmt(g.quota)}</div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div class="shipped">Shipped <b>${fmt(g.weekScore)}</b>${g.weekCleared ? ' · <em>met</em>' : ''}</div>
    </section>
    <section class="plate tallies">
      <div><span>Shipments</span><b>${g.shipmentsLeft}</b></div>
      <div><span>Seeds in pile</span><b>${g.drawPile.length}</b></div>
      <div><span>Compost</span><b>${g.compostLeft}</b></div>
      <div title="Fertilise the plot you face with F"><span>Fertiliser</span><b>${g.fertiliser}</b></div>
    </section>
    <section class="plate omen ${isOmenWeek(g) ? 'active' : ''}">
      <div class="kicker">${isOmenWeek(g) ? 'The omen is upon you' : 'Omen of this season'}</div>
      <div class="omen-glyph">${omen.glyph}</div>
      <h3>${omen.name}</h3>
      <p>${omen.text}</p>
      ${isOmenWeek(g) ? '' : '<small>Strikes in the Omen Week</small>'}
    </section>
    <div class="buttons">
      <button data-act="pouch">Pouch <kbd>P</kbd></button>
      <button data-act="help">Help <kbd>H</kbd></button>
      ${muteButton()}
      <button data-act="music" aria-pressed="${isMusicOn()}">Music ${isMusicOn() ? 'on' : 'off'} <kbd>N</kbd></button>
      <button data-act="farmer">Farmer <kbd>C</kbd></button>
      <button data-act="restart">New run</button>
    </div>`;
}

/** A compact charm or forecast line for the side panel. The full card appears at the Cart. */
function charmRow(id: CharmId, disabled: boolean) {
  const c = CHARMS[id];
  return `<div class="row charm ${disabled ? 'disabled' : ''}" title="${c.name}: ${c.text}">
    <span class="glyph">${c.glyph}</span><span class="body"><b>${c.name}</b><small>${c.text}</small></span></div>`;
}
// Hard Frost destroys a seed for good, so it waits for a second press on the same seed.
let frost: { slot: number; uid: number } | null = null;
export const frostArmed = () => frost;
export function armFrost(a: { slot: number; uid: number } | null) { frost = a; }

function forecastRow(id: ForecastId, i: number, g: Game) {
  const f = FORECASTS[id];
  const key = i ? 'X' : 'Z';
  const target = frost?.slot === i ? g.hand.find(s => s.uid === frost!.uid) : undefined;
  const text = target ? `Press ${key} again to remove ${CROPS[target.crop].name} for good` : f.text;
  return `<button type="button" class="row forecast ${target ? 'armed' : ''}" data-act="forecast" data-i="${i}" title="${f.name}: ${f.text}">
    <span class="key">${key}</span><span class="glyph">${f.glyph}</span><span class="body"><b>${f.name}</b><small>${text}</small></span></button>`;
}
const emptyRow = (label: string) => `<div class="row empty">${label}</div>`;

/** The basket grouped by crop, most plentiful first: the counts are what patterns are built from. */
function basketTally(g: Game) {
  const groups = new Map<CropId, Produce[]>();
  for (const p of g.basket) {
    const list = groups.get(p.crop);
    if (list) list.push(p); else groups.set(p.crop, [p]);
  }
  const rows = [...groups.values()].sort((a, b) => b.length - a.length || CROPS[b[0].crop].yield - CROPS[a[0].crop].yield);
  const head = `<h4>Basket <small>${g.basket.length}/${basketSize(g)} · ship at the bin</small></h4>`;
  if (!rows.length) return `${head}<p class="muted">Empty. Harvest ripe crops<span class="keys-only"> (E)</span>.</p>`;
  return `${head}<ul class="tally">${rows.map(r => {
    const c = CROPS[r[0].crop];
    const q = r.filter(p => p.quality).sort((a, b) => b.quality - a.quality)
      .map(p => `<span class="q${p.quality}" title="${QUALITY_NAME[p.quality]}">${stars(p.quality)}</span>`).join(' ');
    return `<li style="--c:${c.color}" title="${c.name} · ${c.family}"><i class="dot"></i><span class="nm">${c.name}</span><b>×${r.length}</b><span class="stars">${q}</span></li>`;
  }).join('')}</ul>`;
}

function renderRight(g: Game) {
  const taxed = omenActive(g, 'taxCollector');
  const charms = Array.from({ length: TUNING.charmSlots }, (_, i) =>
    g.charms[i] ? charmRow(g.charms[i], taxed) : emptyRow(roman(i + 1)));
  const fc = Array.from({ length: TUNING.forecastSlots }, (_, i) =>
    g.forecasts[i] ? forecastRow(g.forecasts[i], i, g) : emptyRow('Forecast'));
  $('right').innerHTML = `
    <section class="plate">
      <h4>Charms ${taxed ? '<em>disabled by the Tax Collector</em>' : ''}</h4>
      <div class="rows">${charms.join('')}</div>
      <h4>Forecasts</h4>
      <div class="rows">${fc.join('')}</div>
      <h4>Fixtures <small class="keys-only">place with R</small></h4>
      <div class="fixtures">${g.fixtureInv.length
        ? g.fixtureInv.map((f, i) => `<span class="chip">${FIXTURES[f].glyph} ${FIXTURES[f].name}${i === 0 ? ' <em>next</em>' : ''}</span>`).join('')
        : '<span class="muted">None. Buy at the Cart.</span>'}</div>
    </section>
    <section class="plate basket">${basketTally(g)}</section>`;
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
    <div class="hand">
      <h4>Seed hand <small>${g.hand.length}/${TUNING.handSize} · <span class="keys-only">1–9, Tab or click</span><span class="touch-only">tap</span> to select</small></h4>
      <div class="cards">${g.hand.length ? g.hand.map((s, i) => seedCard(s, i, { selected: i === g.selected, act: 'seed', mini: true })).join('') : `<span class="muted">${g.drawPile.length ? `Hand empty. You draw again tomorrow morning (${g.drawPile.length} left in the pile).` : 'No seeds left this week. Compost or harvest instead.'}</span>`}</div>
    </div>`;
}

// ---------------------------------------------------------------- overlays

function patternTable(g: Game, highlight?: string) {
  return `<table class="patterns">${[...PATTERN_ORDER].reverse().map(id => {
    const b = patternBase(id, g.levels[id]);
    return `<tr class="${id === highlight ? 'hl' : ''}"><td>${PATTERNS[id].name}<small>${PATTERNS[id].rule}</small></td>
      <td class="lv">Lv ${g.levels[id]}</td><td class="y">${b.yield}</td><td>×</td><td class="q">${b.quality}</td></tr>`;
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
    `<span class="chip ${c === lit ? 'lit' : ''}" title="${CHARMS[c].text}">${CHARMS[c].glyph} ${CHARMS[c].name}</span>`).join('')}</div>`;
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
    <div class="actions"><button class="primary" data-act="close">Understood <kbd>Esc</kbd></button></div>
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
      inner = card(it.kind, `title="${name}: ${text}"`, `<span class="glyph">${glyph}</span><span class="name">${name}</span>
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
    ${p ? `<div class="payout">Week reward <b>$${p.base}</b> · Unused shipments <b>$${p.shipments}</b> · Interest <b>$${p.interest}</b> <small>($1 per $5, max $${interestCap(g)})</small></div>` : ''}
    <div class="purse">Purse <b>$${g.money}</b></div>
    <div class="cards shelf">${items.join('')}</div>
    <div class="actions">
      <button data-act="reroll" ${g.money < g.rerollCost ? 'disabled' : ''}>Reroll charms $${g.rerollCost} <kbd>R</kbd></button>
      <button class="primary" data-act="leave">${nextSeason ? 'Into the next season' : 'Next week'} · quota ${fmt(nextQuota)} <kbd>Enter</kbd></button>
    </div>
    <h4>Your charms <small>press twice to sell for half · Shift+1–5</small></h4>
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
    return card('page', `title="${PATTERNS[id].name}: ${PATTERNS[id].rule}"`, `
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

export function renderAll(g: Game) {
  renderHud(g);
  renderLeft(g);
  renderRight(g);
  renderTray(g);
  renderPad(g);
  renderActionTag(g);
  renderOverlay(g);
  renderToasts(g);
}
