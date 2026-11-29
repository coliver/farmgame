// DOM panels and overlays. Pure view: reads Game, writes HTML with data-act hooks.
import {
  CHARMS, CROPS, EDITION_TEXT, FIXTURES, FORECASTS, OMENS, PATTERNS, PATTERN_ORDER,
  QUALITY_NAME, SEASON_NAMES, TUNING, quotaFor, type CharmId, type CropId, type ForecastId,
} from './data';
import { isMuted } from './audio';
import { SORTS, sortMode, sortProduce, type SortMode } from './sort';
import {
  basketSize, clockText, dayLength, interestCap, isOmenWeek, omenActive,
  shipPreview, weekDays, type Game, type Seed,
} from './game';
import { patternBase, type Produce, type ScoreResult } from './scoring';

const $ = (id: string) => document.getElementById(id)!;
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const roman = (n: number) => ROMAN[n] ?? String(n);
const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString() : n.toFixed(1));
const stars = (q: number) => ['', '★', '★★', '★★★'][q];

// ---------------------------------------------------------------- score animation

interface Anim { res: ScoreResult; step: number; timer: number }
let anim: Anim | null = null;
/** `onStep` hears each line as it is counted (1..n), then once more (n + 1) when the total lands. */
export function playScore(res: ScoreResult, rerender: () => void, onDone?: () => void, onStep?: (step: number) => void) {
  if (anim) clearInterval(anim.timer);
  const a: Anim = { res, step: 0, timer: 0 };
  a.timer = window.setInterval(() => {
    a.step++;
    onStep?.(a.step);
    if (a.step > res.lines.length) {
      clearInterval(a.timer);
      if (onDone) setTimeout(onDone, 1400);
    }
    rerender();
  }, 160);
  anim = a;
}
export const animating = () => !!anim && anim.step <= anim.res.lines.length;
export function clearAnim() { if (anim) clearInterval(anim.timer); anim = null; }

// ---------------------------------------------------------------- cards

function seedCard(s: Seed, i: number, opts: { selected?: boolean; act?: string; price?: string; mini?: boolean } = {}) {
  const c = CROPS[s.crop];
  return `<div class="card seed ed-${s.edition} ${opts.selected ? 'sel' : ''} ${opts.mini ? 'mini' : ''}" style="--c:${c.color}"
      ${opts.act ? `data-act="${opts.act}" data-i="${i}"` : ''} title="${c.name} · ${c.family}${c.regrow ? ', regrows' : ''}${s.edition !== 'none' ? ' · ' + EDITION_TEXT[s.edition] : ''}">
    <div class="orb"></div>
    <div class="name ${c.name.length > 8 ? 'long' : ''}">${c.name}</div>
    <div class="meta"><span>◷${c.days}d</span><span class="yv">Y${c.yield}</span></div>
    <div class="fam">${c.family}${c.regrow ? ' · regrows' : ''}</div>
    ${s.edition !== 'none' ? `<div class="ed">${s.edition}</div>` : ''}
    ${opts.act === 'seed' && i < 9 ? `<div class="key">${i + 1}</div>` : ''}
    ${opts.price ? `<div class="price">${opts.price}</div>` : ''}
  </div>`;
}

function produceCard(p: Produce, opts: { order?: number; act?: string; scoring?: boolean; dim?: boolean } = {}) {
  const c = CROPS[p.crop];
  return `<div class="card produce q${p.quality} ${opts.order ? 'sel' : ''} ${opts.scoring ? 'scoring' : ''} ${opts.dim ? 'dim' : ''}"
      style="--c:${c.color}" ${opts.act ? `data-act="${opts.act}" data-uid="${p.uid}"` : ''}
      title="${c.name} · ${QUALITY_NAME[p.quality]} · ${c.family}">
    <div class="orb"></div>
    <div class="name">${c.name}</div>
    <div class="stars">${stars(p.quality) || '&nbsp;'}</div>
    <div class="meta"><span class="yv">Y${c.yield}</span><span>${c.family}</span></div>
    ${opts.order ? `<div class="key">${opts.order}</div>` : ''}
  </div>`;
}

