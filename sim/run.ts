// Command line for the simulated player: `npm run sim -- --help`. Farms are shared out among
// copies of this script, one per spare processor core.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DEFAULTS, kitFor, play, seedOf, valueItems, type Context, type Kit, type Options, type Week } from './player';
import { valueReport, weeklyReport, type ValueRun } from './report';
import { TUNING } from '../src/data';

const HELP = `Simulate farms through the game's real rules.

  npm run sim                 week by week: income, purse and when things are bought
  npm run sim -- value        what each purchase adds to a week's income (about 9 minutes on 12 cores)

  --farms N          farms to play (weekly 200, value 300)
  --weeks N          weeks for the weekly report (24)
  --order WHAT       buy "land" or "sprinklers" first (land)
  --sprinklers N     the most Sprinklers owned (12)
  --water-cap N      stop planting while N crops need watering by hand (no limit)
  --day N            real minutes from 6 am to 2 am (14)
  --idle             buy nothing
  --no-works         build no works and host no feasts
  --json             print every farm's weeks as JSON (weekly report only)`;

/** A share of the farms, played the same way. */
interface Job { from: number; to: number; weeks: number; options: Options; kit?: Kit }

const BATCH = 25;
const workers = Math.max(1, availableParallelism() - 1);
const script = fileURLToPath(import.meta.url);
const runner = fileURLToPath(new URL('../node_modules/vite-node/vite-node.mjs', import.meta.url));

const playJob = (j: Job) => Array.from({ length: j.to - j.from }, (_, i) => play(seedOf(j.from + i), j.weeks, j.options, j.kit));

function spawnJob(job: Job): Promise<Week[][]> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [runner, '--script', script], { env: { ...process.env, SIM_JOB: JSON.stringify(job) }, stdio: ['ignore', 'pipe', 'inherit'] });
    const chunks: Buffer[] = [];
    child.stdout.on('data', c => chunks.push(c));
    child.on('error', reject);
    child.on('close', code => (code === 0 ? resolve(JSON.parse(Buffer.concat(chunks).toString())) : reject(new Error(`A simulation worker failed with code ${code}.`))));
  });
}

/** Run jobs a few at a time, keeping their results in order. */
async function pool(jobs: Job[]): Promise<Week[][][]> {
  const results: Week[][][] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, async () => {
    while (next < jobs.length) {
      const i = next++;
      results[i] = await spawnJob(jobs[i]);
    }
  }));
  return results;
}

/** Play farms 0 to n-1 across the workers. */
async function playAll(groups: Omit<Job, 'from' | 'to'>[], n: number): Promise<Week[][][]> {
  const per = Math.ceil(n / BATCH);
  const jobs = groups.flatMap(g => Array.from({ length: per }, (_, b) => ({ ...g, from: b * BATCH, to: Math.min(n, (b + 1) * BATCH) })));
  const done = await pool(jobs);
  return groups.map((_, i) => done.slice(i * per, (i + 1) * per).flat());
}

function count(text: string | undefined, fallback: number, name: string, least = 1) {
  if (text === undefined) return fallback;
  const v = Number(text);
  if (!Number.isInteger(v) || v < least) throw new Error(`--${name} needs a whole number of at least ${least}.`);
  return v;
}

async function main() {
  const { values: v, positionals } = parseArgs({
    args: process.argv.slice(2), allowPositionals: true,
    options: {
      farms: { type: 'string' }, weeks: { type: 'string' }, order: { type: 'string' }, sprinklers: { type: 'string' },
      'water-cap': { type: 'string' }, day: { type: 'string' }, idle: { type: 'boolean' }, 'no-works': { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean' },
    },
  });
  const mode = positionals[0] ?? 'weekly';
  if (v.help || (mode !== 'weekly' && mode !== 'value')) { console.log(HELP); return; }
  const order = v.order ?? DEFAULTS.order;
  if (order !== 'land' && order !== 'sprinklers') throw new Error('--order is "land" or "sprinklers".');
  const options: Options = {
    buying: !v.idle && mode === 'weekly', order,
    sprinklers: count(v.sprinklers, DEFAULTS.sprinklers, 'sprinklers', 0),
    waterCap: count(v['water-cap'], DEFAULTS.waterCap, 'water-cap', 0),
    works: !v['no-works'],
    dayLength: count(v.day, DEFAULTS.dayLength, 'day'),
  };
  const farms = count(v.farms, mode === 'weekly' ? 200 : 300, 'farms');

  if (mode === 'weekly') {
    const [all] = await playAll([{ weeks: count(v.weeks, 24, 'weeks'), options }], farms);
    console.log(v.json ? JSON.stringify(all) : weeklyReport(all));
    return;
  }
  const year = TUNING.weeksPerSeason * 4;
  const variants = (['bare', 'full'] as Context[]).flatMap(context => [null, ...valueItems(context)].map(item => ({ context, item })));
  const played = await playAll(variants.map(r => ({ weeks: year, options, kit: kitFor(r.context, r.item, options.sprinklers) })), farms);
  const runs: ValueRun[] = variants.map((r, i) => ({ ...r, farms: played[i] }));
  console.log(valueReport(runs, options.sprinklers));
}

const job = process.env.SIM_JOB;
if (job) {
  // if the run that started this worker has been stopped, there is nobody left to tell
  process.stdout.on('error', () => process.exit(1));
  process.stdout.write(JSON.stringify(playJob(JSON.parse(job) as Job)));
} else main().catch((e: Error) => { console.error(e.message); process.exitCode = 1; });
