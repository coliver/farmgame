// The dev menu: cheats for testing. Off for players; it shows only while `?dev` is in the address.
// It lives apart from the game's own panels, and its keys never reach the game.
import './dev.css';
import {
  CROPS, EDITION_TEXT, FEASTS, FEAST_ORDER, FIXTURES, FORECASTS, HEIRLOOMS, WEATHER, LAND_ORDER, SEASON_NAMES, SHED_ORDER, TUNING, WORKS, WORK_ORDER, inSeason, seasonList,
  type CropId, type Edition, type FixtureId, type ForecastId, type FeastId, type HeirloomId, type WeatherId, type WorkId,
} from './data';
import { LANE_Y, SCREENS, STORE, W, canSize, clearLand, cheats, clockText, dayLength, facingTile, wakeAt, plotAt, refreshHand, seasonIdx, setCalendar, yearOf, say, type Game, type Plot } from './game';

const HEIRLOOM_IDS = Object.keys(HEIRLOOMS) as HeirloomId[];
const FORECAST_IDS = Object.keys(FORECASTS) as ForecastId[];
const WEATHER_IDS = Object.keys(WEATHER) as WeatherId[];
const EDITIONS = Object.keys(EDITION_TEXT) as Edition[];
const CROP_IDS = Object.keys(CROPS) as CropId[];

// ---------------------------------------------------------------- cheats

export function giveMoney(g: Game, amount: number) {
  g.money = Math.max(0, g.money + Math.round(amount));
}

export function setMoney(g: Game, amount: number) {
  g.money = Math.max(0, Math.round(amount));
}

/** Add seeds to the Pouch. One that grows this season shows in the hand at once, and is picked. */
export function giveSeeds(g: Game, crop: CropId, edition: Edition = 'none', count = 1): number {
  const n = Math.min(20, Math.max(0, Math.floor(count)));
  for (let i = 0; i < n; i++) {
    const seed = { uid: g.nextUid++, crop, edition };
    g.pouch.push(seed);
  }
  refreshHand(g);
  const at = g.hand.findIndex(s => s.crop === crop && s.edition === edition);
  if (n && at >= 0) g.selected = at;
  return n;
}

/** The plot on the tile the farmer faces, if it holds a crop. */
export function facingPlot(g: Game): Plot | null {
  const { x, y } = facingTile(g);
  const plot = plotAt(g, x, y);
  return plot?.crop ? plot : null;
}

const ripen = (p: Plot) => { if (p.crop) { p.crop.age = p.crop.target; p.crop.ripe = true; } };

/** Ripen every crop, or only the one faced. Returns how many were ripened. */
export function ripenCrops(g: Game, only = false): number {
  const plots = only ? [facingPlot(g)].filter((p): p is Plot => !!p) : g.plots.filter(p => p.crop);
  plots.forEach(ripen);
  return plots.length;
}

/** Pull up every crop, or only the one faced. Returns how many were removed. */
export function removeCrops(g: Game, only = false): number {
  const plots = only ? [facingPlot(g)].filter((p): p is Plot => !!p) : g.plots.filter(p => p.crop);
  for (const p of plots) p.crop = null;
  return plots.length;
}

/** Give a heirloom, once only. Returns false if the farm already has it. */
export function giveHeirloom(g: Game, id: HeirloomId): boolean {
  if (g.heirlooms.includes(id)) return false;
  g.heirlooms.push(id);
  if (id === 'copperCan') g.can = canSize(g);
  return true;
}

/** Give a forecast: into a free slot, or over the last one if both are taken. */
export function giveForecast(g: Game, id: ForecastId) {
  if (g.forecasts.length < TUNING.forecastSlots) g.forecasts.push(id);
  else g.forecasts[g.forecasts.length - 1] = id;
}

/** Put a fixture, as bought at the Cart (stones and fences by the bundle), into the shed. */
export function giveFixture(g: Game, id: FixtureId, count = FIXTURES[id].per) {
  g.shed[id] = (g.shed[id] ?? 0) + Math.max(0, Math.floor(count));
  g.placing ??= id;
}

/** Every meadow cleared of bramble. Returns how many were still wild. */
export function clearAllLand(g: Game): number {
  const wild = LAND_ORDER.filter(l => !g.land.includes(l));
  for (const l of wild) clearLand(g, l);
  return wild.length;
}

/** Every work built to its last stage. Returns how many stages that added. */
export function buildAllWorks(g: Game): number {
  let added = 0;
  for (const id of WORK_ORDER) {
    added += WORKS[id].stages.length - (g.works[id] ?? 0);
    g.works[id] = WORKS[id].stages.length;
  }
  return added;
}

