import { describe, expect, it } from 'vitest';
import { detectPattern, scoreShipment, type Produce, type ScoreContext } from '../src/scoring';
import { PATTERN_ORDER, type CropId, type PatternId, type Quality } from '../src/data';

let uid = 0;
const p = (crop: CropId, quality: Quality = 0): Produce => ({ uid: ++uid, crop, quality });
const levels = Object.fromEntries(PATTERN_ORDER.map(id => [id, 1])) as Record<PatternId, number>;
const ctx = (over: Partial<ScoreContext> = {}): ScoreContext => ({
  charms: [], levels: { ...levels }, lastPattern: null, isLastShipment: false,
  compostedTotal: 0, wateredToday: 0, zeroed: false, rng: () => 0.99, preview: false, ...over,
});

describe('detectPattern', () => {
  const cases: [CropId[], PatternId, number][] = [
    [['carrot'], 'single', 1],
    [['radish', 'cabbage', 'kale'], 'single', 1],
    [['kale', 'kale', 'radish'], 'pair', 2],
    [['kale', 'kale', 'radish', 'radish', 'corn'], 'twoPair', 4],
    [['kale', 'kale', 'kale', 'corn'], 'trio', 3],
    [['corn', 'bean', 'squash', 'radish'], 'threeSisters', 3],
    [['corn', 'bean', 'squash', 'radish', 'kale'], 'rainbow', 5],
    [['radish', 'carrot', 'potato', 'parsnip', 'radish'], 'family', 5],
    [['kale', 'kale', 'kale', 'corn', 'corn'], 'fullBasket', 5],
    [['kale', 'kale', 'kale', 'kale', 'corn'], 'quartet', 4],
    [['kale', 'kale', 'kale', 'kale', 'kale'], 'bumper', 5],
  ];
  for (const [crops, pattern, scoring] of cases) {
    it(`${crops.join(',')} → ${pattern}`, () => {
      const d = detectPattern(crops.map(c => p(c)))!;
      expect(d.pattern).toBe(pattern);
      expect(d.scoring).toHaveLength(scoring);
    });
  }
  it('single picks the highest-yield produce', () => {
    expect(detectPattern([p('radish'), p('cabbage')])!.scoring[0].crop).toBe('cabbage');
  });
});

describe('scoreShipment', () => {
  it('plain pair of parsnips', () => {
    expect(scoreShipment([p('parsnip'), p('parsnip')], ctx())!.total).toBe((10 + 12) * 2);
  });

  it('matches the GDD worked example (1,780)', () => {
    const r = scoreShipment(
      [p('carrot', 2), p('carrot', 2), p('carrot', 2)],
      ctx({ charms: ['greenThumb', 'rootCellar'], levels: { ...levels, trio: 2 } }),
    )!;
    expect(r.yield).toBe(89);
    expect(r.quality).toBe(20);
    expect(r.total).toBe(1780);
  });

  it('trellis twine retriggers the first produce', () => {
    const r = scoreShipment([p('cabbage')], ctx({ charms: ['trellisTwine'] }))!;
    expect(r.yield).toBe(5 + 15 + 15);
  });

  it('monoculture checks all shipped produce, not just scoring', () => {
    const mixed = scoreShipment([p('kale'), p('kale'), p('corn')], ctx({ charms: ['monoculture'] }))!;
    const pure = scoreShipment([p('kale'), p('kale')], ctx({ charms: ['monoculture'] }))!;
    expect(mixed.quality).toBe(2);
    expect(pure.quality).toBe(6);
  });

  it('patchwork quilt needs all four families', () => {
    const r = scoreShipment(
      [p('radish'), p('kale'), p('squash'), p('corn'), p('carrot')],
      ctx({ charms: ['patchworkQuilt'] }),
    )!;
    expect(r.pattern).toBe('rainbow');
    expect(r.quality).toBe(4 * 2.5);
  });

  it('locusts zero the shipment', () => {
    expect(scoreShipment([p('kale'), p('kale')], ctx({ zeroed: true }))!.total).toBe(0);
  });

  it('preview never rolls lucky clover', () => {
    const r = scoreShipment([p('kale')], ctx({ charms: ['luckyClover'], rng: () => 0, preview: true }))!;
    expect(r.quality).toBe(1);
  });
});

