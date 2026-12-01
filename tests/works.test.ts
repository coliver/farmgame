// @vitest-environment jsdom
// Works: bought a stage at a time, earning nothing, and carried through saves.
import { beforeEach, describe, expect, it } from 'vitest';
import { FEASTS, FEAST_ORDER, WORKS, WORK_ORDER } from '../src/data';
import {
  buyWork, feastHosted, feastShowing, hostFeast, leaveFair, leaveShop, newRun, nextStage, sleep, workStage, type Game,
} from '../src/game';
import { loadGame, saveGame } from '../src/save';

function cart(money = 0): Game {
  const g = newRun(3);
  g.phase = 'shop';
  g.money = money;
  return g;
}

describe('works', () => {
  it('have three stages each, dearer as they go', () => {
    expect(Object.keys(WORKS).sort()).toEqual([...WORK_ORDER].sort());
    for (const id of WORK_ORDER) expect(WORKS[id].stages.map(s => s.cost)).toEqual([1000, 2500, 5000]);
  });

  it('are bought in order, until finished', () => {
    const g = cart(999);
    expect(buyWork(g, 0)).toBe('Not enough money.');
    expect(g.works).toEqual({});
    g.money = 8600;
    for (let n = 1; n <= 3; n++) {
      expect(buyWork(g, 0)).toBeNull();
      expect(workStage(g, 'pond')).toBe(n);
    }
    expect(g.money).toBe(100);
    expect(g.cues.filter(c => c === 'build')).toHaveLength(3);
    expect(nextStage(g, 'pond')).toBeNull();
    expect(buyWork(g, 0)).toBeNull(); // finished: nothing more is taken
    expect(buyWork(g, 99)).toBeNull();
    expect(g.money).toBe(100);
  });

  describe('saved', () => {
    beforeEach(() => localStorage.clear());
    it('keeps what was built, and gives an older farm none', () => {
      const g = cart(1000);
      buyWork(g, 0);
      saveGame(g);
      expect(loadGame()!.works).toEqual({ pond: 1 });
      const data = JSON.parse(localStorage.getItem('yield.save')!);
      delete data.game.works;
      localStorage.setItem('yield.save', JSON.stringify(data));
      expect(loadGame()).toBeNull(); // a current save must have them
      localStorage.setItem('yield.save', JSON.stringify({ ...data, version: 5 }));
      expect(loadGame()!.works).toEqual({});
    });
  });
});

describe('the harvest feast', () => {
  /** A farm at the first year's fair. */
  function fair(money: number) {
    const g = newRun(3);
    Object.assign(g, { phase: 'farm', season: 4, week: 3, dayInWeek: 5 });
    sleep(g);
    g.money = money;
    return g;
  }

  it('costs more the larger it is', () => {
    expect(FEAST_ORDER.map(f => FEASTS[f].cost)).toEqual([1000, 4000, 10000]);
  });

  it('is hosted once, at the fair only', () => {
    const g = fair(999);
    expect(hostFeast(g, 0)).toBe('Not enough money.');
    expect(feastHosted(g)).toBeNull();
    g.money = 20_000;
    expect(hostFeast(g, 9)).toBeNull();
    expect(hostFeast(g, 1)).toBeNull();
    expect(g.feasts).toEqual([{ year: 1, size: 'feast' }]);
    expect(g.cues).toContain('feast');
    expect(feastHosted(g)).toBe('feast');
    hostFeast(g, 2);
    expect(g.money).toBe(16_000);
    leaveFair(g);
    expect(feastHosted(g)).toBeNull();
    hostFeast(g, 2); // the fair is over
    expect(g.feasts).toHaveLength(1);
  });

  it('decks the farm for the first week of the next Spring, and no longer', () => {
    const g = fair(1000);
    expect(feastShowing(g)).toBeNull();
    hostFeast(g, 0);
    leaveFair(g);
    leaveShop(g);
    expect(feastShowing(g)).toBe('supper');
    g.week = 2;
    expect(feastShowing(g)).toBeNull();
    Object.assign(g, { week: 1, season: 9 }); // a year later
    expect(feastShowing(g)).toBeNull();
  });

  it('is remembered, and an older farm has hosted none', () => {
    localStorage.clear();
    const g = fair(1000);
    hostFeast(g, 0);
    saveGame(g);
    expect(loadGame()!.feasts).toEqual(g.feasts);
    const data = JSON.parse(localStorage.getItem('yield.save')!);
    delete data.game.feasts;
    localStorage.setItem('yield.save', JSON.stringify({ ...data, version: 6 }));
    expect(loadGame()!.feasts).toEqual([]);
  });
});
