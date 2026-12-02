// Turns the simulated player's weeks into tables.
import { FAMILY_HEIRLOOM, FIXTURES, HEIRLOOMS, TUNING, WORKS, type Family } from '../src/data';
import { ENTRY_COUNT, SETS } from '../src/almanac';
import { priceOf, type Context, type Item, type Week } from './player';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const mean = (xs: number[]) => sum(xs) / xs.length;
export function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b), mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
/** Half the width of the 95% confidence interval of the mean. */
export function margin(xs: number[]) {
  if (xs.length < 2) return Infinity;
  const m = mean(xs);
  return 1.96 * Math.sqrt(sum(xs.map(x => (x - m) ** 2)) / (xs.length - 1) / xs.length);
}

const STAGES = Object.values(WORKS).reduce((n, w) => n + w.stages.length, 0);
const WEEKS_PER_YEAR = TUNING.weeksPerSeason * 4;
/** Whole coins: a median of an even number of farms can fall on a half. */
const coins = (v: number) => '$' + Math.round(v);
const col = (v: number | string, width: number, digits = 0) => (typeof v === 'number' ? v.toFixed(digits) : v).padStart(width);

/** One row a week across all farms, when each milestone is reached, and each year's totals. */
export function weeklyReport(farms: Week[][]): string {
  const n = farms.length, weeks = farms[0].length;
  const lines = [
    `${n} farms, ${weeks} weeks. Medians for earn, before, after and empty; the rest are averages.`,
    'week      earn order%  before  after  buys heirl  land sprk canBuy% outTime% dry% empty plant/day book works',
  ];
  for (let w = 0; w < weeks; w++) {
    const r = farms.map(f => f[w]);
    const of = (get: (x: Week) => number) => r.map(get);
    const days = sum(of(x => x.tally.days)) || 1;
    const label = `Y${Math.floor(w / WEEKS_PER_YEAR) + 1} S${(Math.floor(w / TUNING.weeksPerSeason) % 4) + 1}W${(w % TUNING.weeksPerSeason) + 1}`;
    lines.push([
      label.padEnd(8), col(median(of(x => x.earned)), 5),
      col((100 * sum(of(x => x.tally.orderCoins))) / Math.max(sum(of(x => x.earned)), 1), 6),
      col(median(of(x => x.purseBefore)), 7), col(median(of(x => x.money)), 6),
      col(mean(of(x => x.spend.items)), 5, 1), col(mean(of(x => x.heirlooms)), 5, 1), col(mean(of(x => x.land)), 5, 1),
      col(mean(of(x => x.sprinklers)), 4, 1), col((100 * r.filter(x => x.affordable > 0).length) / n, 7),
      col((100 * sum(of(x => x.tally.outOfTime))) / days, 8), col((100 * sum(of(x => x.tally.dry))) / (sum(of(x => x.tally.growing)) || 1), 4),
      col(median(of(x => x.empties)), 5), col(sum(of(x => x.tally.planted)) / days, 9, 1), col(median(of(x => x.book)), 4), col(mean(of(x => x.works)), 5, 1),
    ].join(' '));
  }
  lines.push('', 'First week each milestone is reached (median, and 10th to 90th percentile):');
  const milestones: [string, (x: Week) => boolean][] = [
    ['first heirloom', x => x.heirlooms >= 1],
    ['4 heirlooms', x => x.heirlooms >= 4],
    ['every heirloom', x => x.heirlooms >= Object.keys(HEIRLOOMS).length],
    ['west meadow', x => x.land >= 1],
    ['east meadow', x => x.land >= 2],
    ['far east meadow', x => x.land >= 3],
    ['south meadow', x => x.land >= 4],
    ['corner meadow', x => x.land >= 5],
    ['12 sprinklers', x => x.sprinklers >= 12],
    ['half the book', x => x.book >= ENTRY_COUNT / 2],
    ...SETS.map((s): [string, (x: Week) => boolean] => [FIXTURES[s.keepsake].name.toLowerCase(), x => x.keepsakes.includes(s.keepsake)]),
    ['the whole book', x => x.book >= ENTRY_COUNT],
    ['4 work stages', x => x.works >= 4],
    ['8 work stages', x => x.works >= 8],
    ['every work', x => x.works >= STAGES],
    ['first feast', x => x.feasts >= 1],
    ['a grand feast', x => x.grand >= 1],
  ];
  for (const [name, reached] of milestones) {
    const at = farms.map(f => f.findIndex(reached) + 1).filter(Boolean).sort((a, b) => a - b);
    const q = (p: number) => at[Math.min(at.length - 1, Math.floor(p * at.length))];
    lines.push(`  ${name.padEnd(16)} ${at.length ? `week ${q(0.5)} (${q(0.1)}-${q(0.9)}), on ${at.length} of ${n} farms` : 'never'}`);
  }
  for (let y = 0; y < Math.floor(weeks / WEEKS_PER_YEAR); y++) {
    const year = farms.map(f => f.slice(y * WEEKS_PER_YEAR, (y + 1) * WEEKS_PER_YEAR));
    const total = (get: (x: Week) => number) => median(year.map(f => sum(f.map(get))));
    const spent = (get: (x: Week) => number) => coins(total(get));
    lines.push('', `Year ${y + 1} medians: income ${spent(x => x.earned)}, coins at the end ${coins(median(year.map(f => f[WEEKS_PER_YEAR - 1].money)))}`,
      `  spent: heirlooms ${spent(x => x.spend.heirloom)}, land ${spent(x => x.spend.land)}, sprinklers ${spent(x => x.spend.sprinkler)}, packs ${spent(x => x.spend.pack)}, works ${spent(x => x.spend.work)}, feasts ${spent(x => x.spend.feast)}`);
  }
  return lines.join('\n');
}

