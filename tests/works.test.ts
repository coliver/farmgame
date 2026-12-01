// @vitest-environment jsdom
// Works: bought a stage at a time, earning nothing, and carried through saves.
import { beforeEach, describe, expect, it } from 'vitest';
import { WORKS, WORK_ORDER } from '../src/data';
import { buyWork, newRun, nextStage, workStage, type Game } from '../src/game';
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
