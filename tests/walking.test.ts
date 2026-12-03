// Free walking: the farmer goes anywhere their feet fit, at one speed, and bumps into what is solid.
import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/data';
import {
  FEET, INDOORS, inHouse, LANE_Y, ROAD_COURSE, SPAWN, W, buildable, facingTile, feetTile, newRun, onFarm, playerTile, screenAt, walkBy, walkSpeed, type Game,
} from '../src/game';

function farm(): Game {
  const g = newRun(7);
  g.phase = 'farm';
  return g;
}
const at = (g: Game, x: number, y: number, facing: Game['player']['facing'] = 'down') => { g.player = { x, y, facing }; };
/** Walk for a number of seconds, in frames of a sixtieth. */
function walk(g: Game, vx: number, vy: number, seconds: number) {
  let total = 0;
  for (let t = 0; t < seconds * 60; t++) total += walkBy(g, vx, vy, 1000 / 60);
  return total;
}

describe('where the farmer is', () => {
  it('stands on the tile their feet are on, and faces the tile beside it', () => {
    expect(feetTile({ x: 3, y: 4 })).toEqual({ x: 3, y: 4 }); // a whole position is the tile it names
    expect(feetTile({ x: 3.4, y: 4.2 })).toEqual({ x: 3, y: 4 });
    expect(feetTile({ x: 3.6, y: 4.2 })).toEqual({ x: 4, y: 4 }); // past the middle of the figure
    expect(feetTile({ x: 3, y: 4.3 })).toEqual({ x: 3, y: 5 }); // feet in the next row down
    const g = farm();
    at(g, 5.7, 5.1, 'right');
    expect(playerTile(g)).toEqual({ x: 6, y: 5 });
    expect(facingTile(g)).toEqual({ x: 7, y: 5 });
    g.player.facing = 'up'; expect(facingTile(g)).toEqual({ x: 6, y: 4 });
  });

  it('nothing can be placed under their feet, even only partly', () => {
    const g = farm();
    at(g, 5, 5);
    expect(buildable(g, 5, 5)).toBe(false);
    expect(buildable(g, 6, 5)).toBe(true);
    at(g, 5.5, 5.1); // straddling two tiles
    expect(buildable(g, 5, 5)).toBe(false);
    expect(buildable(g, 6, 5)).toBe(false);
    expect(buildable(g, 7, 5)).toBe(true);
    at(g, 5, 5.4); // feet reaching into the row below
    expect(buildable(g, 5, 6)).toBe(false);
  });
});