/** The same farms played one year with and without an item; `item` null is the baseline. */
export interface ValueRun { context: Context; item: Item | null; farms: Week[][] }

const yearly = (farms: Week[][]) => farms.map(f => sum(f.map(w => w.earned)));

/** What each item adds to a week's income, and how long its price takes to come back. */
export function valueReport(runs: ValueRun[], sprinklers?: number): string {
  const lines: string[] = [];
  for (const context of ['bare', 'full'] as Context[]) {
    const here = runs.filter(r => r.context === context);
    const base = here.find(r => r.item === null);
    if (!base) continue;
    const before = yearly(base.farms), weeks = base.farms[0].length;
    lines.push(
      context === 'bare' ? 'Added to a farm with nothing' : 'Taken from a farm with everything',
      `${base.farms.length} farms, ${weeks} weeks. The baseline earns $${mean(before).toFixed(0)}.`,
      'item             price  +$/week  (±95%)  weeks to pay back',
    );
    for (const run of here) {
      if (run.item === null) continue;
      const sign = context === 'bare' ? 1 : -1;
      const gain = yearly(run.farms).map((v, i) => (sign * (v - before[i])) / weeks);
      const m = mean(gain), ci = margin(gain), price = priceOf(run.item, sprinklers);
      lines.push(`${run.item.padEnd(16)} ${col(price, 5)} ${col(m, 8, 1)} ${col(ci, 7, 1)}  ${col(m > ci ? (price / m).toFixed(1) : 'never / unclear', 17)}`);
    }
    const perWeek = (get: (w: Week) => number) => (mean(base.farms.map(f => sum(f.map(get)))) / weeks).toFixed(1);
    lines.push(`Produce sold at the bin a week, the direct worth of each $1 price heirloom: ${(Object.keys(FAMILY_HEIRLOOM) as Family[])
      .map(f => `${f} ${perWeek(w => w.tally.sold[f])}`).join(', ')}, Gold or better ${perWeek(w => w.tally.goldSold)}`, '');
  }
  return lines.join('\n').trimEnd();
}