function charmCard(id: CharmId, i: number, opts: { act?: string; price?: string; disabled?: boolean } = {}) {
  const c = CHARMS[id];
  return `<div class="card charm ${opts.disabled ? 'disabled' : ''}" ${opts.act ? `data-act="${opts.act}" data-i="${i}"` : ''}>
    <div class="num">${roman(i + 1)}</div>
    <div class="glyph">${c.glyph}</div>
    <div class="name">${c.name}</div>
    <div class="text">${c.text}</div>
    ${opts.price ? `<div class="price">${opts.price}</div>` : ''}
  </div>`;
}

function forecastCard(id: ForecastId, i: number, opts: { act?: string; key?: string } = {}) {
  const f = FORECASTS[id];
  return `<div class="card forecast" ${opts.act ? `data-act="${opts.act}" data-i="${i}"` : ''}>
    <div class="glyph">${f.glyph}</div>
    <div class="name">${f.name}</div>
    <div class="text">${f.text}</div>
    ${opts.key ? `<div class="key">${opts.key}</div>` : ''}
  </div>`;
}

const muteButton = () => `<button data-act="mute">Sound: ${isMuted() ? 'off' : 'on'} <kbd>M</kbd></button>`;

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
      <button data-act="restart">New run</button>
    </div>`;
}

/** A compact charm or forecast line for the side panel. The full card appears at the Cart. */
function charmRow(id: CharmId, disabled: boolean) {
  const c = CHARMS[id];
  return `<div class="row charm ${disabled ? 'disabled' : ''}" title="${c.name}: ${c.text}">
    <span class="glyph">${c.glyph}</span><span class="body"><b>${c.name}</b><small>${c.text}</small></span></div>`;
}
function forecastRow(id: ForecastId, i: number) {
  const f = FORECASTS[id];
  return `<div class="row forecast" data-act="forecast" data-i="${i}" title="${f.name}: ${f.text}">
    <span class="key">${i ? 'X' : 'Z'}</span><span class="glyph">${f.glyph}</span><span class="body"><b>${f.name}</b><small>${f.text}</small></span></div>`;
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
  if (!rows.length) return `${head}<p class="muted">Empty. Harvest ripe crops (E).</p>`;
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
    g.forecasts[i] ? forecastRow(g.forecasts[i], i) : emptyRow('Forecast'));
  $('right').innerHTML = `
    <section class="plate">
      <h4>Charms ${taxed ? '<em>disabled by the Tax Collector</em>' : ''}</h4>
      <div class="rows">${charms.join('')}</div>
      <h4>Forecasts</h4>
      <div class="rows">${fc.join('')}</div>
      <h4>Fixtures <small>place with R</small></h4>
      <div class="fixtures">${g.fixtureInv.length
        ? g.fixtureInv.map((f, i) => `<span class="chip">${FIXTURES[f].glyph} ${FIXTURES[f].name}${i === 0 ? ' <em>next</em>' : ''}</span>`).join('')
        : '<span class="muted">None. Buy at the Cart.</span>'}</div>
    </section>
    <section class="plate basket">${basketTally(g)}</section>`;
}

function renderTray(g: Game) {
  $('tray').innerHTML = `
    <div class="hand">
      <h4>Seed hand <small>${g.hand.length}/${TUNING.handSize} · 1–9, Tab or click to select</small></h4>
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

function scoreBox(res: ScoreResult | null, g: Game, step?: number) {
  if (!res) return `<div class="scorebox empty"><div class="pattern">Select produce to see the pattern</div>
    <div class="yq"><span class="y">0</span><span class="x">×</span><span class="q">0</span></div></div>`;
  const shown = step === undefined ? res.lines.length : Math.min(step, res.lines.length);
  const line = res.lines[Math.max(0, shown - 1)];
  const done = step === undefined || step > res.lines.length;
  const y = done ? res.yield : line.yield, q = done ? res.quality : line.quality;
  return `<div class="scorebox ${done ? 'done' : ''}">
    <div class="pattern">${PATTERNS[res.pattern].name} <small>Lv ${g.levels[res.pattern]}</small></div>
    <div class="yq"><span class="y">${fmt(y)}</span><span class="x">×</span><span class="q">${fmt(q)}</span></div>
    ${step !== undefined ? `<ol class="lines">${res.lines.slice(0, shown).map((l, i) =>
      `<li${i === step - 1 ? ' class="new"' : ''}><b>${l.source}</b> ${l.text}</li>`).join('')}</ol>` : ''}
    <div class="total">${done ? '= ' + fmt(res.total) : '&nbsp;'}</div>
  </div>`;
}

