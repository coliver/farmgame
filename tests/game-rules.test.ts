// Branch-by-branch coverage of the rules in src/game.ts.
import { describe, expect, it } from 'vitest';
import {
  BEDSIDE, FIELD, INDOORS, ROOM, SPAWN, basketSize, inHouse, buy, choosePack, clockText, compostProduce, compostSeed,
  dayLength, facingTile, fertilise, msPerMinute, sunUp, tick, fillOrder, fillable, fixtureAt, interact, buySeeds, saveSeed,
  leaveShop, move, newRun, placeFixture, plotAt, refreshHand, selectSeed, selectedProduce,
  sellSelected, previewAction, skipPack, sleep, tileAt, toggleShip, untill, useForecast, type Game,
} from '../src/game';
import { HEIRLOOMS, TUNING, packetPrice, type CropId, type Edition, type HeirloomId } from '../src/data';

const fx = FIELD.x0, fy = FIELD.y0;
/** The latest message that isn't one of the Almanac's notices. */
const lastText = (g: Game) => g.log.filter(l => l.tone !== 'stamp').at(-1)?.text ?? '';

function farm(seed = 7): Game {
  const g = newRun(seed);
  g.phase = 'farm';
  return g;
}
function faceField(g: Game, x = fx, y = fy) { g.player = { x, y: y - 1, facing: 'down' }; }
function planted(g: Game, crop: CropId, edition: Edition = 'none', x = fx, y = fy) {
  const p = plotAt(g, x, y)!;
  p.tilled = true;
  p.crop = { seed: { uid: 10_000 + x * 100 + y, crop, edition }, age: 0, target: 2, ripe: false };
  return p;
}
function produce(g: Game, crop: CropId, n: number, quality: 0 | 1 | 2 | 3 = 0) {
  for (let i = 0; i < n; i++) g.basket.push({ uid: 20_000 + g.basket.length, crop, quality });
}

describe('map and derived values', () => {
  it('treats out-of-bounds as trees and finds plots only on the field', () => {
    expect(tileAt(-1, 0)).toBe('tree');
    expect(tileAt(99, 99)).toBe('tree');
    const g = farm();
    expect(plotAt(g, 0, 0)).toBeNull();
    expect(plotAt(g, fx, fy)).not.toBeNull();
    expect(fixtureAt(g, fx, fy)).toBeNull();
  });

  it('formats the clock across morning, afternoon and past midnight', () => {
    const g = farm();
    expect(clockText(g)).toBe('6:00 am');
    g.minutes = 7 * 60 + 5; expect(clockText(g)).toBe('1:00 pm'); // in ten-minute steps
    g.minutes = 7 * 60 + 19.9; expect(clockText(g)).toBe('1:10 pm');
    g.minutes = 19 * 60; expect(clockText(g)).toBe('1:00 am');
    g.heirlooms = ['earlyRiser'];
    g.minutes = 0; expect(clockText(g)).toBe('4:00 am');
  });

  it('heirlooms change day length and basket size', () => {
    const g = farm();
    expect(dayLength(g)).toBe(TUNING.dayMinutes);
    g.heirlooms = ['earlyRiser', 'bigBasket'];
    expect(dayLength(g)).toBe(TUNING.dayMinutes + 120);
    expect(basketSize(g)).toBe(TUNING.basketSize + 4);
  });

  it('facingTile follows every direction', () => {
    const g = farm();
    g.player = { x: 5, y: 5, facing: 'up' }; expect(facingTile(g)).toEqual({ x: 5, y: 4 });
    g.player.facing = 'left'; expect(facingTile(g)).toEqual({ x: 4, y: 5 });
    g.player.facing = 'right'; expect(facingTile(g)).toEqual({ x: 6, y: 5 });
  });

  it('newRun works without an explicit seed', () => {
    const g = newRun();
    expect(g.pouch).toHaveLength(10); // a few seeds to start, and the rest bought
    expect(g.hand).toHaveLength(3); // one card for each kind: Radish, Parsnip and Kale
  });
});

describe('the last action of the day counts that night', () => {
  /** One minute before 2 am, facing the first field plot. */
  function dusk(g = farm()) {
    faceField(g);
    g.minutes = dayLength(g) - 1;
    return g;
  }
  /** Let the last minute run out. */
  const bedtime = (g: Game) => tick(g, msPerMinute(g));

  it('watering counts for that night, and the plot wakes up dry', () => {
    const g = dusk();
    const p = planted(g, 'carrot');
    interact(g);
    expect(g.dayInWeek).toBe(1);
    bedtime(g);
    expect(g.dayInWeek).toBe(2);
    expect(p.crop!.age).toBe(1);
    expect(p.watered).toBe(false);
    expect(g.can).toBe(TUNING.canMax - 1);
  });

  it('planting spends one seed, and the kind drops out with its last', () => {
    const g = dusk();
    plotAt(g, fx, fy)!.tilled = true;
    const seed = g.hand[0], held = g.pouch.filter(s => s.crop === seed.crop).length;
    interact(g);
    expect(plotAt(g, fx, fy)!.crop!.seed).toBe(seed);
    expect(g.pouch).not.toContain(seed);
    expect(g.pouch.filter(s => s.crop === seed.crop)).toHaveLength(held - 1);
    g.pouch = g.pouch.filter(s => s.crop !== seed.crop);
    refreshHand(g);
    expect(g.hand.some(s => s.crop === seed.crop)).toBe(false);
  });

  it('a crop harvested at dusk is in the basket by morning', () => {
    const g = dusk();
    planted(g, 'carrot').crop!.ripe = true;
    interact(g);
    bedtime(g);
    expect(g.dayInWeek).toBe(2);
    expect(g.basket).toHaveLength(1);
  });

  it('a watered regrowing crop grows the night it is harvested', () => {
    const g = dusk();
    const p = planted(g, 'strawberry');
    p.crop!.ripe = true; p.watered = true;
    interact(g);
    bedtime(g);
    expect(p.crop!.age).toBe(1);
  });
});

