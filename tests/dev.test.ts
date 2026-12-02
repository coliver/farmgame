// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { FIELD, walkable, cheats, feastShowing, newRun, plotAt, screenAt, seasonIdx, setCalendar, tick, clockText, type Game } from '../src/game';
import { devWanted } from '../src/dev-flag';
import { warpTo, setHour, setWeather, clearFeasts, setFeast, removeAllWorks, setWork, buildAllWorks, clearAllLand, giveFixture, giveForecast, giveHeirloom, giveMoney, giveSeeds, mountDevMenu, removeCrops, ripenCrops, setMoney } from '../src/dev';
import { HEIRLOOMS, LAND_ORDER, SHED_ORDER, TUNING, WORKS, WORK_ORDER } from '../src/data';

function farm() {
  const g = newRun(7);
  g.phase = 'farm';
  return g;
}
function plant(g: Game, x: number, y: number) {
  const p = plotAt(g, x, y)!;
  p.tilled = true;
  p.crop = { seed: { uid: 900 + x, crop: 'carrot', edition: 'none' }, age: 0, target: 3, ripe: false };
  return p;
}

describe('dev cheats', () => {
  it('every warp lands on open ground, not in the woods', () => {
    for (const id of ['farm', 'road', 'town', 'store'] as const) {
      const g = farm();
      warpTo(g, id);
      expect(walkable(g, g.player.x, g.player.y), id).toBe(true);
    }
  });

  it('give and set money, never below nothing', () => {
    const g = farm();
    giveMoney(g, 90);
    expect(g.money).toBe(TUNING.startMoney + 90);
    giveMoney(g, -1000);
    expect(g.money).toBe(0);
    setMoney(g, 55);
    expect(g.money).toBe(55);
  });

  it('seeds in season go to the pouch and show in the hand as one new kind; others only to the pouch', () => {
    const g = farm();
    const pouch = g.pouch.length, hand = g.hand.length;
    giveSeeds(g, 'carrot', 'gold', 2);
    expect(g.pouch.length).toBe(pouch + 2);
    expect(g.hand.length).toBe(hand + 1);
    expect(g.hand[g.selected]).toMatchObject({ crop: 'carrot', edition: 'gold' });
    giveSeeds(g, 'melon'); // a summer crop, in spring
    expect(g.pouch.length).toBe(pouch + 3);
    expect(g.hand.length).toBe(hand + 1);
  });

  it('ripens and removes every crop, or only the faced one', () => {
    const g = farm();
    const a = plant(g, FIELD.x0, FIELD.y0), b = plant(g, FIELD.x0 + 1, FIELD.y0);
    g.player = { x: FIELD.x0, y: FIELD.y0 - 1, facing: 'down' };
    expect(ripenCrops(g, true)).toBe(1);
    expect(a.crop).toMatchObject({ ripe: true, age: 3 });
    expect(b.crop!.ripe).toBe(false);
    expect(ripenCrops(g)).toBe(2);
    expect(b.crop!.ripe).toBe(true);
    expect(removeCrops(g, true)).toBe(1);
    expect(a.crop).toBeNull();
    expect(b.crop).not.toBeNull();
    g.player.facing = 'up'; // nothing to the north
    expect(removeCrops(g, true)).toBe(0);
    expect(removeCrops(g)).toBe(1);
    expect(b.crop).toBeNull();
  });

  it('sets the calendar, with a fresh week, and the day count that follows', () => {
    const g = farm();
    setCalendar(g, 7, 2, 4); // year 2, Fall
    expect(seasonIdx(g)).toBe(2);
    expect(g.week).toBe(2);
    expect(g.dayInWeek).toBe(4);
    expect(g.dayCount).toBe((6 * TUNING.weeksPerSeason + 1) * TUNING.weekDays + 4);
    expect(g.minutes).toBe(0);
    expect(g.hand).toHaveLength(0); // none of the starting kinds grows in Fall, and no bundle has come
    giveSeeds(g, 'beet', 'none', 2);
    expect(g.hand.length).toBeGreaterThan(0);
    setCalendar(g, 1, 9, 9); // out of range clamps
    expect([g.week, g.dayInWeek]).toEqual([TUNING.weeksPerSeason, TUNING.weekDays]);
    g.phase = 'shop';
    setCalendar(g, 1, 1, 1);
    expect(g.phase).toBe('farm');
  });
});

