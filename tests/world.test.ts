// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { H, LANE_Y, SCREENS, SPAWN, STORE, W, buildable, facingTile, move, newRun, onFarm, screenAt, tileAt, walkable, type Game } from '../src/game';
import { SLIDE_MS, camera, type View } from '../src/render';

function farm(): Game {
  const g = newRun(7);
  g.phase = 'farm';
  return g;
}
const view = (): View => ({ px: 0, py: 0, fromX: 0, fromY: 0, movedAt: 0 });

describe('the world is a row of screens', () => {
  it('lays the farm, the road and the town side by side, each W × H', () => {
    expect(SCREENS.map(s => [s.id, s.sx, s.sy])).toEqual([['farm', 0, 0], ['road', -1, 0], ['town', -2, 0]]);
    for (const s of SCREENS) expect(s.tiles).toHaveLength(W * H);
  });

  it('finds the screen a world tile is on, and treats everything else as woods', () => {
    expect(screenAt(0, 0)!.id).toBe('farm');
    expect(screenAt(-1, 4)!.id).toBe('road');
    expect(screenAt(-W, 4)!.id).toBe('road');
    expect(screenAt(-W - 1, 4)!.id).toBe('town');
    expect(screenAt(-2 * W - 1, 4)).toBeNull();
    expect(screenAt(0, H)).toBeNull();
    expect(tileAt(-2 * W - 1, 4)).toBe('tree');
    expect(tileAt(5, -1)).toBe('tree');
  });

  it('the lane runs west out of the farm, across the road and into town', () => {
    for (let x = 0; x < W - 1; x++) expect(tileAt(x, LANE_Y)).toBe('path'); // the farm's lane
    for (let x = -W; x < 0; x++) expect(tileAt(x, LANE_Y)).toBe('path');     // the road
    expect(tileAt(-W - 1, LANE_Y)).toBe('path');                             // town's east end
    expect(tileAt(-2 * W, LANE_Y)).toBe('tree');                             // woods beyond town's west end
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

  it('the world has an end: the farm\'s east edge and town\'s west end are woods', () => {
    const g = farm();
    g.player = { x: W - 2, y: LANE_Y, facing: 'right' };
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

describe('the camera', () => {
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