describe('un-tilling', () => {
  it('turns an empty plot back to grass, keeps its richness and frees it for a fixture', () => {
    const g = farm();
    faceField(g);
    const p = plotAt(g, fx, fy)!;
    Object.assign(p, { tilled: true, watered: true, richness: 2 });
    untill(g);
    expect(p).toMatchObject({ tilled: false, watered: false, richness: 2 });
    expect(g.minutes).toBe(0);
    expect(g.cues).toEqual(['untill']);
    g.shed = { sprinkler: 1 }; g.placing = 'sprinkler';
    placeFixture(g);
    expect(g.fixtures).toHaveLength(1);
  });

  it('refuses a planted plot, grass and anything off the field, at no cost', () => {
    const g = farm();
    faceField(g);
    untill(g); // grass
    const p = planted(g, 'carrot');
    untill(g);
    expect(p.tilled).toBe(true);
    expect(p.crop).not.toBeNull();
    expect(lastText(g)).toContain('Something is growing');
    g.player = { x: 3, y: 5, facing: 'up' };
    untill(g); // the path
    expect(g.cues).toEqual(['deny', 'deny', 'deny']);
    expect(g.minutes).toBe(0);
  });
});

describe('movement and the clock', () => {
  it('blocks movement into solid tiles; steps cost no clock time', () => {
    const g = farm();
    g.player = { x: 2, y: 4, facing: 'down' };
    expect(move(g, 'up')).toBe(false); // the farmhouse wall
    expect(move(g, 'down')).toBe(true);
    expect(g.minutes).toBe(0);
  });

  it('reads the keepsake shelf and the rosette board in the farmhouse', () => {
    const g = farm();
    const wall = { x: INDOORS.x + ROOM.shelf.x - ROOM.doorway.x, y: INDOORS.y - (ROOM.doorway.y - ROOM.floor.y0) + 1 };
    g.player = { ...wall, facing: 'up' }; // under the shelf, on the floor's back row
    expect(previewAction(g)!.label).toBe('Keepsakes, 0 of 6');
    interact(g);
    expect(g.log.at(-1)!.text).toMatch(/^The keepsake shelf is empty/);
    g.almanac.keepsakes = ['sundial', 'birdbath'];
    interact(g);
    expect(g.log.at(-1)!.text).toBe('On the shelf: Sundial and Birdbath. 4 more to earn in the Almanac.');
    g.player = { x: wall.x + ROOM.rosettes.x - ROOM.shelf.x, y: wall.y, facing: 'up' }; // under the rosette board
    expect(previewAction(g)!.label).toBe('No rosettes yet');
    g.fairs = [{ year: 1, best: null }, { year: 2, best: { crop: 'pumpkin', quality: 2 } }];
    expect(previewAction(g)!.label).toBe('Fair rosettes, 2');
    interact(g);
    expect(g.log.at(-1)!.text).toBe('Year 2: best in show, a Gold Pumpkin. Year 1: a rosette from the fair.');
    expect(g.minutes).toBe(0);
  });

  it('steps in at the farmhouse door and out through its doorway', () => {
    const g = farm();
    g.player = { ...SPAWN, facing: 'down' };
    expect(move(g, 'up')).toBe(true); // into the door
    expect(g.player).toMatchObject({ ...INDOORS, facing: 'up' });
    expect(inHouse(g.player.x, g.player.y)).toBe(true);
    expect(g.cues).toContain('doorIn');
    expect(move(g, 'down')).toBe(true); // onto the doorway, and out
    expect(g.player).toMatchObject({ ...SPAWN, facing: 'down' });
    expect(g.cues).toContain('doorOut');
    expect(g.minutes).toBe(0);
  });

  it('the clock runs in real time: 6 am to 2 am in 14 minutes', () => {
    const g = farm();
    expect(dayLength(g)).toBe(20 * 60);
    tick(g, 7000);
    expect(clockText(g)).toBe('6:10 am');
    tick(g, 14 * 60 * 1000 - 7000 - 1);
    expect(g.dayInWeek).toBe(1);
    expect(clockText(g)).toBe('1:50 am');
  });

  it('stands still while a panel is open, and before the farm begins', () => {
    const g = farm();
    g.modal = 'ship'; tick(g, 60_000);
    expect(g.minutes).toBe(0);
    g.modal = null; g.phase = 'intro'; tick(g, 60_000);
    expect(g.minutes).toBe(0);
  });

  it('says so at midnight, and at 2 am sends you home to bed', () => {
    const g = farm();
    g.minutes = 18 * 60 - 1; // 11:59 pm
    tick(g, 2 * msPerMinute(g));
    expect(g.log.some(l => l.text.startsWith('Midnight'))).toBe(true);
    expect(g.cues).toContain('midnight');
    g.minutes = dayLength(g) - 1;
    g.player = { x: 10, y: 5, facing: 'right' };
    tick(g, msPerMinute(g));
    expect(g.dayInWeek).toBe(2);
    expect(g.minutes).toBe(0);
    expect(g.player).toMatchObject(BEDSIDE); // wakes in the farmhouse, by the bed
    expect(g.log.some(l => l.text.includes('2 am'))).toBe(true);
  });

  it('the sun is up from 6 am to 8 pm, and the evening after stays night', () => {
    const g = farm();
    expect(sunUp(g)).toBe(0);
    g.minutes = 7 * 60; expect(sunUp(g)).toBe(0.5);
    g.minutes = 16 * 60; expect(sunUp(g)).toBe(1);
  });

  it('refuses actions once the day is already spent', () => {
    const g = farm();
    // Simulate a spent day that has not rolled over yet (e.g. extra daylight removed).
    g.minutes = dayLength(g);
    faceField(g);
    interact(g);
    expect(plotAt(g, fx, fy)!.tilled).toBe(false);
  });
});