describe('dev items', () => {
  it('gives heirlooms once, forecasts into the slots, fixtures to the shed', () => {
    const g = farm();
    expect(giveHeirloom(g, 'copperCan')).toBe(true);
    expect(giveHeirloom(g, 'copperCan')).toBe(false);
    expect(g.heirlooms).toEqual(['copperCan']);
    expect(g.can).toBe(20);
    giveForecast(g, 'heatwave'); // slot two
    expect(g.forecasts).toEqual(['rain', 'heatwave']);
    giveForecast(g, 'longDay'); // full: replaces the last
    expect(g.forecasts).toEqual(['rain', 'longDay']);
    giveFixture(g, 'fence');
    giveFixture(g, 'sundial');
    expect(g.shed.fence).toBeGreaterThan(1);
    expect(g.shed.sundial).toBe(1);
    expect(g.placing).toBe('fence');
  });

  it('clears all land, and sets, builds and removes works', () => {
    const g = farm();
    expect(clearAllLand(g)).toBe(LAND_ORDER.length);
    expect(clearAllLand(g)).toBe(0);
    expect(g.land).toEqual(LAND_ORDER);
    expect(buildAllWorks(g)).toBe(WORK_ORDER.length * 3);
    expect(WORK_ORDER.every(w => g.works[w] === WORKS[w].stages.length)).toBe(true);
    expect(removeAllWorks(g)).toBe(WORK_ORDER.length * 3);
    expect(setWork(g, 'lane', 2)).toBe(2);
    expect(g.works).toEqual({ lane: 2 });
    expect(setWork(g, 'lane', 9)).toBe(3); // clamps to its last stage
    expect(setWork(g, 'lane', 0)).toBe(0);
    expect(g.works).toEqual({});
    buildAllWorks(g);
    expect(removeAllWorks(g)).toBe(WORK_ORDER.length * 3);
    expect(g.works).toEqual({});
    expect(removeAllWorks(g)).toBe(0);
  });
});

describe('dev feasts', () => {
  it('one feast a year, kept in order, and shown the spring after', () => {
    const g = farm();
    setFeast(g, 2, 'grand');
    setFeast(g, 1, 'supper');
    setFeast(g, 2, 'feast'); // replaces year 2's
    expect(g.feasts).toEqual([{ year: 1, size: 'supper' }, { year: 2, size: 'feast' }]);
    setCalendar(g, 5, 1, 1); // year 2, Spring, week 1
    expect(feastShowing(g)).toBe('supper');
    expect(clearFeasts(g)).toBe(2);
    expect(feastShowing(g)).toBeNull();
  });
});

describe('dev weather', () => {
  it('showers water tilled plots now', () => {
    const g = farm();
    const wet = plant(g, FIELD.x0, FIELD.y0);
    wet.watered = false;
    setWeather(g, 'showers');
    expect(g.weather).toBe('showers');
    expect(wet.watered).toBe(true);
  });
});

describe('dev clock', () => {
  it('sets the hour, kept within the day, and from 4 am with Early Riser', () => {
    const g = farm();
    expect(setHour(g, 20)).toBe(20);
    expect(clockText(g)).toBe('8:00 pm');
    expect(setHour(g, 30)).toBe(25); // past 2 am: the day's last minute
    expect(setHour(g, 3)).toBe(6);
    g.heirlooms = ['earlyRiser'];
    expect(setHour(g, 4)).toBe(4);
  });
});

describe('dev stopped clock', () => {
  it('the clock stands still while it is on, and runs again once off', () => {
    const g = farm();
    cheats.freeTime = true;
    try {
      tick(g, 60_000);
      expect(g.minutes).toBe(0);
    } finally { cheats.freeTime = false; }
    tick(g, 60_000);
    expect(g.minutes).toBeGreaterThan(0);
  });
});