function sortBar() {
  return `<div class="sorts"><span>Sort by</span>${(Object.keys(SORTS) as SortMode[]).map(m => {
    const on = m === sortMode();
    return `<button data-act="sort" data-sort="${m}" aria-pressed="${on}" ${on ? 'class="on"' : ''}>${SORTS[m]}</button>`;
  }).join('')}</div>`;
}

function shipModal(g: Game) {
  const ani = anim && g.lastResult === anim.res;
  const preview = ani ? null : shipPreview(g);
  const res = ani ? anim!.res : preview;
  const scoringUids = res?.scoringUids ?? [];
  const busy = animating();
  const cleared = g.weekCleared;
  return `<div class="modal ship">
    <div class="kicker">The Shipping Bin</div>
    <h2>Choose up to five</h2>
    <p class="muted">Shipments left <b>${g.shipmentsLeft}</b> · Week tally <b>${fmt(g.weekScore)}</b> / ${fmt(g.quota)}
      ${omenActive(g, 'locusts') && g.shipmentsToday === 0 ? ' · <em class="bad">The Locusts will devour this shipment</em>' : ''}</p>
    <div class="ship-grid">
      <div>
        ${g.basket.length > 1 ? sortBar() : ''}
        <div class="cards">${g.basket.length ? sortProduce(g.basket, sortMode()).map(p => {
          const order = g.shipSel.indexOf(p.uid) + 1;
          return produceCard(p, { order: order || undefined, act: busy || cleared ? undefined : 'pick', scoring: !ani && scoringUids.includes(p.uid) });
        }).join('') : '<span class="muted">Your basket is empty.</span>'}</div>
        ${scoreBox(res, g, ani ? anim!.step : undefined)}
        ${cleared && !busy ? '<p class="good">Quota met! Sleep to meet the Traveling Cart.</p>' : ''}
        <div class="actions">
          <button class="primary" data-act="ship" ${!preview || busy || cleared || g.shipmentsLeft <= 0 ? 'disabled' : ''}>Ship <kbd>Enter</kbd></button>
          <button data-act="close">Leave <kbd>Esc</kbd></button>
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
      <table class="keys">
        <tr><td><kbd>WASD</kbd> / arrows</td><td>Walk</td></tr>
        <tr><td><kbd>E</kbd> / <kbd>Space</kbd></td><td>Till, plant, water, harvest, use</td></tr>
        <tr><td><kbd>F</kbd></td><td>Fertilise the plot ahead</td></tr>
        <tr><td><kbd>R</kbd></td><td>Place a fixture</td></tr>
        <tr><td><kbd>U</kbd></td><td>Un-till an empty plot</td></tr>
        <tr><td><kbd>1</kbd>–<kbd>9</kbd> / <kbd>Tab</kbd></td><td>Select seed</td></tr>
        <tr><td><kbd>Z</kbd> / <kbd>X</kbd></td><td>Use forecast</td></tr>
        <tr><td><kbd>P</kbd></td><td>Pouch &amp; pattern levels</td></tr>
        <tr><td><kbd>M</kbd></td><td>Sound on / off</td></tr>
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
        <li>Walk the farm, <b>till</b>, <b>plant</b>, <b>water</b>, and <b>harvest</b> (E). Every step costs daylight.</li>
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
    <div class="actions"><button class="primary" data-act="begin">Begin the Spring <kbd>Enter</kbd></button>${muteButton()}</div>
  </div>`;
}