describe('interact', () => {
  it('opens the farmhouse, bin and compost', () => {
    const g = farm();
    g.player = { x: 3, y: 4, facing: 'up' }; interact(g); expect(g.modal).toBeNull(); expect(g.player).toMatchObject(INDOORS);
    g.player = { ...BEDSIDE, facing: 'up' }; interact(g); expect(g.modal).toBe('sleep');
    g.modal = null; g.player = { x: 6, y: 4, facing: 'up' }; interact(g); expect(g.modal).toBe('ship');
    g.modal = null; g.player = { x: 8, y: 4, facing: 'up' }; interact(g); expect(g.modal).toBe('compost');
  });

  it('refills at the well or pond, but not when full', () => {
    const g = farm();
    g.player = { x: 16, y: 4, facing: 'up' };
    interact(g);
    expect(lastText(g)).toMatch(/already full/);
    g.can = 2;
    interact(g);
    expect(g.can).toBe(TUNING.canMax);
    g.can = 0;
    g.player = { x: 14, y: 3, facing: 'up' }; // pond
    interact(g);
    expect(g.can).toBe(TUNING.canMax);
  });

  it('does nothing facing plain path or grass', () => {
    const g = farm();
    g.player = { x: 10, y: 5, facing: 'up' };
    interact(g);
    expect(g.minutes).toBe(0);
  });

  it('describes a fixture standing on a plot', () => {
    const g = farm();
    g.fixtures.push({ id: 'scarecrow', x: fx, y: fy });
    faceField(g);
    interact(g);
    expect(lastText(g)).toMatch(/Scarecrow\. U lifts it/);
    expect(g.minutes).toBe(0);
  });

  it('Golden Hoe tills for free', () => {
    const g = farm();
    g.heirlooms = ['goldenHoe'];
    faceField(g);
    interact(g);
    expect(plotAt(g, fx, fy)!.tilled).toBe(true);
    expect(g.minutes).toBe(0);
  });

  it('cannot plant with an empty hand', () => {
    const g = farm();
    plotAt(g, fx, fy)!.tilled = true;
    g.hand = [];
    faceField(g);
    interact(g);
    expect(lastText(g)).toMatch(/No seed to plant/);
  });

  it('watering: empty can, its cost, then ripeness report', () => {
    const g = farm();
    const p = planted(g, 'kale');
    faceField(g);
    g.can = 0;
    interact(g);
    expect(lastText(g)).toMatch(/can is empty/);
    g.can = 5;
    interact(g);
    expect(p.watered).toBe(true);
    expect(g.minutes).toBe(0);
    interact(g);
    expect(lastText(g)).toBe('Kale: ripe in 2 days.');
    p.crop!.age = 1;
    interact(g);
    expect(lastText(g)).toBe('Kale: ripe in 1 day.');
  });
});

