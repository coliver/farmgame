// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { H, LANE_Y, SCREENS, SPAWN, STORE, W, buildable, facingTile, move, newRun, onFarm, sameRegion, screenAt, tileAt, walkBy, walkable, type Game } from '../src/game';
import { SLIDE_MS, camera, type View } from '../src/render';

function farm(): Game {
  const g = newRun(7);
  g.phase = 'farm';
  return g;
}
const view = (): View => ({ px: 0, py: 0, fromX: 0, fromY: 0, movedAt: 0 });

describe('the world is a row of screens', () => {
  it('lays the farm, the road and the town side by side, each W × H', () => {
    expect(SCREENS.map(s => [s.id, s.sx, s.sy])).toEqual([
      ['farm', 0, 0], ['farmE', 1, 0], ['farmS', 0, 1], ['farmSE', 1, 1], ['road', -1, 0], ['town', -2, 0],
      ['house', 4, 0], // off by itself: only the farmhouse door leads in
    ]);
    for (const s of SCREENS) expect(s.tiles).toHaveLength(W * H);
  });

  it('finds the screen a world tile is on, and treats everything else as woods', () => {
    expect(screenAt(0, 0)!.id).toBe('farm');
    expect(screenAt(-1, 4)!.id).toBe('road');
    expect(screenAt(-W, 4)!.id).toBe('road');
    expect(screenAt(-W - 1, 4)!.id).toBe('town');
    expect(screenAt(-2 * W - 1, 4)).toBeNull();
    expect(screenAt(0, H)!.id).toBe('farmS');
    expect(screenAt(W, H)!.id).toBe('farmSE');
    expect(screenAt(0, 2 * H)).toBeNull();
    expect(tileAt(-2 * W - 1, 4)).toBe('tree');
    expect(tileAt(5, -1)).toBe('tree');
  });

  it('the lane runs west out of the farm and into town at the same row, and the road joins them', () => {
    for (let x = 0; x < W - 1; x++) expect(tileAt(x, LANE_Y)).toBe('path'); // the farm's lane
    expect(tileAt(-1, LANE_Y)).toBe('path');                                // the road's east end
    expect(tileAt(-W, LANE_Y)).toBe('path');                                // and its west end
    expect(tileAt(-W - 1, LANE_Y)).toBe('path');                            // town's east end
    expect(tileAt(-2 * W, LANE_Y)).toBe('tree');                            // woods beyond town's west end
  });

  it('the road winds: the way across is more than twice as long as the screen is wide', () => {
    const g = farm();
    const road = SCREENS.find(s => s.id === 'road')!;
    const open = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && walkable(g, road.sx * W + x, road.sy * H + y);
    const dist = new Map<number, number>([[LANE_Y * W + W - 1, 0]]);
    const queue: [number, number][] = [[W - 1, LANE_Y]];
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (open(nx, ny) && !dist.has(ny * W + nx)) { dist.set(ny * W + nx, dist.get(y * W + x)! + 1); queue.push([nx, ny]); }
      }
    }
    expect(dist.get(LANE_Y * W)).toBeGreaterThan(2 * W); // from the east end of the lane's row to the west
  });

  it('cannot be cut across: walking straight west along the way in only goes so far', () => {
    const g = farm();
    g.player = { x: -1, y: LANE_Y, facing: 'left' };
    for (let t = 0; t < 600; t++) walkBy(g, -1, 0, 1000 / 60);
    expect(g.player.x).toBeGreaterThan(-W + 8); // stopped by the woods well short of the road's far end
    g.player = { x: -1, y: LANE_Y, facing: 'left' };
    for (let t = 0; t < 600; t++) walkBy(g, -1, -0.3, 1000 / 60);
    expect(g.player.x).toBeGreaterThan(-W + 8);
  });

  it('the road has a signpost on its verge, and some meadows in the woods that are not on the way', () => {
    const road = SCREENS.find(s => s.id === 'road')!;
    expect(road.tiles.filter(t => t === 'sign')).toHaveLength(1);
    expect(road.tiles.filter(t => t === 'grass').length).toBeGreaterThan(10);
    expect(road.tiles.filter(t => t === 'path').length).toBeGreaterThan(40);
  });

  it('the farmer walks off the farm onto the road, and on into town', () => {
    const g = farm();
    g.player = { x: 1, y: LANE_Y, facing: 'left' };
    expect(move(g, 'left')).toBe(true);
    expect(g.player.x).toBe(0);
    expect(move(g, 'left')).toBe(true);
    expect(g.player.x).toBe(-1);
    expect(screenAt(g.player.x, g.player.y)!.id).toBe('road');
    g.player = { x: -W, y: LANE_Y, facing: 'left' };
    expect(move(g, 'left')).toBe(true);
    expect(screenAt(g.player.x, g.player.y)!.id).toBe('town');
  });

  it('the world has an end: the farm\'s far edges and town\'s west end are woods', () => {
    const g = farm();
    g.player = { x: 2 * W - 2, y: LANE_Y, facing: 'right' };
    expect(move(g, 'right')).toBe(false);
    g.player = { x: -2 * W + 1, y: LANE_Y, facing: 'left' };
    expect(move(g, 'left')).toBe(false);
  });

  it('the store is a building with a door on the lane side, and the farmer cannot walk through it', () => {
    const town = SCREENS.find(s => s.id === 'town')!;
    const at = (x: number, y: number) => town.tiles[y * W + x];
    expect(at(STORE.door.x, STORE.door.y)).toBe('storeDoor');
    expect(at(STORE.x0, STORE.y0)).toBe('store');
    const g = farm();
    const wx = -2 * W + STORE.door.x, wy = STORE.door.y;
    expect(walkable(g, wx, wy)).toBe(false);
    g.player = { x: wx, y: LANE_Y, facing: 'up' };
    expect(facingTile(g)).toEqual({ x: wx, y: wy });
  });

  it('the farm alone can be built on', () => {
    const g = farm();
    expect(onFarm(5, 5)).toBe(true);
    expect(onFarm(-1, 5)).toBe(false);
    expect(buildable(g, 7, 5)).toBe(true);
    expect(buildable(g, -3, 5)).toBe(false); // road grass
    g.player = { ...SPAWN, facing: 'down' };
  });
});