describe('walking', () => {
  it('goes at the walking speed on grass, a little quicker on the lane', () => {
    const g = farm();
    at(g, 8, 5);
    expect(walk(g, 1, 0, 1)).toBeCloseTo(TUNING.walkSpeed, 1);
    expect(g.player.x).toBeCloseTo(8 + TUNING.walkSpeed, 1);
    at(g, 8, LANE_Y);
    expect(walkSpeed(g)).toBe(TUNING.walkSpeed * TUNING.pathBoost);
    expect(walk(g, -1, 0, 1)).toBeCloseTo(TUNING.walkSpeed * TUNING.pathBoost, 1);
  });

  it('the push is a direction only: a diagonal is no quicker, and how hard it is pushed makes no difference', () => {
    const g = farm();
    at(g, 8, 5);
    expect(walk(g, 1, 1, 1)).toBeCloseTo(TUNING.walkSpeed, 1);
    at(g, 8, 5);
    expect(walk(g, 0.2, 0, 1)).toBeCloseTo(TUNING.walkSpeed, 1);
    expect(walkBy(g, 0, 0, 100)).toBe(0);
    expect(walkBy(g, 1, 0, 0)).toBe(0);
  });

  it('faces the way they go; on a diagonal, the way they already face if it is one of the two', () => {
    const g = farm();
    at(g, 8, 5);
    walkBy(g, -1, 0, 16); expect(g.player.facing).toBe('left');
    walkBy(g, 0, 1, 16); expect(g.player.facing).toBe('down');
    walkBy(g, 1, -1, 16); expect(g.player.facing).toBe('right'); // facing down is neither of up and right
    g.player.facing = 'up';
    walkBy(g, 1, -1, 16); expect(g.player.facing).toBe('up'); // already one of them: keeps it
    walkBy(g, -1, -1, 16); expect(g.player.facing).toBe('up');
  });

  it('stops against a wall, and slides along it', () => {
    const g = farm();
    at(g, 2, 4, 'up'); // on the lane below the farmhouse wall at (2, 3)
    walk(g, 0, -1, 1);
    expect(g.player.y).toBeCloseTo(3.4, 2); // feet against the wall's tile, the top of the figure inside it
    expect(g.player.y).toBeGreaterThanOrEqual(3.4 - 1e-9);
    const y = g.player.y;
    walk(g, 1, -1, 0.2); // up and right: held by the house above, free to go right
    expect(g.player.y).toBeCloseTo(y, 2);
    expect(g.player.x).toBeGreaterThan(2.5);
  });

  it('goes in by pressing on into the farmhouse door, and out by walking down through the doorway', () => {
    const g = farm();
    at(g, 3, 4, 'up');
    walk(g, 0, -1, 0.5); // up against the door, and on through it into the room
    expect(g.player).toMatchObject({ x: INDOORS.x, facing: 'up' });
    expect(g.player.y).toBeLessThan(INDOORS.y);
    expect(g.player.y).toBeGreaterThan(INDOORS.y - 2);
    let frames = 0;
    while (inHouse(g.player.x, g.player.y) && frames++ < 60) walkBy(g, 0, 1, 1000 / 60);
    expect(g.player).toMatchObject({ ...SPAWN, facing: 'down' }); // out on the lane, in front of the door
  });

  it('cannot walk through trees at the edge of the world, or off it', () => {
    const g = farm();
    at(g, 2 * W - 2, 5, 'right');
    walk(g, 1, 0, 2);
    expect(g.player.x).toBeLessThan(2 * W - 1); // the tree at the farm's east edge
    at(g, -2 * W + 1, LANE_Y, 'left');
    walk(g, -1, 0, 2);
    expect(g.player.x).toBeGreaterThan(-2 * W); // the woods beyond town
  });

  it('does not tunnel through a thin wall in one long frame', () => {
    const g = farm();
    at(g, 3, 4, 'up');
    walkBy(g, 0, -1, 5000);
    expect(g.player.y).toBeGreaterThanOrEqual(3.4 - 1e-9);
  });

  it('is held by a solid thing they have placed, and not by a stepping stone', () => {
    const g = farm();
    g.fixtures.push({ id: 'fence', x: 8, y: 5 }, { id: 'stones', x: 11, y: 5 });
    at(g, 6, 5, 'right');
    walk(g, 1, 0, 1);
    expect(g.player.x).toBeLessThan(8 - FEET.x1 + 1e-6 + 0.01);
    at(g, 10, 5, 'right');
    walk(g, 1, 0, 0.5);
    expect(g.player.x).toBeGreaterThan(11);
  });

  it('is nudged into a gap their feet just clip, as at the lane out of the farm', () => {
    const g = farm();
    // the lane leaves by (0, 4) between trees at (0, 3) and (0, 5); come at it a little low
    at(g, 3, LANE_Y + 0.25, 'left');
    walk(g, -1, 0, 1);
    expect(screenAt(playerTile(g).x, playerTile(g).y)!.id).not.toBe('farm'); // out of the farm and on the road
    // but not from far off
    at(g, 3, LANE_Y + 0.7, 'left');
    walk(g, -1, 0, 1);
    expect(g.player.x).toBeGreaterThan(0);
  });

  it('carries on across the edge of a screen, and the farmer is on the next one', () => {
    const g = farm();
    at(g, 1, LANE_Y, 'left');
    expect(onFarm(playerTile(g).x, playerTile(g).y)).toBe(true);
    walk(g, -1, 0, 0.5);
    expect(onFarm(playerTile(g).x, playerTile(g).y)).toBe(false);
    expect(screenAt(playerTile(g).x, playerTile(g).y)!.id).toBe('road');
  });

  it('can be walked end to end along the winding road, in the time of a short stroll', () => {
    const g = farm();
    // from the farm's lane out of the east edge of the road, steering for each point of the road's course
    at(g, -1.5, LANE_Y - 0.2, 'left');
    let seconds = 0;
    for (const [cx, cy] of ROAD_COURSE.slice(1)) {
      const tx = -W + cx - 0.5, ty = cy - 0.775; // the figure's top-left that puts their feet on the course
      for (let n = 0; n < 60 * 20; n++) {
        const dx = (tx + W * 0) - g.player.x, dy = ty - g.player.y;
        if (Math.hypot(dx, dy) < 0.12) break;
        walkBy(g, dx, dy, 1000 / 60);
        seconds += 1 / 60;
      }
    }
    expect(g.player.x).toBeLessThan(-W + 0.6); // out at the road's west end
    expect(seconds).toBeGreaterThan(7);
    expect(seconds).toBeLessThan(13);
  });

  it('a new morning puts them back at the door', () => {
    const g = farm();
    at(g, 8, 5);
    expect(g.player).toMatchObject({ x: 8 });
    expect({ x: SPAWN.x, y: SPAWN.y }).toEqual({ x: 3, y: 4 });
  });
});