describe('harvest', () => {
  it('refuses when the basket is full', () => {
    const g = farm();
    planted(g, 'kale').crop!.ripe = true;
    produce(g, 'radish', basketSize(g));
    faceField(g);
    interact(g);
    expect(lastText(g)).toMatch(/basket is full/);
  });

  it('gold edition pays, perennial regrows, plain crops leave the plot', () => {
    const g = farm();
    const gold = planted(g, 'kale', 'gold'); gold.crop!.ripe = true;
    const per = planted(g, 'kale', 'perennial', fx + 1); per.crop!.ripe = true;
    const money = g.money;
    faceField(g); interact(g);
    expect(g.money).toBe(money + 2);
    // counted in the year's earnings for the fair; the week's tally is sales and orders only
    expect(g.year.earned).toBe(2);
    expect(g.stats.earned).toBe(2);
    expect(g.weekEarned).toBe(0);
    expect(gold.crop).toBeNull();
    faceField(g, fx + 1); interact(g);
    expect(per.crop).not.toBeNull();
    expect(per.crop!.target).toBe(2);
  });

  it('twin harvest is capped by basket room; iridium edition sets quality', () => {
    const g = farm();
    produce(g, 'radish', basketSize(g) - 1);
    planted(g, 'kale', 'twin').crop!.ripe = true;
    faceField(g); interact(g);
    expect(g.basket).toHaveLength(basketSize(g));
    const h = farm();
    planted(h, 'kale', 'iridium').crop!.ripe = true;
    faceField(h); interact(h);
    expect(h.basket[0].quality).toBe(3);
  });

  it('potatoes sometimes give two', () => {
    let two = false;
    for (let s = 1; s < 60 && !two; s++) {
      const g = farm(s);
      planted(g, 'potato').crop!.ripe = true;
      faceField(g); interact(g);
      two = g.basket.length === 2;
    }
    expect(two).toBe(true);
  });

  it('the Horn of Plenty sometimes gives one more, if the basket has room, and adds no seeds', () => {
    let more = false, plain = false;
    for (let s = 1; s < 120 && !(more && plain); s++) {
      const g = farm(s);
      g.heirlooms = ['hornOfPlenty'];
      const pouch = g.pouch.length;
      planted(g, 'kale').crop!.ripe = true;
      faceField(g); interact(g);
      expect(g.pouch).toHaveLength(pouch);
      if (g.basket.length === 2) { more = true; expect(lastText(g)).toMatch(/Horn of Plenty/); }
      else plain = true;
    }
    expect(more && plain).toBe(true);
    for (let s = 1; s < 60; s++) {
      const g = farm(s);
      g.heirlooms = ['hornOfPlenty'];
      produce(g, 'radish', basketSize(g) - 1);
      planted(g, 'kale').crop!.ripe = true;
      faceField(g); interact(g);
      expect(g.basket).toHaveLength(basketSize(g));
      expect(lastText(g)).not.toMatch(/Horn of Plenty/);
    }
  });

  it('Lucky Clover sometimes lifts a harvest a quality, but never past Iridium', () => {
    let lifted = false, plain = false;
    for (let s = 1; s < 40 && !(lifted && plain); s++) {
      const g = farm(s);
      g.heirlooms = ['luckyClover'];
      planted(g, 'kale').crop!.ripe = true;
      faceField(g); interact(g);
      if (g.basket[0].quality === 1) { lifted = true; expect(lastText(g)).toMatch(/Lucky Clover/); }
      else plain = true;
    }
    expect(lifted && plain).toBe(true);
    const g = farm();
    g.heirlooms = ['luckyClover'];
    planted(g, 'kale', 'iridium').crop!.ripe = true;
    faceField(g); interact(g);
    expect(g.basket[0].quality).toBe(3);
  });
});

describe('fertilise, fixtures, seeds', () => {
  it('fertilise needs a tilled plot and fertiliser, and caps at Gold', () => {
    const g = farm();
    faceField(g);
    fertilise(g); expect(lastText(g)).toMatch(/Face a tilled plot/);
    plotAt(g, fx, fy)!.tilled = true;
    fertilise(g); expect(lastText(g)).toMatch(/No fertiliser/);
    g.fertiliser = 3;
    fertilise(g); expect(lastText(g)).toMatch(/Silver/);
    fertilise(g); expect(lastText(g)).toMatch(/Gold/);
    fertilise(g); expect(lastText(g)).toMatch(/as rich as it gets/);
    expect(g.fertiliser).toBe(1);
  });

  it('fixtures need something in the shed and open grass or untilled field', () => {
    const g = farm();
    faceField(g);
    placeFixture(g); expect(lastText(g)).toMatch(/Nothing to place/);
    g.shed = { sprinkler: 1, scarecrow: 1 }; g.placing = 'sprinkler';
    plotAt(g, fx, fy)!.tilled = true;
    placeFixture(g); expect(lastText(g)).toMatch(/grass or untilled field/);
    plotAt(g, fx, fy)!.tilled = false;
    placeFixture(g); expect(g.fixtures).toEqual([{ id: 'sprinkler', x: fx, y: fy }]);
    expect(g.shed).toEqual({ scarecrow: 1 });
    expect(g.placing).toBe('scarecrow'); // the next kind in the shed
    placeFixture(g); expect(g.fixtures).toHaveLength(1); // occupied
    g.player = { x: 10, y: 5, facing: 'up' }; // facing the lane
    placeFixture(g); expect(g.fixtures).toHaveLength(1);
    g.player.facing = 'down'; // grass
    placeFixture(g); expect(g.fixtures).toHaveLength(2);
    expect(g.placing).toBeNull();
    expect(g.minutes).toBe(0);
  });

  it('selectSeed ignores out-of-range indexes', () => {
    const g = farm();
    selectSeed(g, 2); expect(g.selected).toBe(2);
    selectSeed(g, 99); expect(g.selected).toBe(2);
    selectSeed(g, -1); expect(g.selected).toBe(2);
  });
});