/** Set one work to a stage (0 is none), clamped to what it has. Returns the stage it is at. */
export function setWork(g: Game, id: WorkId, stage: number): number {
  const at = Math.min(WORKS[id].stages.length, Math.max(0, Math.floor(stage)));
  if (at) g.works[id] = at; else delete g.works[id];
  return at;
}

/**
 * Change this week's weather now, not at the next dawn: showers and snow water every tilled plot at
 * once, and Long days slow the clock from now on.
 */
export function setWeather(g: Game, id: WeatherId) {
  g.weather = id;
  if (id === 'showers' || id === 'snow') for (const p of g.plots) if (p.tilled) p.watered = true;
}

/**
 * Set the clock to an hour, 6 for 6 am up to 25 for 1 am, kept within the day. Returns the hour it
 * shows. Long Day still time is left as it is.
 */
export function setHour(g: Game, hour: number) {
  g.minutes = Math.min(dayLength(g) - 1, Math.max(0, Math.floor(hour) * 60 - wakeAt(g)));
  return Math.floor((wakeAt(g) + g.minutes) / 60);
}

/**
 * Stand on the lane facing west: by the house on the farm, at the farm end of the road (the woods
 * crowd the lane everywhere else there), mid-town, or in front of the store's door.
 */
export function warpTo(g: Game, id: 'farm' | 'road' | 'town' | 'store') {
  const s = SCREENS.find(sc => sc.id === (id === 'store' ? 'town' : id))!;
  const x = s.sx * W + (id === 'store' ? STORE.door.x : id === 'farm' ? 3 : id === 'road' ? W - 2 : 10);
  g.player = { x, y: LANE_Y, facing: id === 'store' ? 'up' : 'left' };
  g.modal = null;
}

/** Record a feast as hosted at the fair that closed `year`, in place of any held that year. */
export function setFeast(g: Game, year: number, size: FeastId) {
  const y = Math.max(1, Math.floor(year));
  g.feasts = [...g.feasts.filter(f => f.year !== y), { year: y, size }].sort((a, b) => a.year - b.year);
}

/** Forget every feast. Returns how many there were. */
export function clearFeasts(g: Game): number {
  const n = g.feasts.length;
  g.feasts = [];
  return n;
}

/** Take every work back to nothing. Returns how many stages that removed. */
export function removeAllWorks(g: Game): number {
  const stages = WORK_ORDER.reduce((n, id) => n + (g.works[id] ?? 0), 0);
  g.works = {};
  return stages;
}

// ---------------------------------------------------------------- panel

const num = (root: ParentNode, name: string) => Number((root.querySelector(`[name="${name}"]`) as HTMLInputElement).value);
const val = (root: ParentNode, name: string) => (root.querySelector(`[name="${name}"]`) as HTMLInputElement).value;
/** The hours the clock can be set to: 6 am to 1 am. */
const HOURS: [string, string][] = Array.from({ length: 20 }, (_, i) => {
  const h = 6 + i;
  return [String(h), `${((h + 11) % 12) + 1} ${h % 24 < 12 ? 'am' : 'pm'}`];
});
const options = (items: [string, string][], chosen = '') =>
  items.map(([v, label]) => `<option value="${v}"${v === chosen ? ' selected' : ''}>${label}</option>`).join('');
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** Each work, grouped, with a choice for every stage it can stand at: the one it is at is chosen. */
function workOptions(g: Game) {
  return WORK_ORDER.map(id => {
    const at = g.works[id] ?? 0;
    const stages: [string, string][] = [[`${id}:0`, 'None'], ...WORKS[id].stages.map((st, i) => [`${id}:${i + 1}`, `${i + 1}. ${st.name}`] as [string, string])];
    return `<optgroup label="${WORKS[id].name}">${options(stages, `${id}:${at}`)}</optgroup>`;
  }).join('');
}

const feastList = (g: Game) => g.feasts.map(f => `Y${f.year} ${FEASTS[f.size].name}`).join(', ') || 'none';