describe('the farm\'s four screens', () => {
  it('are open to one another along their shared edges, and walled by woods on the outside', () => {
    const g = farm();
    for (let y = 1; y < H - 1; y++) { expect(walkable(g, W - 1, y)).toBe(true); expect(walkable(g, W, y)).toBe(true); } // home to east
    for (let x = 1; x < W - 1; x++) { expect(walkable(g, x, H - 1)).toBe(true); expect(walkable(g, x, H)).toBe(true); } // home to south
    for (let x = W + 1; x < 2 * W - 1; x++) expect(walkable(g, x, H - 1)).toBe(true);  // east to far corner
    for (let y = H + 1; y < 2 * H - 1; y++) expect(walkable(g, W - 1, y)).toBe(true);  // south to far corner
    expect(walkable(g, W, 0)).toBe(false);          // the north wall
    expect(walkable(g, 2 * W - 1, 5)).toBe(false);  // the east wall
    expect(walkable(g, 5, 2 * H - 1)).toBe(false);  // the south wall
    expect(walkable(g, 0, H + 5)).toBe(false);      // the west wall below the lane
  });

  it('can be built on, and are one region, apart from the road and the town', () => {
    const g = farm();
    expect(onFarm(2 * W - 1, 2 * H - 1)).toBe(true);
    expect(onFarm(2 * W, 5)).toBe(false);
    expect(buildable(g, W + 3, H + 3)).toBe(true);
    expect(sameRegion({ x: 3, y: 4 }, { x: 30, y: 20 })).toBe(true);
    expect(sameRegion({ x: 3, y: 4 }, { x: -1, y: 4 })).toBe(false);
  });
});

describe('the camera', () => {
  it('follows the farmer across the farm, and stops at the farm\'s edges', () => {
    const g = farm();
    const v = view();
    g.player = { x: 10, y: 6, facing: 'down' };
    expect(camera(g, v, 0)).toEqual({ x: (10.5 * 40) - (W * 40) / 2, y: 0 });
    g.player = { x: 20, y: 13, facing: 'down' };
    expect(camera(g, v, 1)).toEqual({ x: 20.5 * 40 - (W * 40) / 2, y: 13.5 * 40 - (H * 40) / 2 });
    g.player = { x: 2 * W - 2, y: 2 * H - 2, facing: 'down' };
    expect(camera(g, v, 2)).toEqual({ x: W * 40, y: H * 40 });
  });

  it('holds the farmer\'s screen, slides to the next one, and cuts when motion is reduced', () => {
    const g = farm();
    const v = view();
    expect(camera(g, v, 0)).toEqual({ x: 0, y: 0 });
    g.player = { x: -1, y: LANE_Y, facing: 'left' };
    const start = camera(g, v, 1000);
    expect(start.x).toBe(0);
    const mid = camera(g, v, 1000 + SLIDE_MS / 2);
    expect(mid.x).toBeLessThan(0);
    expect(mid.x).toBeGreaterThan(-W * 40);
    expect(camera(g, v, 1000 + SLIDE_MS).x).toBe(-W * 40);
    const calm = { ...view(), calm: true };
    g.player = { x: 3, y: LANE_Y, facing: 'left' };
    camera(g, calm, 0);
    g.player = { x: -2, y: LANE_Y, facing: 'left' };
    expect(camera(g, calm, 5).x).toBe(-W * 40);
  });

  it('a new day starts on the farm at once, with no slide', () => {
    const g = farm();
    const v = view();
    g.player = { x: -5, y: LANE_Y, facing: 'left' };
    camera(g, v, 0);
    g.dayCount++; g.player = { ...SPAWN, facing: 'down' };
    expect(camera(g, v, 1).x).toBe(0);
  });
});