describe('forecasts', () => {
  it('an empty slot does nothing', () => {
    const g = farm();
    g.forecasts = [];
    useForecast(g, 0);
    expect(g.log).toHaveLength(0);
  });

  it('rain waters every tilled plot', () => {
    const g = farm();
    const p = planted(g, 'kale');
    g.forecasts = ['rain'];
    useForecast(g, 0);
    expect(p.watered).toBe(true);
    expect(g.forecasts).toHaveLength(0);
  });

  it('heatwave grows crops and can ripen them; long day adds daylight', () => {
    const g = farm();
    const p = planted(g, 'kale');
    p.crop!.target = 1;
    g.forecasts = ['heatwave', 'longDay'];
    useForecast(g, 0);
    expect(p.crop!.ripe).toBe(true);
    useForecast(g, 0);
    tick(g, 180 * msPerMinute(g)); // three hours stand still
    expect(g.minutes).toBe(0);
    tick(g, msPerMinute(g));
    expect(g.minutes).toBeCloseTo(1);
  });

  it('seed forecasts need a selected seed', () => {
    const g = farm();
    g.hand = [];
    g.forecasts = ['lightning'];
    useForecast(g, 0);
    expect(g.forecasts).toEqual(['lightning']);
  });

  it('lightning, twin moon and hard frost act on the selected seed', () => {
    const g = farm();
    g.selected = 0;
    const seed = g.hand[0];
    g.forecasts = ['lightning', 'twinMoon'];
    useForecast(g, 0); expect(seed.edition).toBe('gold');
    useForecast(g, 0); expect(seed.edition).toBe('twin');
    g.forecasts = ['hardFrost'];
    const pouch = g.pouch.length;
    useForecast(g, 0);
    expect(g.pouch).toHaveLength(pouch - 1);
    expect(g.pouch.includes(seed)).toBe(false);
  });
});

describe('the shipping bin and compost', () => {
  it('picks any amount of produce, in order, and ignores produce that is not in the basket', () => {
    const g = farm();
    produce(g, 'kale', 12);
    for (const p of g.basket) toggleShip(g, p.uid);
    expect(g.shipSel).toHaveLength(12);
    toggleShip(g, g.basket[0].uid);
    expect(selectedProduce(g)).toEqual(g.basket.slice(1));
    toggleShip(g, 99_999);
    expect(g.shipSel).toHaveLength(11);
  });

  it('sells the picked produce at its price, quality included, and counts it for the week', () => {
    const g = farm();
    produce(g, 'carrot', 1, 0); // $3
    produce(g, 'carrot', 1, 1); // $3 × 1.5, rounded up: $5
    produce(g, 'radish', 1, 2); // $1 × 2: $2
    produce(g, 'kale', 1, 3);   // $2 × 3: $6
    expect(sellSelected(g)).toBe(0); // nothing picked
    const money = g.money;
    g.basket.slice(0, 4).forEach(p => toggleShip(g, p.uid));
    expect(sellSelected(g)).toBe(16);
    expect(g.money).toBe(money + 16);
    expect(g.weekEarned).toBe(16);
    expect(g.stats.earned).toBe(16);
    expect(g.basket).toHaveLength(0);
    expect(g.shipSel).toHaveLength(0);
    expect(g.cues).toContain('sell');
    expect(lastText(g)).toBe('Sold 4 produce for $16.');
  });

  it('heirlooms raise prices: each family, and Gold-or-better with the Golden Hoe', () => {
    const g = farm();
    g.heirlooms = ['rootCellar', 'sweetTooth', 'goldenHoe'];
    produce(g, 'radish', 1, 0);   // 1 + 1 root
    produce(g, 'squash', 1, 0);   // 4 + 1 fruit
    produce(g, 'kale', 1, 2);     // 4 + 1 gold
    produce(g, 'kale', 1, 1);     // 3, Silver gets nothing
    g.basket.forEach(p => toggleShip(g, p.uid));
    expect(sellSelected(g)).toBe(2 + 5 + 5 + 3);
    g.heirlooms = ['kitchenGarden', 'threshingFloor'];
    produce(g, 'kale', 1, 0);     // 2 + 1 greens
    produce(g, 'corn', 1, 0);     // 3 + 1 field
    produce(g, 'radish', 1, 0);   // 1
    g.basket.forEach(p => toggleShip(g, p.uid));
    expect(sellSelected(g)).toBe(3 + 4 + 1);
  });

  it('fills an order with exactly the produce it asks for, paying its reward and any seed', () => {
    const g = farm();
    g.orders = [
      { kind: 'crop', crop: 'kale', count: 2, minQuality: 0, reward: 16, seed: 'cabbage', filled: false },
      { kind: 'family', family: 'Greens', count: 2, minQuality: 1, reward: 30, filled: false },
    ];
    produce(g, 'kale', 3);
    toggleShip(g, g.basket[0].uid);
    expect(fillable(g)).toEqual([]);
    expect(fillOrder(g, 0)).toBe(false);
    expect(g.cues).toContain('deny');
    toggleShip(g, g.basket[1].uid);
    expect(fillable(g)).toEqual([0]); // the Greens order wants Silver
    const money = g.money, pouch = g.pouch.length;
    expect(fillOrder(g, 0)).toBe(true);
    expect(g.money).toBe(money + 16);
    expect(g.orders[0].filled).toBe(true);
    expect(g.basket).toHaveLength(1);
    expect(g.pouch).toHaveLength(pouch + 1);
    expect(g.pouch[g.pouch.length - 1].crop).toBe('cabbage');
    expect(g.stats.ordersFilled).toBe(1);
    expect(g.cues).toContain('order');
    expect(lastText(g)).toBe('Order filled: 2 Kale. +$16, and a Cabbage seed for your Pouch.');
    expect(fillOrder(g, 5)).toBe(false); // no such order
  });

  it('a filled order cannot be filled twice; one without a seed says so plainly', () => {
    const g = farm();
    g.orders = [{ kind: 'sisters', count: 3, minQuality: 0, reward: 36, filled: false }];
    for (const c of ['corn', 'bean', 'squash'] as const) produce(g, c, 1);
    g.basket.forEach(p => toggleShip(g, p.uid));
    fillOrder(g, 0);
    expect(lastText(g)).toBe('Order filled: Three Sisters. +$36.');
    for (const c of ['corn', 'bean', 'squash'] as const) produce(g, c, 1);
    g.basket.forEach(p => toggleShip(g, p.uid));
    expect(fillOrder(g, 0)).toBe(false);
  });

  it('compost uses charges, makes fertiliser and takes a spare seed from the Pouch', () => {
    const g = farm();
    const pouch = g.pouch.length, kinds = g.hand.length;
    compostSeed(g, 0);
    expect(g.fertiliser).toBe(1);
    expect(g.pouch).toHaveLength(pouch - 1);
    expect(g.hand).toHaveLength(kinds);
    compostSeed(g, 99); // no such seed
    expect(g.compostLeft).toBe(TUNING.compostCharges - 1);
    produce(g, 'kale', 1);
    toggleShip(g, g.basket[0].uid);
    compostProduce(g, g.basket[0].uid);
    expect(g.basket).toHaveLength(0);
    expect(g.shipSel).toHaveLength(0);
    compostProduce(g, 12345); // no such produce
    expect(g.fertiliser).toBe(2);
    expect(g.compostLeft).toBe(TUNING.compostCharges - 2);
    g.compostLeft = 0;
    compostSeed(g, 0); expect(lastText(g)).toMatch(/No compost charges/);
    compostProduce(g, 1); expect(lastText(g)).toMatch(/No compost charges/);
  });
});