describe('scoreShipment: every quality tier and charm branch', () => {
  it('silver, gold and iridium quality', () => {
    expect(scoreShipment([p('kale', 1)], ctx())!.quality).toBe(1 + 1);
    expect(scoreShipment([p('kale', 2)], ctx())!.quality).toBe(1 + 2);
    expect(scoreShipment([p('kale', 3)], ctx())!.quality).toBe(1 * 1.5);
  });

  it('per-produce charms only fire for their family', () => {
    const c = ctx({ charms: ['rootCellar', 'sweetTooth'] });
    expect(scoreShipment([p('carrot')], c)!.quality).toBe(1 + 3);
    expect(scoreShipment([p('squash')], c)!.quality).toBe(1 * 1.25);
    expect(scoreShipment([p('kale')], c)!.quality).toBe(1);
  });

  it('lucky clover fires on a low roll and not on a high one', () => {
    expect(scoreShipment([p('kale')], ctx({ charms: ['luckyClover'], rng: () => 0.1 }))!.quality).toBe(1.5);
    expect(scoreShipment([p('kale')], ctx({ charms: ['luckyClover'], rng: () => 0.9 }))!.quality).toBe(1);
  });

  it('shipment-level charms apply when their condition holds', () => {
    const r = scoreShipment([p('kale')], ctx({
      charms: ['compostHeap', 'cropRotation', 'marketBell', 'almanacOwl', 'dewCollector'],
      compostedTotal: 3, lastPattern: 'pair', isLastShipment: true, wateredToday: 4,
      levels: { ...levels, single: 2 },
    }))!;
    // single lv2: 15 × 2; +7 kale; +25 rotation; +8 dew; +3 compost; +10 bell; +4 owl
    expect(r.yield).toBe(15 + 7 + 25 + 8);
    expect(r.quality).toBe(2 + 3 + 10 + 4);
    expect(r.lines.map(l => l.source)).toContain('Almanac Owl');
  });

  it('shipment-level charms stay quiet when their condition fails', () => {
    const r = scoreShipment([p('kale')], ctx({
      charms: ['compostHeap', 'cropRotation', 'marketBell', 'dewCollector', 'patchworkQuilt', 'greenThumb'],
      lastPattern: 'single',
    }))!;
    expect(r.yield).toBe(5 + 7 + 4);
    expect(r.quality).toBe(1);
  });

  it('returns null for an empty shipment', () => {
    expect(detectPattern([])).toBeNull();
    expect(scoreShipment([], ctx())).toBeNull();
  });

  it('single breaks yield ties on quality', () => {
    // potato and kale both yield 7, so quality decides
    const kale = p('kale', 0), pot = p('potato', 2);
    expect(detectPattern([kale, pot])!.scoring[0]).toBe(pot);
  });

  it('uses level 1 when a pattern level is missing', () => {
    const r = scoreShipment([p('kale')], ctx({ levels: {} as Record<PatternId, number> }))!;
    expect(r.yield).toBe(5 + 7);
  });
});

describe('quotaFor', () => {
  it('reads the table, then scales by 1.8 per endless season', async () => {
    const { quotaFor, QUOTAS } = await import('../src/data');
    expect(quotaFor(1, 1)).toBe(150);
    expect(quotaFor(4, 3)).toBe(QUOTAS[3][2]);
    expect(quotaFor(5, 1)).toBe(Math.round((12000 * 1.8) / 50) * 50);
  });
});

describe('what the count shows', () => {
  it('keeps every shipped produce in picking order, scoring or not', () => {
    const shipped = [p('radish'), p('kale'), p('kale')];
    const res = scoreShipment(shipped, ctx())!;
    expect(res.shipped).toEqual(shipped);
    expect(res.shipped).not.toBe(shipped);
    expect(res.scoringUids).toEqual([shipped[1].uid, shipped[2].uid]);
  });

  it('tags each line with the produce and the charm behind it', () => {
    const shipped = [p('carrot'), p('carrot')];
    const res = scoreShipment(shipped, ctx({ charms: ['greenThumb', 'almanacOwl'] }))!;
    const tags = res.lines.map(l => [l.uid ?? null, l.charm ?? null]);
    expect(tags).toEqual([
      [null, null],                        // the pattern
      [shipped[0].uid, null],              // Carrot +9 Yield
      [shipped[0].uid, 'greenThumb'],
      [shipped[1].uid, null],
      [shipped[1].uid, 'greenThumb'],
      [null, 'almanacOwl'],                // applies to the whole shipment
    ]);
  });
});
