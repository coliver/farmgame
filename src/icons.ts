// Small pictures for cards and tiles, drawn once from the scene painters and kept.
import { type FixtureId, type WorkId, CROPS, type CropId } from './data';
import { paintWork } from './works';
import { C } from './pen';
import { drawFixture } from './fixtures';
import { drawPlant } from './crops';
import { BRAMBLE, drawBramble } from './scenery';

const iconCache = new Map<string, string | null>();
/** A picture drawn once into a small image, for cards and tiles. Null where the canvas can't be read back. */
function iconOf(key: string, paint: (ctx: CanvasRenderingContext2D) => void): string | null {
  if (iconCache.has(key)) return iconCache.get(key)!;
  let url: string | null = null;
  try {
    const c = document.createElement('canvas');
    c.width = 96; c.height = 96;
    const ctx = c.getContext('2d')!;
    paint(ctx);
    url = c.toDataURL?.() || null;
    if (url && !url.startsWith('data:image/png')) url = null;
  } catch { url = null; }
  iconCache.set(key, url);
  return url;
}

/** One stage of a work, for its card at the Cart. */
export const workIcon = (id: WorkId, stage: number) => iconOf(`work:${id}:${stage}`, ctx => paintWork(ctx, id, stage, 96));
/** A thing for the farm, as it stands on the ground, in summer. */
export const fixtureIcon = (id: FixtureId) => iconOf(id, ctx => {
  ctx.translate(8, 8); ctx.scale(2, 2);
  drawFixture(ctx, id, 0, 0, { season: 1, t: 0, calm: true });
});
/** A meadow to clear: a clump of bramble in fruit. */
export const landIcon = () => iconOf('land', ctx => {
  ctx.translate(48, 60); ctx.scale(2.6, 2.6);
  drawBramble(ctx, -6, 2, 10, 3, BRAMBLE[1], 1);
  drawBramble(ctx, 7, 4, 9, 11, BRAMBLE[1], 1);
});

/**
 * A crop's ripe plant drawn once into a small image, for the cards: the hand shows what each seed
 * will grow into. Null where the canvas cannot be read back (the tests' fake DOM).
 */
export function cropIcon(id: CropId): string | null {
  return iconOf(`crop:${id}`, ctx => {
    ctx.fillStyle = 'rgba(91,67,48,0.85)'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(48, 84, 26, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.translate(48, 84); ctx.scale(2.1, 2.1);
    const def = CROPS[id];
    drawPlant(ctx, def.family, def.id, def.color, true);
  });
}

/**
 * A small bunch of ripe crops, for an order that asks for more than one kind: the outer two drawn
 * first, a little smaller and further back, the middle one in front. Null where it can't be read back.
 */
export function bunchIcon(ids: readonly CropId[]): string | null {
  return iconOf(`bunch:${ids.join(',')}`, ctx => {
    const at = ids.length === 2 ? [[34, 80, 1.6], [62, 86, 1.7]] : [[24, 80, 1.45], [72, 80, 1.45], [48, 88, 1.6]];
    const order = ids.length === 2 ? ids : [ids[0], ids[2], ids[1]];
    order.forEach((id, i) => {
      const [x, y, k] = at[i];
      ctx.save();
      ctx.translate(x, y); ctx.scale(k, k);
      const def = CROPS[id];
      drawPlant(ctx, def.family, def.id, def.color, true);
      ctx.restore();
    });
  });
}