describe('the seed hand', () => {
  it('offers one seed of each crop and edition that grows this season, whatever the Pouch holds', () => {
    const g = farm();
    const season = g.hand.map(s => s.crop);
    expect(new Set(season).size).toBe(season.length);
    expect(g.hand.length).toBeLessThan(g.pouch.length);
    g.pouch.push({ uid: 900, crop: 'radish', edition: 'gold' });
    refreshHand(g);
    expect(g.hand.filter(s => s.crop === 'radish').map(s => s.edition).sort()).toEqual(['gold', 'none']);
  });

  it('keeps the pick on its kind when the hand is laid out again', () => {
    const g = farm();
    selectSeed(g, 2);
    const kind = g.hand[2].crop;
    g.pouch.push({ uid: 901, crop: g.hand[0].crop, edition: 'twin' });
    refreshHand(g);
    expect(g.hand[g.selected].crop).toBe(kind);
  });

  it('leaves nothing picked when nothing in the Pouch grows this season', () => {
    const g = farm();
    g.pouch = g.pouch.filter(s => s.crop === 'melon');
    refreshHand(g);
    expect(g.hand).toEqual([]);
    expect(g.selected).toBe(-1);
  });

  it('buys a packet of seeds in season, for coins and no daylight', () => {
    const g = farm();
    g.money = 100;
    const held = g.pouch.filter(s => s.crop === 'carrot').length;
    expect(buySeeds(g, 'carrot')).toBe(true);
    expect(g.pouch.filter(s => s.crop === 'carrot')).toHaveLength(held + TUNING.packet);
    expect(g.money).toBe(100 - packetPrice('carrot'));
    expect(g.minutes).toBe(0);
    expect(g.cues).toContain('coin');
  });

  it('will not sell seeds out of season or beyond the purse', () => {
    const g = farm();
    g.money = 100;
    const pouch = g.pouch.length;
    expect(buySeeds(g, 'melon')).toBe(false); // a summer crop, in spring
    expect(lastText(g)).toMatch(/does not grow this season/);
    g.money = packetPrice('carrot') - 1;
    expect(buySeeds(g, 'carrot')).toBe(false);
    expect(lastText(g)).toMatch(/costs \$/);
    expect(g.pouch).toHaveLength(pouch);
  });

  it('prices a packet at about half what its crops sell for, and a little more for one that regrows', () => {
    expect(packetPrice('radish')).toBe(3);
    expect(packetPrice('cabbage')).toBe(13);
    expect(packetPrice('strawberry')).toBe(Math.round(3 * TUNING.packet / 2) + 2);
  });

  it('saves a seed from produce, spending no compost charge', () => {
    const g = farm();
    produce(g, 'melon', 1);
    const uid = g.basket[0].uid, pouch = g.pouch.length;
    saveSeed(g, 99999); // no such produce
    expect(g.pouch).toHaveLength(pouch);
    saveSeed(g, uid);
    expect(g.basket).toHaveLength(0);
    expect(g.pouch).toHaveLength(pouch + 1);
    expect(g.pouch.at(-1)).toMatchObject({ crop: 'melon', edition: 'none' });
    expect(g.compostLeft).toBe(TUNING.compostCharges);
  });

  it('a neighbour leaves a packet when a farm has nothing to plant, grow or sell, and cannot afford one', () => {
    const g = farm();
    g.pouch = []; g.basket = []; g.money = 0;
    for (const p of g.plots) p.crop = null;
    g.dayInWeek = TUNING.weekDays;
    sleep(g); leaveShop(g);
    expect(g.pouch).toHaveLength(TUNING.packet);
    expect(g.pouch.every(s => s.crop === 'radish')).toBe(true);
    expect(g.hand.length).toBe(1);
  });

  it('leaves it be when there is anything left to go on with', () => {
    for (const keep of ['money', 'basket', 'crop'] as const) {
      const g = farm();
      g.pouch = []; g.basket = []; g.money = 0;
      for (const p of g.plots) p.crop = null;
      if (keep === 'money') g.money = 50;
      if (keep === 'basket') produce(g, 'kale', 1);
      if (keep === 'crop') planted(g, 'kale');
      g.dayInWeek = TUNING.weekDays;
      sleep(g); leaveShop(g);
      expect(g.pouch).toHaveLength(0);
    }
  });
});

