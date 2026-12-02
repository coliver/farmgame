// Frame-time benchmark: plays scenes on the dev server in headless Chromium and times each frame.
// Dev-only, never deployed. Modelled on wordgrid's tools/perf/bench.js.
//
// Usage (dev server up): node tools/perf.mjs [--url http://localhost:5173/] [--throttle 4] [--runs 3]
//          [--seconds 3] [--out result.json] [--profile "farm, winter snow"] [--software | --windows]
//        node tools/perf.mjs --compare before.json after.json
//
// Per scene and view size it reports: frames per second, "work" (time inside the game's
// requestAnimationFrame callback: the tick, the draw and its canvas calls), dropped frames (a gap
// over 1.5 frames) and long animation frames (over 50 ms, as Chrome counts them). Each run is a fresh
// page; the table gives the median of the runs. --throttle 4 stands in for a mid-range phone.
// SwiftShader stands in for a GPU (as wordgrid's bench does), so canvas raster runs off the main thread
// as on a real machine; --software leaves it out and headless Chromium then rasterises the canvas on
// the main thread. Both are far slower than a real GPU at full-window sizes. Under WSL, --windows
// runs the same benchmark in the Windows Chrome (headless, on the real GPU) through Windows node.
// Compare scenes and commits rather than trusting the absolute numbers. --profile writes a CPU profile of one scene and prints its top functions.
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const arg = (name, dflt) => { const i = args.indexOf(`--${name}`); return i < 0 ? dflt : args[i + 1]; };
const URL_ = arg('url', 'http://localhost:5173/');
const THROTTLE = Number(arg('throttle', 1));
const RUNS = Number(arg('runs', 3));
const SECONDS = Number(arg('seconds', 3));
const OUT = arg('out', null);
const PROFILE = arg('profile', null);
const GPU_ARGS = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'];
const VIEWS = [[1280, 720, 1], [1920, 1080, 2], [2560, 1440, 1]];

// Each scene is set up in the page through the debug hook (window.__yield) and the dev cheats.
const SCENES = {
  'farm, spring noon': (g, dev) => { g.season = 1; dev.setWeather(g, 'fair'); dev.setHour(g, 12); dev.warpTo(g, 'farm'); },
  'farm, all grown': (g, dev) => {
    g.season = 2; dev.setWeather(g, 'fair'); dev.clearAllLand(g); dev.buildAllWorks(g);
    for (const p of g.plots) { p.tilled = true; p.watered = true; p.crop = { seed: { uid: 1, crop: 'potato', edition: 'none' }, age: 3, target: 3, ripe: true }; }
    dev.setHour(g, 12); dev.warpTo(g, 'farm');
  },
  'farm, showers': (g, dev) => { g.season = 1; dev.setWeather(g, 'showers'); dev.setHour(g, 12); dev.warpTo(g, 'farm'); },
  'farm, winter snow': (g, dev) => { g.season = 4; dev.setWeather(g, 'snow'); dev.setHour(g, 12); dev.warpTo(g, 'farm'); },
  'farm, snow, all tilled': (g, dev) => {
    g.season = 4; dev.setWeather(g, 'snow'); dev.clearAllLand(g); dev.buildAllWorks(g);
    for (const p of g.plots) { p.tilled = true; p.crop = null; }
    dev.setHour(g, 12); dev.warpTo(g, 'farm');
  },
  'farm, snow, land and works': (g, dev) => {
    g.season = 4; dev.setWeather(g, 'snow'); dev.clearAllLand(g); dev.buildAllWorks(g);
    dev.setHour(g, 12); dev.warpTo(g, 'farm');
  },
  'farm, night': (g, dev) => { g.season = 3; dev.setWeather(g, 'fair'); dev.setHour(g, 23); dev.warpTo(g, 'farm'); },
  'road, farm all grown': (g, dev) => {
    g.season = 2; dev.setWeather(g, 'fair'); dev.clearAllLand(g); dev.buildAllWorks(g);
    for (const p of g.plots) { p.tilled = true; p.watered = true; p.crop = { seed: { uid: 1, crop: 'potato', edition: 'none' }, age: 3, target: 3, ripe: true }; }
    dev.setHour(g, 12); dev.warpTo(g, 'road');
  },
  'road': (g, dev) => { g.season = 1; dev.setWeather(g, 'fair'); dev.setHour(g, 12); dev.warpTo(g, 'road'); },
  'town': (g, dev) => { g.season = 1; dev.setWeather(g, 'fair'); dev.setHour(g, 12); dev.warpTo(g, 'town'); },
};
const KEYS = ['fps', 'work avg', 'work p95', 'dropped', 'long frames'];

const median = xs => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const round = x => Math.round(x * 10) / 10;

function printTable(now, before) {
  const rows = Object.entries(now).map(([k, m]) => {
    const row = { scene: k };
    for (const key of KEYS) {
      const b = before?.[k]?.[key];
      row[key] = b === undefined ? m[key] : `${m[key]} (${m[key] - b >= 0 ? '+' : ''}${round(m[key] - b)})`;
    }
    return row;
  });
  console.table(rows);
}

const WIN = args.includes('--windows');
if (WIN && process.platform === 'linux') {
  const winPath = p => execFileSync('wslpath', ['-w', p], { encoding: 'utf8' }).trim();
  const pw = process.env.PLAYWRIGHT_CORE ?? `${homedir()}/code/job-thing/node_modules/playwright-core`;
  const r = spawnSync('/mnt/c/Program Files/nodejs/node.exe', [winPath(fileURLToPath(import.meta.url)), ...args], {
    stdio: 'inherit', env: { ...process.env, PLAYWRIGHT_CORE: winPath(pw), WSLENV: 'PLAYWRIGHT_CORE' },
  });
  process.exit(r.status ?? 1);
}

