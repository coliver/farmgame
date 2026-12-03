// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FARM_COLS, FARM_ROWS, FIELD, interact, newRun, plotAt, say, sleep, useForecast, type Game } from '../src/game';
import { loadGame, saveGame } from '../src/save';

/** A run in progress, with one seed in the ground. */
function farm(): Game {
  const g = newRun(5);
  g.phase = 'farm';
  g.player = { x: FIELD.x0, y: FIELD.y0 - 1, facing: 'down' };
  interact(g); // till
  interact(g); // plant
  return g;
}
const reload = (g: Game) => { saveGame(g); return loadGame()!; };
const stored = () => JSON.parse(localStorage.getItem('yield.save')!);

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('saving', () => {
  it('restores the farm, and the run carries on exactly as it would have', () => {
    const g = farm();
    g.money = 42;
    const back = reload(g);
    expect(back.money).toBe(42);
    expect(back.plots).toEqual(g.plots);
    expect(back.hand).toEqual(g.hand);
    for (const run of [g, back]) { run.heirlooms = ['luckyClover']; sleep(run); }
    expect(back.plots).toEqual(g.plots);
    expect(back.rngState).toBe(g.rngState);
  });

  it('keeps each seed in the hand tied to its Pouch entry, and a sown one out of it', () => {
    const back = reload(farm());
    const owned = (uid: number) => back.pouch.find(s => s.uid === uid);
    for (const s of back.hand) expect(s).toBe(owned(s.uid));
    const planted = plotAt(back, FIELD.x0, FIELD.y0)!.crop!.seed;
    expect(owned(planted.uid)).toBeUndefined();
    back.forecasts = ['lightning'];
    useForecast(back, 0);
    expect(owned(back.hand[back.selected].uid)!.edition).toBe('gold');
  });

  it('drops panels, picks, messages and sounds', () => {
    const g = farm();
    g.modal = 'ship'; g.shipSel = [1]; say(g, 'old news');
    expect(reload(g)).toMatchObject({ modal: null, shipSel: [], log: [], cues: [] });
  });

  it('ignores a missing, damaged or outdated save', () => {
    expect(loadGame()).toBeNull();
    localStorage.setItem('yield.save', '{not json');
    expect(loadGame()).toBeNull();
    localStorage.setItem('yield.save', JSON.stringify({ version: 1 }));
    expect(loadGame()).toBeNull();
    saveGame(farm());
    const old = stored();
    // a save from before orders replaced quotas
    localStorage.setItem('yield.save', JSON.stringify({ ...old, version: 1 }));
    expect(loadGame()).toBeNull();
    delete old.game.cues;
    localStorage.setItem('yield.save', JSON.stringify(old));
    expect(loadGame()).toBeNull();
  });

  it('carries a farm saved before seasons on, with a fair week and a fresh year', () => {
    const g = farm();
    g.money = 77;
    saveGame(g);
    const old = stored();
    for (const key of ['weather', 'year', 'fair']) Reflect.deleteProperty(old.game, key);
    localStorage.setItem('yield.save', JSON.stringify({ ...old, version: 2 }));
    const back = loadGame()!;
    expect(back.money).toBe(77);
    expect(back.weather).toBe('fair');
    expect(back.year).toEqual({ earned: 0, ordersFilled: 0, harvested: 0, kinds: [], best: null });
    expect(back.fair).toBeNull();
  });

  it('carries a farm saved with Charms on: they become Heirlooms, and fixtures go to the shed', () => {
    const g = farm();
    g.phase = 'shop';
    saveGame(g);
    const old = stored();
    for (const key of ['heirlooms', 'shed', 'placing', 'land']) Reflect.deleteProperty(old.game, key);
    old.game.charms = ['luckyClover', 'rootCellar'];
    old.game.fixtureInv = ['sprinkler', 'scarecrow', 'sprinkler'];
    old.game.shop = [
      { kind: 'charm', id: 'seedMaker', cost: 70, sold: false },
      { kind: 'fixture', id: 'sprinkler', cost: 60, sold: true },
      { kind: 'pack', id: 'seed', cost: 20, sold: false },
    ];
    old.game.player = { x: 2, y: 8, facing: 'left' }; // where bramble grows now
    localStorage.setItem('yield.save', JSON.stringify({ ...old, version: 3 }));
    const back = loadGame()!;
    expect(back.heirlooms).toEqual(['luckyClover', 'rootCellar']);
    expect(back.shed).toEqual({ sprinkler: 2, scarecrow: 1 });
    expect(back.placing).toBe('sprinkler');
    expect(back.land).toEqual([]);
    expect(back.shop.map(s => s.kind)).toEqual(['heirloom', 'pack']);
    expect(back.player).toEqual({ x: 3, y: 4, facing: 'down' });
    expect('charms' in back || 'fixtureInv' in back).toBe(false);
    // a farmer standing on open ground stays put
    old.game.player = { x: 10, y: 5, facing: 'up' };
    localStorage.setItem('yield.save', JSON.stringify({ ...old, version: 3 }));
    expect(loadGame()!.player).toEqual({ x: 10, y: 5, facing: 'up' });
  });

  it('lays a one-screen farm\'s plots into the 2 × 2 farm', () => {
    const g = farm();
    saveGame(g);
    const old = stored();
    old.version = 7;
    old.game.plots = Array.from({ length: 20 * 13 }, (_, i) => g.plots[Math.floor(i / 20) * FARM_COLS + (i % 20)]); // as saved: 20 across, 13 down
    localStorage.setItem('yield.save', JSON.stringify(old));
    const back = loadGame()!;
    expect(back.plots).toHaveLength(FARM_COLS * FARM_ROWS);
    expect(back.plots).toEqual(g.plots);
    expect(plotAt(back, FIELD.x0, FIELD.y0)!.tilled).toBe(true);
  });

  it('pins a rosette up for each fair a farm saved before fairs were recorded has held', () => {
    const g = farm();
    g.season = 10; // Spring of year 3: two fairs held
    saveGame(g);
    const old = stored();
    old.version = 8;
    delete old.game.fairs;
    localStorage.setItem('yield.save', JSON.stringify(old));
    expect(loadGame()!.fairs).toEqual([{ year: 1, best: null }, { year: 2, best: null }]);
    // with this year's fair still on, its best is known
    old.game.season = 8;
    old.game.phase = 'fair';
    old.game.fair = { year: 2, earned: 0, ordersFilled: 0, harvested: 1, kinds: ['pumpkin'], best: { crop: 'pumpkin', quality: 2 } };
    localStorage.setItem('yield.save', JSON.stringify(old));
    expect(loadGame()!.fairs).toEqual([{ year: 1, best: null }, { year: 2, best: { crop: 'pumpkin', quality: 2 } }]);
  });

  it('gives the Horn of Plenty to a farm that had Seed Maker', () => {
    const g = farm();
    saveGame(g);
    const old = stored();
    old.game.heirlooms = ['seedMaker', 'bigBasket'];
    old.game.shop = [{ kind: 'heirloom', id: 'seedMaker', cost: 110, sold: false }];
    localStorage.setItem('yield.save', JSON.stringify(old));
    const back = loadGame()!;
    expect(back.heirlooms).toEqual(['hornOfPlenty', 'bigBasket']);
    expect(back.shop[0].id).toBe('hornOfPlenty');
  });

  it('carries on without storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(() => saveGame(farm())).not.toThrow();
    expect(loadGame()).toBeNull();
  });
});