describe('night and week end', () => {
  it('a season turn names the season, and counts the crops that fall asleep', () => {
    const g = farm();
    planted(g, 'kale');
    g.week = TUNING.weeksPerSeason; g.phase = 'shop';
    leaveShop(g);
    expect(g.log.map(l => l.text)).toContain('Summer arrives. 1 crop sleeps until its season comes round.');
    planted(g, 'carrot', 'none', fx + 1);
    g.week = TUNING.weeksPerSeason; g.phase = 'shop';
    leaveShop(g);
    // Fall: the carrot is in season again, the kale still sleeps
    expect(g.log.map(l => l.text)).toContain('Fall arrives. 1 crop sleeps until its season comes round.');
    planted(g, 'parsnip', 'none', fx + 2);
    g.week = TUNING.weeksPerSeason; g.phase = 'shop';
    leaveShop(g);
    expect(g.log.map(l => l.text)).toContain('Winter arrives. 1 crop sleeps until its season comes round.');
    g.plots.forEach(p => { p.crop = null; });
    g.week = TUNING.weeksPerSeason; g.phase = 'shop';
    leaveShop(g);
    expect(g.log.map(l => l.text)).toContain('Spring arrives.');
  });
});

describe('the traveling cart', () => {
  function cart(money = 100) {
    const g = farm();
    g.dayInWeek = TUNING.weekDays;
    sleep(g);
    g.money = money;
    return g;
  }

  it('stocks two heirlooms and two packs', () => {
    const g = cart();
    expect(g.shop.map(s => s.kind)).toEqual(['heirloom', 'heirloom', 'pack', 'pack']);
    expect(g.shop.slice(2).every(s => s.id === 'seed' || s.id === 'forecast')).toBe(true);
    expect(g.summary).not.toBeNull();
  });

  it('never offers an heirloom you own, and offers none once you have them all', () => {
    const g = farm();
    const all = Object.keys(HEIRLOOMS) as HeirloomId[];
    g.heirlooms = all.filter(h => h !== 'luckyClover');
    g.dayInWeek = TUNING.weekDays;
    sleep(g);
    expect(g.shop.filter(s => s.kind === 'heirloom').map(s => s.id)).toEqual(['luckyClover']);
    leaveShop(g);
    g.heirlooms = all;
    g.dayInWeek = TUNING.weekDays;
    sleep(g);
    expect(g.shop.map(s => s.kind)).toEqual(['pack', 'pack']);
  });

  it('buy handles sold, unaffordable, heirlooms and every pack, with no limit on heirlooms', () => {
    const g = cart(0);
    expect(buy(g, 99)).toBeNull();
    expect(buy(g, 0)).toBe('Not enough money.');
    g.money = 100;
    g.heirlooms = ['hornOfPlenty', 'bigBasket', 'rootCellar', 'sweetTooth', 'earlyRiser', 'goldenHoe'];
    g.shop[0] = { kind: 'heirloom', id: 'luckyClover', cost: 7, sold: false };
    expect(buy(g, 0)).toBeNull();
    expect(g.heirlooms).toHaveLength(7);
    expect(g.heirlooms).toContain('luckyClover');
    expect(buy(g, 0)).toBeNull(); // already sold
    expect(g.money).toBe(93);

    for (const kind of ['seed', 'forecast'] as const) {
      g.shop[3] = { kind: 'pack', id: kind, cost: 3, sold: false };
      buy(g, 3);
      expect(g.pack!.kind).toBe(kind);
      skipPack(g);
      expect(g.pack).toBeNull();
    }
  });

  it('choosing from packs: seeds go to the pouch, forecasts need room', () => {
    const g = cart();
    expect(choosePack(g, 0)).toBeNull(); // no pack open
    g.shop[3] = { kind: 'pack', id: 'seed', cost: 3, sold: false };
    buy(g, 3);
    const size = g.pouch.length;
    expect(choosePack(g, 3)).toBeNull(); // past the last option: nothing taken, pack still open
    expect(choosePack(g, -1)).toBeNull();
    expect(g.pouch).toHaveLength(size);
    expect(g.pack).not.toBeNull();
    const seed = g.pack!.seeds![1];
    choosePack(g, 1);
    expect(g.pouch).toContain(seed);
    g.shop[4] = { kind: 'pack', id: 'forecast', cost: 3, sold: false };
    buy(g, 4);
    g.forecasts = ['rain', 'rain'];
    expect(choosePack(g, 0)).toMatch(/slots are full/);
    g.forecasts = [];
    expect(choosePack(g, 0)).toBeNull();
    expect(g.forecasts).toHaveLength(1);
  });

  it('seed packets roll editions some of the time', () => {
    const g = cart(10_000);
    const editions = new Set<string>();
    for (let i = 0; i < 40; i++) {
      g.shop[3] = { kind: 'pack', id: 'seed', cost: 0, sold: false };
      buy(g, 3);
      g.pack!.seeds!.forEach(s => editions.add(s.edition));
      skipPack(g);
    }
    expect(editions.has('none')).toBe(true);
    expect(editions.size).toBeGreaterThan(2);
  });

});