function shopScreen(g: Game) {
  const p = g.payout;
  const nextSeason = g.week === 3;
  const nextQuota = nextSeason ? quotaFor(g.season + 1, 1) : quotaFor(g.season, g.week + 1);
  const items = g.shop.map((it, i) => {
    const price = it.sold ? 'Sold' : `$${it.cost}`;
    if (it.kind === 'charm') return `<div class="item ${it.sold ? 'sold' : ''}">${charmCard(it.id as CharmId, i, { act: it.sold ? undefined : 'buy', price })}</div>`;
    if (it.kind === 'fixture') {
      const f = FIXTURES[it.id as 'sprinkler'];
      return `<div class="item ${it.sold ? 'sold' : ''}"><div class="card fixture" ${it.sold ? '' : `data-act="buy" data-i="${i}"`}>
        <div class="glyph">${f.glyph}</div><div class="name">${f.name}</div><div class="text">${f.text}</div><div class="price">${price}</div></div></div>`;
    }
    const pk = { seed: ['✿', 'Seed Packet', 'Choose 1 of 3 seeds for your Pouch'], almanac: ['☉', 'Almanac Pack', 'Choose 1 of 3 patterns to level up'], forecast: ['☂', 'Forecast Pack', 'Choose 1 of 2 forecasts'] }[it.id as 'seed'];
    return `<div class="item ${it.sold ? 'sold' : ''}"><div class="card pack" ${it.sold ? '' : `data-act="buy" data-i="${i}"`}>
      <div class="glyph">${pk[0]}</div><div class="name">${pk[1]}</div><div class="text">${pk[2]}</div><div class="price">${price}</div></div></div>`;
  });
  return `<div class="modal shop">
    <div class="kicker">Between weeks</div>
    <h2>The Traveling Cart</h2>
    ${p ? `<div class="payout">Week reward <b>$${p.base}</b> · Unused shipments <b>$${p.shipments}</b> · Interest <b>$${p.interest}</b> <small>($1 per $5, max $${interestCap(g)})</small></div>` : ''}
    <div class="purse">Purse <b>$${g.money}</b></div>
    <div class="cards shelf">${items.join('')}</div>
    <div class="actions">
      <button data-act="reroll" ${g.money < g.rerollCost ? 'disabled' : ''}>Reroll charms $${g.rerollCost}</button>
      <button class="primary" data-act="leave">${nextSeason ? 'Into the next season' : 'Next week'} · quota ${fmt(nextQuota)} →</button>
    </div>
    <h4>Your charms <small>click to sell for half</small></h4>
    <div class="cards">${g.charms.length ? g.charms.map((c, i) => charmCard(c, i, { act: 'sell', price: `Sell $${Math.floor(CHARMS[c].cost / 2)}` })).join('') : '<span class="muted">None yet.</span>'}</div>
  </div>`;
}

function packScreen(g: Game) {
  const pk = g.pack!;
  let cards = '';
  if (pk.seeds) cards = pk.seeds.map((s, i) => seedCard(s, i, { act: 'choose' })).join('');
  if (pk.patterns) cards = pk.patterns.map((id, i) => {
    const now = patternBase(id, g.levels[id]), next = patternBase(id, g.levels[id] + 1);
    return `<div class="card page" data-act="choose" data-i="${i}">
      <div class="num">${roman(g.levels[id] + 1)}</div><div class="glyph">☉</div>
      <div class="name">${PATTERNS[id].name}</div><div class="text">${PATTERNS[id].rule}</div>
      <div class="text"><span class="y">${now.yield}→${next.yield}</span> × <span class="q">${now.quality}→${next.quality}</span></div></div>`;
  }).join('');
  if (pk.forecasts) cards = pk.forecasts.map((f, i) => forecastCard(f, i, { act: 'choose' })).join('');
  const title = { seed: 'Seed Packet', almanac: 'Almanac Pack', forecast: 'Forecast Pack' }[pk.kind];
  return `<div class="modal pack">
    <div class="kicker">Opened</div><h2>${title}</h2><p class="muted">Choose one.</p>
    <div class="cards">${cards}</div>
    <div class="actions"><button data-act="skip">Skip</button></div>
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
      <button ${won ? '' : 'class="primary"'} data-act="newRun">New run</button>
    </div>
  </div>`;
}

function renderOverlay(g: Game) {
  let html = '';
  if (g.phase === 'intro') html = introScreen(g);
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
  const screen = !html ? '' : g.phase === 'farm' ? String(g.modal) : g.phase === 'shop' && g.pack ? 'pack' : g.phase;
  ov.className = !html ? '' : ov.dataset.screen === screen ? 'open still' : 'open';
  ov.dataset.screen = screen;
  ov.innerHTML = html;
}

export function renderToasts(g: Game) {
  const now = performance.now();
  $('toasts').innerHTML = g.log.filter(l => now - l.at < 4200)
    .map(l => `<div class="toast ${l.tone}" style="opacity:${Math.min(1, (4200 - (now - l.at)) / 600)}">${l.text}</div>`).join('');
}

export function renderAll(g: Game) {
  renderHud(g);
  renderLeft(g);
  renderRight(g);
  renderTray(g);
  renderOverlay(g);
  renderToasts(g);
}
