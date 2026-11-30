// Pure pattern detection and scoring. No DOM, no game state mutation.
import {
  CROPS, PATTERNS, CHARMS, FAMILIES,
  type CharmId, type CropId, type PatternId, type Quality,
} from './data';

export interface Produce { uid: number; crop: CropId; quality: Quality }

export interface Detected { pattern: PatternId; scoring: Produce[] }

export function detectPattern(shipped: Produce[]): Detected | null {
  if (shipped.length === 0) return null;
  const groups = new Map<CropId, Produce[]>();
  for (const p of shipped) {
    const g = groups.get(p.crop);
    if (g) g.push(p); else groups.set(p.crop, [p]);
  }
  const sorted = [...groups.values()].sort(
    (a, b) => b.length - a.length || CROPS[b[0].crop].yield - CROPS[a[0].crop].yield,
  );
  const sizes = sorted.map(g => g.length);
  const n = shipped.length;
  // Keep the player's left-to-right order for scoring.
  const inOrder = (set: Produce[]) => shipped.filter(p => set.includes(p));

  if (sizes[0] === 5) return { pattern: 'bumper', scoring: [...shipped] };
  if (sizes[0] === 4) return { pattern: 'quartet', scoring: inOrder(sorted[0]) };
  if (sizes[0] === 3 && sizes[1] === 2) return { pattern: 'fullBasket', scoring: [...shipped] };
  if (n === 5) {
    const fam = CROPS[shipped[0].crop].family;
    if (shipped.every(p => CROPS[p.crop].family === fam)) return { pattern: 'family', scoring: [...shipped] };
    if (groups.size === 5) return { pattern: 'rainbow', scoring: [...shipped] };
  }
  if (groups.has('corn') && groups.has('bean') && groups.has('squash')) {
    const set = [groups.get('corn')![0], groups.get('bean')![0], groups.get('squash')![0]];
    return { pattern: 'threeSisters', scoring: inOrder(set) };
  }
  if (sizes[0] === 3) return { pattern: 'trio', scoring: inOrder(sorted[0]) };
  if (sizes[0] === 2 && sizes[1] === 2) return { pattern: 'twoPair', scoring: inOrder([...sorted[0], ...sorted[1]]) };
  if (sizes[0] === 2) return { pattern: 'pair', scoring: inOrder(sorted[0]) };
  const best = [...shipped].sort(
    (a, b) => CROPS[b.crop].yield - CROPS[a.crop].yield || b.quality - a.quality,
  )[0];
  return { pattern: 'single', scoring: [best] };
}

export function patternBase(id: PatternId, level: number): { yield: number; quality: number } {
  const p = PATTERNS[id];
  return { yield: p.yield + p.perYield * (level - 1), quality: p.quality + p.perQuality * (level - 1) };
}

export interface ScoreContext {
  charms: CharmId[];          // active charms in slot order (empty under the Tax Collector)
  levels: Record<PatternId, number>;
  lastPattern: PatternId | null;
  isLastShipment: boolean;
  compostedTotal: number;
  wateredToday: number;
  zeroed: boolean;            // the Locusts
  rng: () => number;
  preview: boolean;           // preview skips chance effects
}

export interface ScoreLine {
  source: string;
  text: string;
  yield: number;   // running totals after this line
  quality: number;
  uid?: number;    // produce this line belongs to, for highlighting
  charm?: CharmId; // charm that produced this line, for highlighting
}

export interface ScoreResult {
  pattern: PatternId;
  shipped: Produce[];     // everything shipped, in the order picked
  scoringUids: number[];
  lines: ScoreLine[];
  yield: number;
  quality: number;
  total: number;
}

export function scoreShipment(shipped: Produce[], ctx: ScoreContext): ScoreResult | null {
  const det = detectPattern(shipped);
  if (!det) return null;
  const level = ctx.levels[det.pattern] ?? 1;
  const base = patternBase(det.pattern, level);
  let y = base.yield;
  let q = base.quality;
  const lines: ScoreLine[] = [];
  const push = (source: string, text: string, uid?: number, charm?: CharmId) =>
    lines.push({ source, text, yield: y, quality: q, uid, charm });
  const has = (c: CharmId) => ctx.charms.includes(c);

  push(PATTERNS[det.pattern].name, `Lv ${level}: ${base.yield} × ${base.quality}`);

  const scoreProduce = (p: Produce) => {
    const crop = CROPS[p.crop];
    y += crop.yield; push(crop.name, `+${crop.yield} Yield`, p.uid);
    if (p.quality === 1) { q += 1; push('Silver ★', '+1 Quality', p.uid); }
    if (p.quality === 2) { q += 2; push('Gold ★★', '+2 Quality', p.uid); }
    if (p.quality === 3) { q *= 1.5; push('Iridium ★★★', '×1.5 Quality', p.uid); }
    for (const c of ctx.charms) {
      if (c === 'greenThumb') { y += 4; push(CHARMS[c].name, '+4 Yield', p.uid, c); }
      if (c === 'rootCellar' && crop.family === 'Root') { q += 3; push(CHARMS[c].name, '+3 Quality', p.uid, c); }
      if (c === 'sweetTooth' && crop.family === 'Fruit') { q *= 1.25; push(CHARMS[c].name, '×1.25 Quality', p.uid, c); }
      if (c === 'luckyClover' && !ctx.preview && ctx.rng() < 0.25) { q *= 1.5; push(CHARMS[c].name, 'Lucky! ×1.5 Quality', p.uid, c); }
    }
  };

  det.scoring.forEach((p, i) => {
    scoreProduce(p);
    if (i === 0 && has('trellisTwine')) {
      push(CHARMS.trellisTwine.name, 'Retrigger', p.uid, 'trellisTwine');
      scoreProduce(p);
    }
  });

  const shippedFamilies = new Set(shipped.map(p => CROPS[p.crop].family));
  for (const c of ctx.charms) {
    switch (c) {
      case 'monoculture':
        if (shipped.every(p => p.crop === shipped[0].crop)) { q *= 3; push(CHARMS[c].name, '×3 Quality', undefined, c); }
        break;
      case 'compostHeap':
        if (ctx.compostedTotal > 0) { q += ctx.compostedTotal; push(CHARMS[c].name, `+${ctx.compostedTotal} Quality`, undefined, c); }
        break;
      case 'cropRotation':
        if (ctx.lastPattern !== det.pattern) { y += 25; push(CHARMS[c].name, '+25 Yield', undefined, c); }
        break;
      case 'marketBell':
        if (ctx.isLastShipment) { q += 10; push(CHARMS[c].name, '+10 Quality', undefined, c); }
        break;
      case 'almanacOwl':
        q += 2 * level; push(CHARMS[c].name, `+${2 * level} Quality`, undefined, c);
        break;
      case 'dewCollector':
        if (ctx.wateredToday > 0) { y += 2 * ctx.wateredToday; push(CHARMS[c].name, `+${2 * ctx.wateredToday} Yield`, undefined, c); }
        break;
      case 'patchworkQuilt':
        if (FAMILIES.every(f => shippedFamilies.has(f))) { q *= 2.5; push(CHARMS[c].name, '×2.5 Quality', undefined, c); }
        break;
    }
  }

  let total = Math.floor(y * q);
  if (ctx.zeroed) { total = 0; push('The Locusts', 'Devoured: scores 0'); }
  return { pattern: det.pattern, shipped: [...shipped], scoringUids: det.scoring.map(p => p.uid), lines, yield: y, quality: q, total };
}