function panelHtml(g: Game) {
  const crops = CROP_IDS.map(c => [c, `${CROPS[c].name} (${seasonList(c)})`] as [string, string]);
  return `
    <h2>Dev menu <kbd>\`</kbd></h2>
    <section><h3>Money <small id="dev-money">$${g.money}</small></h3>
      <div class="row"><input name="money" type="number" value="100" aria-label="Amount">
        <button data-dev="give">Give</button><button data-dev="setMoney">Set</button></div></section>
    <section><h3>Weather <small id="dev-weather">${WEATHER[g.weather].name}</small></h3>
      <div class="row"><select name="weather" aria-label="Weather">${options(WEATHER_IDS.map(w => [w, `${WEATHER[w].glyph} ${WEATHER[w].name}`]), g.weather)}</select>
        <button data-dev="weather">Set</button></div></section>
    <section><h3>Calendar</h3>
      <div class="row">
        <label>Year <input name="year" type="number" min="1" value="${yearOf(g)}"></label>
        <label>Season <select name="season">${options(SEASON_NAMES.map((n, i) => [String(i), n]), String(seasonIdx(g)))}</select></label>
      </div><div class="row">
        <label>Week <select name="week">${options(range(TUNING.weeksPerSeason).map(n => [String(n), String(n)]), String(g.week))}</select></label>
        <label>Day <select name="day">${options(range(TUNING.weekDays).map(n => [String(n), String(n)]), String(g.dayInWeek))}</select></label>
        <button data-dev="go">Go</button></div></section>
    <section><h3>Seeds</h3>
      <div class="row"><select name="crop" aria-label="Crop">${options(crops)}</select></div>
      <div class="row"><select name="edition" aria-label="Edition">${options(EDITIONS.map(e => [e, e === 'none' ? 'Plain' : `${e[0].toUpperCase()}${e.slice(1)}`]))}</select>
        <input name="count" type="number" min="1" max="20" value="1" aria-label="How many">
        <button data-dev="seed">Give</button></div></section>
    <section><h3>Items</h3>
      <div class="row"><select name="heirloom" aria-label="Heirloom">${options(HEIRLOOM_IDS.map(h => [h, HEIRLOOMS[h].name]))}</select>
        <button data-dev="heirloom">Give</button></div>
      <div class="row"><select name="forecast" aria-label="Forecast">${options(FORECAST_IDS.map(f => [f, FORECASTS[f].name]))}</select>
        <button data-dev="forecast">Give</button></div>
      <div class="row"><select name="fixture" aria-label="Fixture">${options(SHED_ORDER.map(f => [f, FIXTURES[f].name]))}</select>
        <button data-dev="fixture">Give</button></div>
      <div class="row"><select name="work" aria-label="Work">${workOptions(g)}</select>
        <button data-dev="work">Set</button></div>
      <div class="row"><button data-dev="land">Clear all land</button><button data-dev="noWorks">Remove all works</button></div>
      <div class="row"><button data-dev="everything">Give everything</button></div></section>
    <section><h3>Harvest feasts <small id="dev-feasts">${feastList(g)}</small></h3>
      <div class="row"><select name="feast" aria-label="Feast">${options(FEAST_ORDER.map(f => [f, FEASTS[f].name]))}</select></div>
      <div class="row"><label>Year <input name="feastYear" type="number" min="1" value="${Math.max(1, yearOf(g) - 1)}"></label>
        <button data-dev="feast">Host</button><button data-dev="noFeasts">Clear</button></div>
      <p class="hint">A feast decks the farm for week 1 of the next year's Spring.</p></section>
    <section><h3>Time</h3>
      <div class="row"><select name="hour" aria-label="Hour">${options(HOURS)}</select>
        <button data-dev="hour">Set the clock</button></div>
      <label class="check"><input name="freeTime" type="checkbox"${cheats.freeTime ? ' checked' : ''}> Stop the clock</label></section>
    <section><h3>Go to</h3>
      <div class="row"><button data-dev="warp-farm">Farm</button><button data-dev="warp-road">Road</button>
        <button data-dev="warp-town">Town</button><button data-dev="warp-store">Store door</button></div></section>
    <section><h3>Crops</h3>
      <div class="row"><button data-dev="ripenAll">Ripen all</button><button data-dev="ripenOne">Ripen faced</button></div>
      <div class="row"><button data-dev="removeAll">Remove all</button><button data-dev="removeOne">Remove faced</button></div></section>
    <p id="dev-note" role="status"></p>`;
}

export interface DevHost { game: () => Game; refresh: () => void }

