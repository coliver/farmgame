// Heirlooms and the homestead: land to clear, things to place and lift, and what they change.
import { describe, expect, it } from 'vitest';
import { FIXTURES, HOMESTEAD, LAND, TUNING, type FixtureId } from '../src/data';
import {
  STORE, SPAWN, H, W, onFarm, buyFixture, buyHomestead, buySeeds, buy, canSize, cyclePlacing, choosePlacing, groundAt, homestead, interact, landAt,
  move, newRun, placeFixture, plotAt, previewAction, sleep, storeStock, untill, walkSpeed, walkable, type Game,
} from '../src/game';

function farm(seed = 3): Game {
  const g = newRun(seed);
  g.phase = 'farm';
  return g;
}
const lastText = (g: Game) => g.log[g.log.length - 1]?.text ?? '';

describe('the meadows', () => {
  it('are bramble until cleared: solid, and no plot to till', () => {
    const g = farm();
    for (const l of Object.values(LAND)) {
      expect(landAt(l.x0, l.y0)).toBe(l.id);
      expect(groundAt(g, l.x1, l.y1)).toBe('brush');
      expect(plotAt(g, l.x0, l.y0)).toBeNull();
      expect(walkable(g, l.x0, l.y0)).toBe(false);
    }
    expect(landAt(SPAWN.x, SPAWN.y)).toBeNull();
    g.player = { x: 3, y: 5, facing: 'down' };
    interact(g);
    expect(lastText(g)).toMatch(/Cart can have the west meadow cleared/);
    expect(g.minutes).toBe(0);
    expect(move(g, 'down')).toBe(false);
  });

  it('are cleared at the Cart, west first, and become field to till', () => {
    const g = farm();
    expect(homestead(g)[0]).toEqual({ kind: 'land', id: 'west', cost: LAND.west.cost });
    g.money = LAND.west.cost - 1;
    expect(buyHomestead(g, 0)).toBe('Not enough money.');
    expect(g.land).toEqual([]);
    g.money = 5000;
    expect(buyHomestead(g, 0)).toBeNull();
    expect(g.cues).toContain('clear');
    expect(g.land).toEqual(['west']);
    expect(g.money).toBe(5000 - LAND.west.cost);
    expect(groundAt(g, 2, 8)).toBe('field');
    expect(walkable(g, 2, 8)).toBe(true);
    g.player = { x: 3, y: 5, facing: 'down' };
    interact(g);
    expect(plotAt(g, 3, 6)!.tilled).toBe(true);
    expect(homestead(g)[0]).toEqual({ kind: 'land', id: 'east', cost: LAND.east.cost });
    buyHomestead(g, 0);
    expect(g.land).toEqual(['west', 'east']);
    expect(homestead(g)[0]).toMatchObject({ id: 'farEast' }); // then the big meadows, out on the other screens
    g.money = 100000;
    for (const id of ['farEast', 'south', 'corner']) expect(buyHomestead(g, 0)).toBeNull(), expect(g.land).toContain(id);
    expect(homestead(g)).toEqual([]); // nothing left to clear: the Cart's land is done
  });

  it('lie wholly on one farm screen, clear of each other, and the big ones clear into richer soil', () => {
    const g = farm();
    const lands = Object.values(LAND);
    for (const l of lands) {
      expect(Math.floor(l.x0 / W)).toBe(Math.floor(l.x1 / W));
      expect(Math.floor(l.y0 / H)).toBe(Math.floor(l.y1 / H));
      expect(onFarm(l.x1, l.y1)).toBe(true);
      for (const o of lands) if (o !== l) expect(l.x1 < o.x0 || o.x1 < l.x0 || l.y1 < o.y0 || o.y1 < l.y0).toBe(true);
    }
    g.money = 100000;
    while (homestead(g).length) buyHomestead(g, 0);
    for (const l of lands) {
      for (let y = l.y0; y <= l.y1; y++) for (let x = l.x0; x <= l.x1; x++) {
        expect(groundAt(g, x, y)).toBe('field');
        expect(plotAt(g, x, y)!.richness).toBe(l.richness);
      }
    }
  });
});

