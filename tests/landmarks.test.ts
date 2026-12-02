// The landmarks on the farm's outer screens, and the woodland edge's solid decor.
import { describe, expect, it } from 'vitest';
import { EAST_POND, RUIN, W, H, canSize, interact, newRun, tileAt, walkable, buildable, type Game } from '../src/game';
import { decorSolid } from '../src/works';

function farm(): Game {
  const g = newRun(1);
  g.phase = 'farm';
  return g;
}
const lastText = (g: Game) => g.log[g.log.length - 1]?.text ?? '';

describe('the east pond', () => {
  const wx = W + EAST_POND.x0, wy = EAST_POND.y0;
  it('is solid water on the east screen, and refills the can like the home pond', () => {
    const g = farm();
    expect(tileAt(wx, wy)).toBe('pond');
    expect(walkable(g, wx, wy)).toBe(false);
    g.can = 0;
    g.player = { x: wx, y: EAST_POND.y1 + 1, facing: 'up' };
    interact(g);
    expect(g.can).toBe(canSize(g));
    expect(lastText(g)).toBe('Watering can refilled.');
  });
});

describe('the south orchard and the corner ruin', () => {
  it('stand where they are drawn, solid, and say what they are when faced', () => {
    const g = farm();
    const orchard = [];
    for (let y = H; y < 2 * H; y++) for (let x = 0; x < W; x++) if (tileAt(x, y) === 'orchard') orchard.push([x, y]);
    expect(orchard).toHaveLength(8);
    for (const [x, y] of orchard) expect(walkable(g, x, y)).toBe(false);
    g.player = { x: orchard[0][0] - 1, y: orchard[0][1], facing: 'right' };
    interact(g);
    expect(lastText(g)).toBe('Apple blossom.');

    const rx = W + RUIN.x, ry = H + RUIN.y;
    for (let dx = 0; dx < 3; dx++) for (let dy = 0; dy < 2; dy++) expect(tileAt(rx + dx, ry + dy)).toBe('ruin');
    expect(tileAt(rx - 1, ry)).not.toBe('ruin');
    g.player = { x: rx, y: ry - 1, facing: 'down' };
    interact(g);
    expect(lastText(g)).toMatch(/fallen in/);
  });
});

describe('the woodland edge', () => {
  it('has solid trees and an owl stump on the farm\'s open edges once it is built', () => {
    const g = farm();
    expect(walkable(g, 19, 7)).toBe(true); // nothing there yet
    g.works.woods = 1;
    expect(decorSolid(g.works, 19, 7)).toBe(true);   // a blossom tree on the east edge
    expect(decorSolid(g.works, 4, 12)).toBe(true);   // and one on the south edge
    expect(walkable(g, 19, 7)).toBe(false);
    expect(buildable(g, 19, 7)).toBe(false);
    expect(walkable(g, 19, 5)).toBe(true);           // the owl's stump comes with the birds
    g.works.woods = 2;
    expect(walkable(g, 19, 5)).toBe(false);
    expect(walkable(g, 19, 4)).toBe(true);           // the lane's end stays open
  });
});
