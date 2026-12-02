// @vitest-environment jsdom
// How seasons, weather and the harvest fair show on screen.
import { beforeEach, describe, expect, it } from 'vitest';
import { TUNING } from '../src/data';
import { FIELD, leaveFair, newRun, plotAt, sleep, type Game } from '../src/game';
import { renderAll } from '../src/ui';
import { mountPage } from './dom';

const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const $$ = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const text = (sel: string) => $(sel)!.textContent!.replace(/\s+/g, ' ').trim();

function farm(seed = 5): Game {
  const g = newRun(seed);
  g.phase = 'farm';
  return g;
}

beforeEach(mountPage);

describe('seasons, weather and the fair on screen', () => {
  it("shows the week's weather as a glyph by the week, with its words in the hover card", () => {
    const g = farm();
    g.weather = 'showers';
    renderAll(g);
    const wx = $('#right .board .wx')!;
    expect(wx.textContent).toContain('☂');
    expect(wx.dataset.tipTitle).toBe('Showers');
  });

  it("the Pouch puts the season's seeds first and dims the ones waiting for theirs", () => {
    const g = farm();
    g.pouch.push({ uid: 9100, crop: 'melon', edition: 'none' });
    g.modal = 'pouch';
    renderAll(g);
    const asleep = $$('#overlay .card.seed.asleep');
    expect(asleep).toHaveLength(1);
    expect(asleep[0].dataset.tip).toContain('Grows in Summer');
    expect(text('#overlay .asleep-head')).toContain('Waiting for their season · 1');
    expect($$('#overlay .card.seed .seasons i.on.s0').length).toBeGreaterThan(0);
  });

  it('a sleeping crop offers Pull up on the touch pad', () => {
    const g = farm();
    g.player = { x: FIELD.x0, y: FIELD.y0 - 1, facing: 'down' };
    const p = plotAt(g, FIELD.x0, FIELD.y0)!;
    p.tilled = true;
    p.crop = { seed: { uid: 1, crop: 'corn', edition: 'none' }, age: 0, target: 4, ripe: false };
    renderAll(g);
    expect($$('#pad button').map(b => b.textContent!.trim())).toContain('Pull up');
  });

  it('a market week says so at the bin', () => {
    const g = farm();
    g.weather = 'market';
    g.modal = 'ship';
    renderAll(g);
    expect(text('#overlay .ship p.muted')).toContain('Market week');
  });

  it("the season's last Cart shows the bundle of seeds for the season ahead", () => {
    const g = farm();
    g.week = TUNING.weeksPerSeason;
    for (let d = 0; d < TUNING.weekDays; d++) sleep(g);
    renderAll(g);
    expect(text('#overlay .bundle h4')).toContain("Summer's seeds");
    expect($$('#overlay .bundle .card.seed')).toHaveLength(g.summary!.bundle!.length);
  });

  it('the harvest fair shows the year, best in show and the prize, then gives way to the Cart', () => {
    const g = farm();
    g.season = 4; g.week = TUNING.weeksPerSeason;
    Object.assign(g.year, { earned: 321, harvested: 64, ordersFilled: 1, kinds: ['kale', 'melon'], best: { crop: 'melon', quality: 2 } });
    for (let d = 0; d < TUNING.weekDays; d++) sleep(g);
    renderAll(g);
    expect(text('#overlay h2')).toBe('The Harvest Fair');
    expect(text('#overlay .ribbons')).toContain('$321');
    expect(text('#overlay .ribbons')).toContain('1order filled');
    expect(text('#overlay .best')).toContain('Gold Melon');
    expect($$('#overlay .prize .card.seed')).toHaveLength(3);
    leaveFair(g);
    renderAll(g);
    expect(text('#overlay h2')).toBe('Seed Packet'); // the prize still waits
  });
});