describe('things for the farm', () => {
  it('come from the store in bundles, and wait in the shed', () => {
    const g = farm();
    g.money = 100;
    expect(storeStock().map(it => it.id)).toEqual(HOMESTEAD);
    expect(buyFixture(g, 'tree' as FixtureId)).toBeNull(); // not on the shelf
    expect(g.money).toBe(100);
    buyFixture(g, 'stones');
    expect(g.shed).toEqual({ stones: FIXTURES.stones.per });
    expect(g.placing).toBe('stones');
    buyFixture(g, 'bench');
    expect(g.shed).toEqual({ stones: 5, bench: 1 });
    expect(g.placing).toBe('stones'); // what was chosen stays chosen
    expect(g.money).toBe(100 - FIXTURES.stones.cost - FIXTURES.bench.cost);
  });

  it('are not bought on credit', () => {
    const g = farm();
    g.money = FIXTURES.bench.cost - 1;
    expect(buyFixture(g, 'bench')).toBe('Not enough money.');
    expect(g.shed).toEqual({});
    expect(g.cues).toContain('deny');
  });

  it('are on sale at the store door, which opens the store, and nowhere else', () => {
    const g = farm();
    g.player = { x: -2 * W + STORE.door.x, y: STORE.door.y + 1, facing: 'up' };
    expect(previewAction(g)).toEqual({ label: 'Go into the store', kind: 'info' });
    interact(g);
    expect(g.modal).toBe('store');
    expect(g.cues).toContain('shopBell');
    expect(buySeeds(g, 'radish')).toBe(true);
    expect(g.money).toBe(10 - 3);
  });

  it('are chosen by name or in turn', () => {
    const g = farm();
    cyclePlacing(g); // an empty shed: nothing to choose
    expect(g.placing).toBeNull();
    g.shed = { fence: 2 }; g.placing = 'fence';
    cyclePlacing(g); // only one kind
    expect(g.placing).toBe('fence');
    g.shed = { fence: 2, skep: 1, sprinkler: 1 };
    cyclePlacing(g); expect(g.placing).toBe('skep');
    cyclePlacing(g); expect(g.placing).toBe('sprinkler');
    cyclePlacing(g, -1); expect(g.placing).toBe('skep');
    choosePlacing(g, 'lantern'); expect(g.placing).toBe('skep'); // not in the shed
    choosePlacing(g, 'fence'); expect(g.placing).toBe('fence');
    g.placing = null;
    cyclePlacing(g); expect(g.placing).toBe('sprinkler');
  });

  it('go on grass, and lift again with U for nothing', () => {
    const g = farm();
    g.shed = { bench: 1 }; g.placing = 'bench';
    g.player = { x: 10, y: 5, facing: 'up' };
    placeFixture(g); // the lane is kept clear
    expect(g.fixtures).toHaveLength(0);
    g.player = { x: 10, y: 4, facing: 'up' };
    placeFixture(g);
    expect(g.fixtures).toEqual([{ id: 'bench', x: 10, y: 3 }]);
    expect(g.shed).toEqual({});
    expect(g.placing).toBeNull();
    expect(walkable(g, 10, 3)).toBe(false);
    expect(previewAction(g)!.label).toBe('Bench');
    interact(g);
    expect(lastText(g)).toMatch(/Bench\. U lifts it/);
    untill(g);
    expect(g.fixtures).toHaveLength(0);
    expect(g.shed).toEqual({ bench: 1 });
    expect(g.placing).toBe('bench');
    expect(g.cues).toContain('lift');
    expect(g.minutes).toBe(0);
    // lifting chooses what was lifted, so it can be set straight down elsewhere
    g.shed = { bench: 1, fence: 2 }; g.placing = 'fence';
    placeFixture(g);
    choosePlacing(g, 'bench');
    untill(g); // lifts the fence just placed
    expect(g.shed).toEqual({ bench: 1, fence: 2 });
    expect(g.placing).toBe('fence');
  });

  it('stepping stones are walked on, and quicker underfoot, like the lane', () => {
    const g = farm();
    g.player = { x: 5, y: 4, facing: 'down' };
    expect(walkSpeed(g)).toBe(TUNING.walkSpeed * TUNING.pathBoost); // the lane
    g.player = { x: 5, y: 5, facing: 'down' };
    expect(walkSpeed(g)).toBe(TUNING.walkSpeed);
    expect(TUNING.pathBoost).toBeGreaterThan(1);
    g.fixtures.push({ id: 'stones', x: 5, y: 5 }, { id: 'fence', x: 6, y: 5 });
    expect(walkSpeed(g)).toBe(TUNING.walkSpeed * TUNING.pathBoost);
    expect(walkable(g, 5, 5)).toBe(true);
    expect(walkable(g, 6, 5)).toBe(false);
    g.player = { x: 5, y: 4, facing: 'down' };
    move(g, 'down');
    expect(g.player).toMatchObject({ x: 5, y: 5 });
  });

  it('a stone or Sprinkler on the field keeps that plot from being tilled', () => {
    const g = farm();
    g.fixtures.push({ id: 'stones', x: 6, y: 6 });
    g.player = { x: 6, y: 5, facing: 'down' };
    interact(g);
    expect(plotAt(g, 6, 6)!.tilled).toBe(false);
  });

  it('a Sprinkler on grass waters the tilled plots beside it', () => {
    const g = farm();
    g.fixtures.push({ id: 'sprinkler', x: 6, y: 5 });
    plotAt(g, 6, 6)!.tilled = true;
    sleep(g);
    expect(plotAt(g, 6, 6)!.watered).toBe(true);
  });
});

describe('heirlooms', () => {
  it('the Copper Can holds more, and fills when it comes', () => {
    const g = farm();
    expect(canSize(g)).toBe(TUNING.canMax);
    g.can = 3;
    g.phase = 'shop';
    g.money = 100;
    g.shop = [{ kind: 'heirloom', id: 'copperCan', cost: 60, sold: false }];
    buy(g, 0);
    expect(canSize(g)).toBe(TUNING.copperCanMax);
    expect(g.can).toBe(TUNING.copperCanMax);
  });
});