if (args.includes('--compare')) {
  const [a, b] = args.slice(args.indexOf('--compare') + 1).map(f => JSON.parse(readFileSync(f, 'utf8')));
  console.log(`after against before (throttle ${b.throttle}x, median of ${b.runs})`);
  printTable(b.median, a.median);
  process.exit(0);
}

function loadPlaywright() {
  for (const p of [process.env.PLAYWRIGHT_CORE, 'playwright-core', `${homedir()}/code/job-thing/node_modules/playwright-core`]) {
    if (!p) continue;
    try { return createRequire(import.meta.url)(p); } catch { /* next */ }
  }
  throw new Error('playwright-core not found: set PLAYWRIGHT_CORE');
}
function chromePath() {
  const root = `${homedir()}/.cache/ms-playwright`;
  const dir = readdirSync(root).filter(d => d.startsWith('chromium-')).sort().pop();
  return `${root}/${dir}/chrome-linux64/chrome`;
}

/** One fresh page per view; every scene in turn. Returns { "<view> <scene>": metrics }. */
async function runOnce(browser) {
  const out = {};
  const only = arg('scene', null);
  for (const [vw, vh, dpr] of VIEWS) {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      const raf = window.requestAnimationFrame.bind(window);
      const p = window.__perf = { work: [], at: [], long: 0 };
      window.requestAnimationFrame = cb => raf(t => { const s = performance.now(); cb(t); p.work.push(performance.now() - s); p.at.push(s); });
      try { new PerformanceObserver(l => { p.long += l.getEntries().length; }).observe({ type: 'long-animation-frame' }); } catch { /* older Chromium */ }
    });
    const cdp = await ctx.newCDPSession(page);
    if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    for (const [name, setup] of Object.entries(SCENES)) {
      if (only && !name.includes(only)) continue;
      // every scene starts from a new farm, so one scene's planting doesn't weigh on the next
      await page.goto(URL_);
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await page.waitForFunction(() => window.__yield);
      await page.evaluate(async src => {
        const dev = await import('/src/dev.ts');
        const g = window.__yield.game();
        g.phase = 'farm'; g.modal = null;
        (0, eval)(`(${src})`)(g, dev);
      }, setup.toString());
      await page.waitForTimeout(800); // let caches and the plate settle
      await page.evaluate(() => { const p = window.__perf; p.work = []; p.at = []; p.long = 0; });
      const prof = PROFILE === name && dpr === 2;
      if (prof) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
      await page.waitForTimeout(SECONDS * 1000);
      if (prof) topFunctions((await cdp.send('Profiler.stop')).profile);
      const { work, at, long } = await page.evaluate(() => window.__perf);
      if (errors.length || at.length < 2) throw new Error(`${name}: the game loop stopped. ${errors.join('; ')}`);
      const gaps = at.slice(1).map((t, i) => t - at[i]);
      const frame = median(gaps);
      out[`${vw}x${vh}@${dpr}x ${name}`] = {
        fps: round(1000 * gaps.length / (at.at(-1) - at[0])),
        'work avg': round(work.reduce((a, b) => a + b, 0) / work.length),
        'work p95': round([...work].sort((a, b) => a - b)[Math.floor(0.95 * work.length)]),
        dropped: gaps.filter(x => x > 1.5 * Math.min(frame, 1000 / 60)).length,
        'long frames': long,
      };
    }
    await ctx.close();
  }
  return out;
}

function topFunctions(profile) {
  writeFileSync('perf.cpuprofile', JSON.stringify(profile));
  const dt = profile.timeDeltas.reduce((a, b) => a + b, 0) / 1000 / profile.samples.length;
  const self = {};
  const byId = new Map(profile.nodes.map(n => [n.id, n]));
  for (const id of profile.samples) {
    const { functionName, url, lineNumber } = byId.get(id).callFrame;
    const key = `${functionName || '(anon)'} ${url.split('/').pop()}:${lineNumber + 1}`;
    self[key] = (self[key] ?? 0) + dt;
  }
  console.log(`CPU profile of "${PROFILE}" written to perf.cpuprofile. Top self time (ms):`);
  console.table(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([fn, ms]) => ({ fn, ms: round(ms) })));
}

const { chromium } = loadPlaywright();
const browser = WIN
  ? await chromium.launch({ executablePath: arg('chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe') })
  : await chromium.launch({ executablePath: chromePath(), args: args.includes('--software') ? [] : GPU_ARGS });
const RENDER = WIN ? 'Windows Chrome' : args.includes('--software') ? 'Software canvas' : 'SwiftShader GPU';
const results = [];
for (let r = 0; r < RUNS; r++) results.push(await runOnce(browser));
await browser.close();
const med = {};
for (const k of Object.keys(results[0])) {
  med[k] = {};
  for (const key of KEYS) med[k][key] = round(median(results.map(r => r[k][key])));
}
console.log(`${RENDER}, CPU throttle ${THROTTLE}x, ${SECONDS}s per scene, median of ${RUNS} runs (times in ms)`);
printTable(med);
if (OUT) writeFileSync(OUT, JSON.stringify({ throttle: THROTTLE, runs: RUNS, median: med, runsRaw: results }, null, 1));