/** Add the menu's button and panel to the page. The backquote key opens and closes it. */
export function mountDevMenu(host: DevHost) {
  const tab = document.createElement('button');
  tab.id = 'dev-tab'; tab.textContent = 'Dev'; tab.setAttribute('aria-expanded', 'false');
  const panel = document.createElement('aside');
  panel.id = 'dev-menu'; panel.hidden = true; panel.setAttribute('aria-label', 'Dev menu');
  document.body.append(tab, panel);

  const toggle = (open = panel.hidden) => {
    if (open) panel.innerHTML = panelHtml(host.game());
    panel.hidden = !open;
    tab.setAttribute('aria-expanded', String(open));
  };
  const note = (text: string) => { panel.querySelector('#dev-note')!.textContent = text; };
  const done = (text: string) => {
    note(text);
    host.refresh();
    const m = panel.querySelector('#dev-money');
    if (m) m.textContent = `$${host.game().money}`;
    const w = panel.querySelector('#dev-weather');
    if (w) w.textContent = WEATHER[host.game().weather].name;
    const f = panel.querySelector('#dev-feasts');
    if (f) f.textContent = feastList(host.game());
  };

  const actions: Record<string, (g: Game) => void> = {
    give: g => { giveMoney(g, num(panel, 'money')); done(`You have $${g.money}.`); },
    setMoney: g => { setMoney(g, num(panel, 'money')); done(`You have $${g.money}.`); },
    go: g => {
      setCalendar(g, (num(panel, 'year') - 1) * 4 + num(panel, 'season') + 1, num(panel, 'week'), num(panel, 'day'));
      say(g, `${SEASON_NAMES[seasonIdx(g)]}, year ${yearOf(g)}, week ${g.week}, day ${g.dayInWeek}.`);
      done('Calendar set. That week begins afresh.');
    },
    seed: g => {
      const crop = val(panel, 'crop') as CropId, edition = val(panel, 'edition') as Edition;
      const n = giveSeeds(g, crop, edition, num(panel, 'count'));
      const grows = inSeason(crop, seasonIdx(g)) as boolean;
      done(`${n} × ${CROPS[crop].name} added to the Pouch${grows ? ' and your hand' : '. Out of season, so not in your hand'}.`);
    },
    heirloom: g => {
      const id = val(panel, 'heirloom') as HeirloomId;
      done(giveHeirloom(g, id) ? `${HEIRLOOMS[id].name} given.` : `You have the ${HEIRLOOMS[id].name} already.`);
    },
    forecast: g => { const id = val(panel, 'forecast') as ForecastId; giveForecast(g, id); done(`${FORECASTS[id].name} given.`); },
    fixture: g => { const id = val(panel, 'fixture') as FixtureId; giveFixture(g, id); done(`${FIXTURES[id].name} is in the shed. R places it.`); },
    land: g => done(`${clearAllLand(g)} meadows cleared.`),
    work: g => {
      const [id, stage] = val(panel, 'work').split(':');
      const at = setWork(g, id as WorkId, Number(stage));
      done(at ? `${WORKS[id as WorkId].name}: ${WORKS[id as WorkId].stages[at - 1].name}.` : `${WORKS[id as WorkId].name}: nothing built.`);
    },
    weather: g => {
      const id = val(panel, 'weather') as WeatherId;
      setWeather(g, id);
      say(g, `${WEATHER[id].name} this week. ${WEATHER[id].text}.`);
      done(`${WEATHER[id].name} until the week ends.`);
    },
    feast: g => {
      const size = val(panel, 'feast') as FeastId, year = num(panel, 'feastYear');
      setFeast(g, year, size);
      done(`${FEASTS[size].name} hosted for year ${Math.max(1, Math.floor(year))}.`);
    },
    noFeasts: g => done(`${clearFeasts(g)} feasts cleared.`),
    noWorks: g => done(`${removeAllWorks(g)} stages removed.`),
    everything: g => {
      HEIRLOOM_IDS.forEach(h => giveHeirloom(g, h));
      SHED_ORDER.forEach(f => giveFixture(g, f));
      clearAllLand(g); buildAllWorks(g);
      done('Every heirloom, fixture, meadow and work is yours.');
    },
    hour: g => {
      setHour(g, num(panel, 'hour'));
      done(`It is ${clockText(g)}.`);
    },
    'warp-farm': g => { warpTo(g, 'farm'); done('On the farm.'); },
    'warp-road': g => { warpTo(g, 'road'); done('On the road.'); },
    'warp-town': g => { warpTo(g, 'town'); done('In town.'); },
    'warp-store': g => { warpTo(g, 'store'); done('At the store door.'); },
    ripenAll: g => done(`${ripenCrops(g)} crops ripe.`),
    ripenOne: g => { const n = ripenCrops(g, true); done(n ? 'Ripe.' : 'No crop on the tile you face.'); },
    removeAll: g => done(`${removeCrops(g)} crops pulled up.`),
    removeOne: g => { const n = removeCrops(g, true); done(n ? 'Pulled up.' : 'No crop on the tile you face.'); },
  };

  panel.addEventListener('click', e => {
    const key = (e.target as HTMLElement).closest<HTMLElement>('[data-dev]')?.dataset.dev;
    if (key) actions[key]?.(host.game());
  });
  // Typing in the panel must not walk the farmer or pick seeds.
  for (const type of ['keydown', 'keyup'] as const) panel.addEventListener(type, e => e.stopPropagation());
  panel.addEventListener('change', e => {
    if ((e.target as HTMLInputElement).name !== 'freeTime') return;
    cheats.freeTime = (e.target as HTMLInputElement).checked;
    done(cheats.freeTime ? 'The clock is stopped.' : 'The clock runs as normal.');
  });
  tab.addEventListener('click', () => toggle());
  window.addEventListener('keydown', e => {
    if (e.code !== 'Backquote' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    toggle();
  });
  return { toggle };
}