describe('previewAction', () => {
  /** Each case sets up the facing tile; the preview must match what E then does. */
  const cases: [string, (g: Game) => void, string | null][] = [
    ['grass beside the path', g => { g.player = { x: 2, y: 4, facing: 'down' }; }, null],
    ['the door', g => { g.player = { ...SPAWN, facing: 'up' }; }, 'Go inside'],
    ['the bed', g => { g.player = { ...BEDSIDE, facing: 'up' }; }, 'Sleep'],
    ['the bin', g => { g.player = { x: 6, y: 4, facing: 'up' }; }, 'Sell produce'],
    ['the compost heap', g => { g.player = { x: 8, y: 4, facing: 'up' }; }, 'Compost'],
    ['the well, can full', g => { g.player = { x: 16, y: 4, facing: 'up' }; }, 'The can is full'],
    ['the well, can low', g => { g.player = { x: 16, y: 4, facing: 'up' }; g.can = 2; }, 'Refill the can'],
    ['untilled ground', g => faceField(g), 'Till'],
    ['untilled ground, Golden Hoe', g => { faceField(g); g.heirlooms = ['goldenHoe']; }, 'Till'],
    ['bramble', g => { g.player = { x: 3, y: 5, facing: 'down' }; }, 'Bramble'],
    ['the well, Copper Can', g => { g.player = { x: 16, y: 4, facing: 'up' }; g.heirlooms = ['copperCan']; }, 'Refill the can'],
    ['a fixture', g => { faceField(g); g.fixtures.push({ id: 'scarecrow', x: fx, y: fy }); }, 'Scarecrow'],
    ['an empty plot', g => { faceField(g); plotAt(g, fx, fy)!.tilled = true; }, 'Plant '],
    ['an empty plot, no seeds', g => { faceField(g); plotAt(g, fx, fy)!.tilled = true; g.hand = []; }, 'No seed in hand'],
    ['a dry crop', g => { faceField(g); planted(g, 'kale'); }, 'Water Kale'],
    ['a dry crop, can empty', g => { faceField(g); planted(g, 'kale'); g.can = 0; }, 'Can empty: refill at the well'],
    ['a watered crop', g => { faceField(g); planted(g, 'kale').watered = true; }, 'Kale: ripe in 2 days'],
    ['a watered crop, one day left', g => { faceField(g); const p = planted(g, 'kale'); p.watered = true; p.crop!.age = 1; }, 'Kale: ripe in 1 day'],
    ['a ripe crop', g => { faceField(g); planted(g, 'corn').crop!.ripe = true; }, 'Harvest Corn'],
    ['a ripe crop, basket full', g => { faceField(g); planted(g, 'corn').crop!.ripe = true; produce(g, 'kale', basketSize(g)); }, 'Basket full'],
  ];

  for (const [name, setup, label] of cases) {
    it(`${name}: says what E does`, () => {
      const g = farm();
      setup(g);
      const p = previewAction(g);
      if (label === null) { expect(p).toBeNull(); return; }
      expect(p!.label.startsWith(label)).toBe(true);
      interact(g);
      expect(g.minutes).toBe(0);
      if (p!.kind === 'blocked') expect(g.cues).toContain('deny');
    });
  }

  it('names the seed it would plant', () => {
    const g = farm();
    faceField(g);
    plotAt(g, fx, fy)!.tilled = true;
    g.hand = [{ uid: 1, crop: 'cabbage', edition: 'none' }];
    g.selected = 0;
    expect(previewAction(g)).toEqual({ label: 'Plant Cabbage', kind: 'go' });
  });
});