describe('dev flag', () => {
  beforeEach(() => localStorage.clear());
  it('is on only while ?dev is in the address, and forgets what an older build remembered', () => {
    expect(devWanted('')).toBe(false);
    expect(devWanted('?dev')).toBe(true);
    expect(devWanted('')).toBe(false);
    expect(devWanted('?dev=0')).toBe(false);
    localStorage.setItem('yield.dev', '1');
    expect(devWanted('')).toBe(false);
    expect(localStorage.getItem('yield.dev')).toBeNull();
  });
});

describe('dev panel', () => {
  it('opens on the backquote key, acts on the live game and keeps its keys from the game', () => {
    document.body.innerHTML = '';
    let g = farm();
    let refreshed = 0;
    const seen: string[] = [];
    window.addEventListener('keydown', e => seen.push(e.code));
    mountDevMenu({ game: () => g, refresh: () => { refreshed++; } });
    const panel = document.getElementById('dev-menu')!;
    expect(panel.hidden).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Backquote', cancelable: true }));
    expect(panel.hidden).toBe(false);

    const set = (name: string, v: string) => { (panel.querySelector(`[name="${name}"]`) as HTMLInputElement).value = v; };
    const press = (k: string) => panel.querySelector<HTMLElement>(`[data-dev="${k}"]`)!.click();
    set('money', '250'); press('give');
    expect(g.money).toBe(TUNING.startMoney + 250);
    set('year', '3'); set('season', '1'); set('week', '3'); set('day', '2'); press('go');
    expect([g.season, g.week, g.dayInWeek]).toEqual([10, 3, 2]);
    set('weather', 'market'); press('weather');
    expect(g.weather).toBe('market');
    expect(panel.querySelector('#dev-weather')!.textContent).toBe('Market week');
    set('feast', 'grand'); set('feastYear', '1'); press('feast');
    expect(g.feasts).toEqual([{ year: 1, size: 'grand' }]);
    expect(panel.querySelector('#dev-feasts')!.textContent).toBe('Y1 Grand feast');
    press('noFeasts');
    expect(g.feasts).toEqual([]);
    set('work', 'pond:2'); press('work');
    expect(g.works.pond).toBe(2);
    set('crop', 'melon'); set('edition', 'iridium'); set('count', '2'); press('seed');
    expect(g.pouch.filter(s => s.crop === 'melon' && s.edition === 'iridium').length).toBe(2);
    expect(g.hand.some(s => s.crop === 'melon')).toBe(true);
    const box = panel.querySelector<HTMLInputElement>('[name="freeTime"]')!;
    box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true }));
    expect(cheats.freeTime).toBe(true);
    box.checked = false; box.dispatchEvent(new Event('change', { bubbles: true }));
    expect(cheats.freeTime).toBe(false);
    press('warp-store');
    expect(g.player).toEqual({ x: -2 * 20 + 9, y: 4, facing: 'up' });
    press('warp-road'); expect(screenAt(g.player.x, g.player.y)!.id).toBe('road');
    press('warp-town'); expect(screenAt(g.player.x, g.player.y)!.id).toBe('town');
    press('warp-farm'); expect(screenAt(g.player.x, g.player.y)!.id).toBe('farm');
    press('everything');
    expect(g.heirlooms.length).toBe(Object.keys(HEIRLOOMS).length);
    expect(SHED_ORDER.every(f => (g.shed[f] ?? 0) > 0)).toBe(true);
    plant(g, FIELD.x0, FIELD.y0);
    press('ripenAll');
    expect(plotAt(g, FIELD.x0, FIELD.y0)!.crop!.ripe).toBe(true);
    press('removeAll');
    expect(plotAt(g, FIELD.x0, FIELD.y0)!.crop).toBeNull();
    expect(refreshed).toBeGreaterThanOrEqual(6);

    panel.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
    expect(seen).not.toContain('KeyW');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Backquote', cancelable: true }));
    expect(panel.hidden).toBe(true);
    g = farm();
  });
});
