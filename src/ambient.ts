// The living world: weather, wind, smoke, water and seasonal motes drawn over the static plate.
// Everything is a pure function of time, so nothing here holds state between frames.

import { lampsAt } from './light';

const T = 40; // tile size, kept equal to render.TILE

const POND = { x: 14 * T, y: T, w: 4 * T, h: 2 * T };
export const CHIMNEY = { x: 160, y: 34, w: 13 };
export const WINDOWS = [{ x: 62, y: 120, w: 20, h: 18 }, { x: 162, y: 120, w: 20, h: 18 }];

/** The pond's shore: an irregular loop inside its four-by-two tiles, shared by the plate and the water. */
const SHORE = [[566, 80], [572, 56], [598, 44], [636, 48], [672, 42], [704, 50], [716, 74], [708, 100], [676, 114], [634, 108], [598, 116], [572, 104]];
const PC = { x: 640, y: 79 };
export function pondPath(ctx: CanvasRenderingContext2D, inset = 0) {
  shorePath(ctx, SHORE, PC, inset);
}
/** A smooth loop through a shore's points, drawn `inset` pixels in towards its centre (negative grows it). */
export function shorePath(ctx: CanvasRenderingContext2D, shore: readonly number[][], c: { x: number; y: number }, inset = 0) {
  const k = 1 - inset / 60;
  const pts = shore.map(([x, y]) => [c.x + (x - c.x) * k, c.y + (y - c.y) * k]);
  const mid = (i: number) => {
    const a = pts[i % pts.length], b = pts[(i + 1) % pts.length];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  ctx.beginPath();
  const m0 = mid(0);
  ctx.moveTo(m0[0], m0[1]);
  for (let i = 1; i <= pts.length; i++) {
    const p = pts[i % pts.length], m = mid(i);
    ctx.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  ctx.closePath();
}
const RAIN_MS = 1800;
const DAWN_MS = 900;

function hash(a: number, b = 0) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Wind strength at a column, -1..1: a slow breeze plus gusts that roll across from the west. */
export function wind(x: number, t: number): number {
  const breeze = Math.sin(t / 1700 + x / 140) * 0.35;
  const front = ((t / 9) % 2600) - 400; // a gust front sweeps left to right every ~23s
  const d = (x - front) / 160;
  return breeze + Math.exp(-d * d) * 0.9;
}

export type Season = 0 | 1 | 2 | 3; // spring, summer, autumn, winter

export interface Ambience {
  t: number; season: Season; /** 0 = dawn, 1 = nightfall */ day: number;
  calm: boolean; w: number; h: number; rainAt?: number; dawnAt?: number; crowsAt?: number;
  /** The last non-rain forecast used, and when, for its moment of weather. */
  weather?: { id: string; at: number };
  /** The week's weather, which lasts all week: a drizzle, a snowfall, warm haze, market bunting. */
  sky?: string;
}

function ripple(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, phase: number) {
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + len / 4, y - 4 * phase, x + len / 2, y);
  ctx.quadraticCurveTo(x + (3 * len) / 4, y + 4 * phase, x + len, y);
  ctx.stroke();
}

/** Winter: the pond skins over with ice, scored with a few cracks. Clip to the pond first. */
export function drawPondIce(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = 'rgba(226,236,245,0.72)'; ctx.fillRect(POND.x, POND.y, POND.w, POND.h);
    ctx.strokeStyle = 'rgba(52,70,107,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(POND.x + 30, POND.y + 10); ctx.lineTo(POND.x + 52, POND.y + 34); ctx.lineTo(POND.x + 44, POND.y + 60);
    ctx.moveTo(POND.x + 52, POND.y + 34); ctx.lineTo(POND.x + 90, POND.y + 42); ctx.lineTo(POND.x + 120, POND.y + 30);
    ctx.stroke();
}

function drawPond(ctx: CanvasRenderingContext2D, a: Ambience) {
  const { t } = a;
  ctx.save();
  pondPath(ctx, 1); ctx.clip();
  if (a.season === 3) {
    drawPondIce(ctx);
    ctx.restore();
    return;
  }
  // drifting wave marks
  ctx.strokeStyle = 'rgba(239,227,200,0.65)'; ctx.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) {
    const drift = a.calm ? 0 : ((t / 90 + hash(i) * 200) % (POND.w + 40)) - 20;
    const wx = POND.x + drift, wy = POND.y + 12 + (i % 4) * 18 + hash(i, 2) * 6;
    ripple(ctx, wx, wy, 18 + hash(i, 3) * 10, a.calm ? 1 : Math.sin(t / 600 + i));
  }
  // a fish rises now and then: two rings spreading from one spot
  if (!a.calm) {
    const cycle = Math.floor(t / 3700), q = (t % 3700) / 1400;
    if (q < 1 && hash(cycle, 5) > 0.35) {
      const fx = POND.x + 40 + hash(cycle, 6) * (POND.w - 80), fy = POND.y + 30 + hash(cycle, 7) * (POND.h - 60);
      for (const off of [0, 0.3]) {
        const k = q - off;
        if (k <= 0) continue;
        ctx.globalAlpha = 0.7 * (1 - k);
        ctx.beginPath(); ctx.ellipse(fx, fy, 3 + 16 * k, 1.5 + 6 * k, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // sun glints, when there is sun to glint
    const glints = a.sky === 'showers' || a.sky === 'snow' ? 0 : 4;
    for (let i = 0; i < glints; i++) {
      const s = Math.sin(t / 380 + i * 2.1);
      if (s < 0.6) continue;
      ctx.fillStyle = `rgba(255,244,214,${(s - 0.6) * 2})`;
      const gx = POND.x + 20 + hash(i, 8) * (POND.w - 40), gy = POND.y + 10 + hash(i, 9) * (POND.h - 20);
      ctx.fillRect(gx - 3, gy, 6, 1.2); ctx.fillRect(gx, gy - 2, 1.2, 5);
    }
  }
  ctx.restore();
}

function drawSmoke(ctx: CanvasRenderingContext2D, a: Ambience) {
  if (a.calm) return;
  const sx = CHIMNEY.x + CHIMNEY.w / 2, sy = CHIMNEY.y - 2;
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const q = ((a.t / 3200 + i / 6) % 1);
    const w = wind(sx, a.t - q * 2000);
    const x = sx + q * 26 + w * 10 * q + Math.sin(q * 6 + i) * 3;
    const y = sy - q * 30;
    ctx.globalAlpha = 0.6 * Math.sin(q * Math.PI) * (q < 0.15 ? q / 0.15 : 1);
    ctx.fillStyle = '#efe3c8';
    ctx.strokeStyle = 'rgba(43,33,24,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, 3 + q * 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

const WEATHER_MS = 1700;

/** A forecast's moment: heat shimmer, a lightning strike, twin moons, a frost, or a long golden light. */
function drawWeather(ctx: CanvasRenderingContext2D, a: Ambience) {
  if (!a.weather) return;
  const e = a.t - a.weather.at;
  if (e < 0 || e > WEATHER_MS) return;
  const env = Math.min(1, e / 200, (WEATHER_MS - e) / 600);
  const { w, h } = a;
  ctx.save();
  switch (a.weather.id) {
    case 'heatwave': {
      ctx.fillStyle = `rgba(214,120,40,${0.2 * env})`; ctx.fillRect(0, 0, w, h);
      if (a.calm) break;
      ctx.strokeStyle = `rgba(255,235,200,${0.45 * env})`; ctx.lineWidth = 1.5;
      for (let i = 0; i < 14; i++) {
        const y = ((hash(i, 61) * h - e * 0.08) % h + h) % h, x0 = hash(i, 62) * w;
        ctx.beginPath(); ctx.moveTo(x0, y);
        for (let k = 1; k <= 8; k++) ctx.lineTo(x0 + k * 10, y + Math.sin(a.t / 90 + k + i) * 2.5);
        ctx.stroke();
      }
      break;
    }
    case 'lightning': {
      const flash = (e < 90 ? 1 - e / 90 : 0) + (e > 160 && e < 260 ? 1 - (e - 160) / 100 : 0);
      ctx.fillStyle = `rgba(52,70,107,${0.3 * env})`; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = `rgba(255,252,235,${0.75 * flash})`; ctx.fillRect(0, 0, w, h);
      if (e < 420) {
        // a jagged bolt into the field
        ctx.strokeStyle = `rgba(255,236,150,${1 - e / 420})`; ctx.lineWidth = 3; ctx.lineJoin = 'round';
        ctx.beginPath();
        let x = 9.5 * T, y = 0;
        ctx.moveTo(x, y);
        for (let k = 1; k <= 8; k++) { x += (hash(k, Math.floor(a.weather.at)) - 0.5) * 50; y = k * 0.9 * T; ctx.lineTo(x, y); }
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,255,255,${1 - e / 420})`; ctx.lineWidth = 1.2; ctx.stroke();
      }
      break;
    }
    case 'twinMoon': {
      ctx.fillStyle = `rgba(28,30,62,${0.45 * env})`; ctx.fillRect(0, 0, w, h);
      for (const [mx, my, r] of [[w * 0.42, 50, 18], [w * 0.52, 38, 13]]) {
        const g = ctx.createRadialGradient(mx, my, r * 0.5, mx, my, r * 3);
        g.addColorStop(0, `rgba(220,230,255,${0.5 * env})`); g.addColorStop(1, 'rgba(220,230,255,0)');
        ctx.fillStyle = g; ctx.fillRect(mx - r * 3, my - r * 3, r * 6, r * 6);
        ctx.fillStyle = `rgba(240,244,255,${0.95 * env})`; ctx.strokeStyle = `rgba(43,33,24,${0.7 * env})`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(mx, my, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      break;
    }
    case 'hardFrost': {
      ctx.fillStyle = `rgba(210,228,245,${0.35 * env})`; ctx.fillRect(0, 0, w, h);
      // frost creeps in from the edges
      ctx.strokeStyle = `rgba(255,255,255,${0.85 * env})`; ctx.lineWidth = 1;
      const reach = Math.min(1, e / 600);
      for (let i = 0; i < 60; i++) {
        const side = i % 4, u = hash(i, 63), d = hash(i, 64) * 70 * reach;
        const x = side === 0 ? d : side === 1 ? w - d : u * w, y = side === 2 ? d : side === 3 ? h - d : u * h;
        const r = 2 + hash(i, 65) * 3;
        for (let k = 0; k < 3; k++) {
          const ang = (k * Math.PI) / 3;
          ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * r, y - Math.sin(ang) * r); ctx.lineTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r); ctx.stroke();
        }
      }
      break;
    }
    case 'longDay': {
      ctx.fillStyle = `rgba(255,214,107,${0.16 * env})`; ctx.fillRect(0, 0, w, h);
      ctx.translate(-20, -20);
      ctx.fillStyle = `rgba(255,236,170,${0.22 * env})`;
      for (let i = 0; i < 5; i++) {
        const ang = 0.35 + i * 0.16 + Math.sin(a.t / 800) * 0.02;
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang - 0.03) * w * 1.3, Math.sin(ang - 0.03) * w * 1.3);
        ctx.lineTo(Math.cos(ang + 0.03) * w * 1.3, Math.sin(ang + 0.03) * w * 1.3);
        ctx.closePath(); ctx.fill();
      }
      break;
    }
  }
  ctx.restore();
}

/** The compost heap is warm: two thin wisps of steam curl up off it. */
function drawSteam(ctx: CanvasRenderingContext2D, a: Ambience) {
  if (a.calm) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(239,227,200,0.8)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const q = (a.t / 2600 + i / 2) % 1;
    const x = 8 * T + 15 + i * 10, y = 3 * T + 8 - q * 18;
    ctx.globalAlpha = Math.sin(q * Math.PI) * 0.8;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.bezierCurveTo(x - 4, y - 4, x + 4, y - 7, x + Math.sin(a.t / 400 + i) * 2, y - 11); ctx.stroke();
  }
  ctx.restore();
}

/**
 * Soft cloud shadows sliding over the farm, so the plate never sits perfectly still. They repeat
 * once a screen's width, and each is drawn a screen to either side too: one leaving a screen's
 * east edge carries on across the next screen's west edge instead of vanishing at the seam.
 */
function drawClouds(ctx: CanvasRenderingContext2D, a: Ambience) {
  if (a.calm) return;
  ctx.save();
  ctx.fillStyle = 'rgba(52,40,28,0.07)';
  for (let i = 0; i < 3; i++) {
    const at = (a.t / (70 + i * 25) + hash(i, 11) * a.w) % a.w;
    const y = 60 + hash(i, 12) * (a.h - 120);
    for (const x of [at - a.w, at, at + a.w]) {
      ctx.beginPath();
      ctx.ellipse(x, y, 110, 46, 0.1, 0, Math.PI * 2);
      ctx.ellipse(x + 70, y + 14, 80, 36, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 60, y + 18, 70, 30, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

const MOTE = [
  { n: 16, fill: '#e9a6a0', fall: 0.012, size: 2.2 },  // spring: blossom petals
  { n: 18, fill: '#f1d27a', fall: -0.004, size: 1.4 }, // summer: pollen
  { n: 14, fill: '#c0702e', fall: 0.02, size: 2.6 },   // autumn: leaves
  { n: 40, fill: '#fbf6ea', fall: 0.03, size: 1.8 },   // winter: snow
];

/**
 * A round dot drawn once and stamped from then on. A hundred snowflakes drawn as fresh paths each
 * frame tip Firefox's accelerated canvas over into drawing in software, and the frame rate falls.
 */
const dots = new Map<string, HTMLCanvasElement | null>();
function dotSprite(fill: string): HTMLCanvasElement | null {
  if (dots.has(fill)) return dots.get(fill)!;
  let c: HTMLCanvasElement | null = null;
  try {
    c = document.createElement('canvas');
    c.width = c.height = 16;
    const d = c.getContext('2d');
    if (d) { d.fillStyle = fill; d.beginPath(); d.arc(8, 8, 7.5, 0, Math.PI * 2); d.fill(); } else c = null;
  } catch { c = null; }
  dots.set(fill, c);
  return c;
}

/** A petal or leaf, inked round its edge, drawn once at four times its size and stamped from then on. */
function leafSprite(fill: string, size: number): HTMLCanvasElement | null {
  const key = `${fill} ${size}`;
  if (dots.has(key)) return dots.get(key)!;
  let c: HTMLCanvasElement | null = null;
  try {
    const k = 4, w = size * 1.4 + 1, h = size * 0.7 + 1;
    c = document.createElement('canvas');
    c.width = Math.ceil(2 * w * k); c.height = Math.ceil(2 * h * k);
    const d = c.getContext('2d');
    if (d) {
      d.scale(c.width / (2 * w), c.height / (2 * h)); d.translate(w, h);
      d.fillStyle = fill; d.strokeStyle = 'rgba(43,33,24,0.45)'; d.lineWidth = 0.8;
      d.beginPath(); d.ellipse(0, 0, size * 1.4, size * 0.7, 0, 0, Math.PI * 2); d.fill(); d.stroke();
    } else c = null;
  } catch { c = null; }
  dots.set(key, c);
  return c;
}

function drawMotes(ctx: CanvasRenderingContext2D, a: Ambience) {
  if (a.calm) return;
  const m = MOTE[a.season];
  // a snow week thickens winter's flakes
  const n = a.sky === 'snow' ? m.n * 2.5 : m.n;
  ctx.save();
  ctx.strokeStyle = 'rgba(43,33,24,0.45)'; ctx.lineWidth = 0.8;
  for (let i = 0; i < n; i++) {
    const sp = 0.6 + hash(i, 21) * 0.8;
    const x = (((hash(i, 22) * a.w + a.t * 0.018 * sp + wind(hash(i, 22) * a.w, a.t) * 30) % a.w) + a.w) % a.w;
    const y = (((hash(i, 23) * a.h + a.t * m.fall * sp + Math.sin(a.t / 900 + i) * 8) % a.h) + a.h) % a.h;
    ctx.fillStyle = m.fill;
    ctx.globalAlpha = 0.85;
    if (a.season === 0 || a.season === 2) {
      // petals and leaves tumble
      ctx.save(); ctx.translate(x, y); ctx.rotate(a.t / 500 * sp + i);
      const leaf = leafSprite(m.fill, m.size), w = m.size * 1.4 + 1, h = m.size * 0.7 + 1;
      if (leaf) ctx.drawImage(leaf, -w, -h, 2 * w, 2 * h);
      else {
        ctx.beginPath(); ctx.ellipse(0, 0, m.size * 1.4, m.size * 0.7, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    } else {
      const r = m.size * (0.7 + hash(i, 24) * 0.6), dot = dotSprite(m.fill);
      if (dot) ctx.drawImage(dot, x - r, y - r, 2 * r, 2 * r);
      else { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  ctx.restore();
}

function drawRain(ctx: CanvasRenderingContext2D, a: Ambience) {
  if (a.rainAt === undefined) return;
  const e = a.t - a.rainAt;
  if (e < 0 || e > RAIN_MS) return;
  const env = Math.min(1, e / 250, (RAIN_MS - e) / 450);
  ctx.save();
  ctx.fillStyle = `rgba(52,70,107,${0.16 * env})`; ctx.fillRect(0, 0, a.w, a.h);
  if (!a.calm) {
    ctx.strokeStyle = `rgba(226,236,245,${0.7 * env})`; ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = hash(i, 31) * (a.w + 80) - 40, y = ((hash(i, 32) * a.h + e * 0.9) % (a.h + 40)) - 20;
      ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 13);
    }
    ctx.stroke();
    // splash rings land on the field
    ctx.strokeStyle = `rgba(226,236,245,${0.6 * env})`;
    for (let i = 0; i < 24; i++) {
      const k = ((e / 420 + hash(i, 33)) % 1);
      const x = 4 * T + hash(i, 34 + Math.floor(e / 420 + hash(i, 33))) * 12 * T;
      const y = 6 * T + hash(i, 35 + Math.floor(e / 420 + hash(i, 33))) * 6 * T;
      ctx.globalAlpha = 1 - k;
      ctx.beginPath(); ctx.ellipse(x, y, 2 + 6 * k, 1 + 2.5 * k, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.restore();
}

/** After a night of crows, the culprits flap off the field as the day breaks. */
function drawCrows(ctx: CanvasRenderingContext2D, a: Ambience) {
  if (a.crowsAt === undefined || a.calm) return;
  const e = a.t - a.crowsAt - 250;
  if (e < 0 || e > 2200) return;
  const q = e / 2200;
  ctx.save();
  ctx.strokeStyle = '#2b2118'; ctx.fillStyle = '#2b2118'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const sx = 6 * T + hash(i, 51) * 8 * T, sy = 7 * T + hash(i, 52) * 4 * T;
    const k = Math.min(1, q * (1 + hash(i, 53) * 0.5));
    const x = sx + k * (a.w - sx + 60), y = sy - k * k * (sy + 60) + Math.sin(k * 9 + i) * 6;
    const flap = Math.sin(a.t / 70 + i * 2) * 5;
    const s = 1 + k * 0.4;
    ctx.beginPath();
    ctx.moveTo(x - 9 * s, y - flap * s); ctx.quadraticCurveTo(x - 4 * s, y - 2 * s, x, y);
    ctx.quadraticCurveTo(x + 4 * s, y - 2 * s, x + 9 * s, y - flap * s);
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y + 1, 3 * s, 2 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/**
 * The week's weather, for as long as it lasts. Showers fall as a light drizzle with rings on the
 * pond, a warm spell hangs an amber haze, long days a golden one, and a market week strings
 * bunting from the farmhouse to the oak.
 */
/** A week of showers: two depths of slanting rain, drops splashing on the ground and ringing the pond. */
function drawShowers(ctx: CanvasRenderingContext2D, a: Ambience) {
  const lean = 0.28 + wind(a.w / 2, a.t) * 0.12;
  for (const [n, len, speed, alpha, lw] of [[90, 9, 0.45, 0.28, 1], [60, 15, 0.75, 0.42, 1.2]] as const) {
    ctx.strokeStyle = `rgba(226,236,245,${alpha})`; ctx.lineWidth = lw;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const sp = 0.85 + hash(i, 71 + len) * 0.3;
      const fall = a.t * speed * sp;
      const y = ((hash(i, 73 + len) * (a.h + 40) + fall) % (a.h + 40)) - 20;
      const x = ((hash(i, 72 + len) * (a.w + 60) + fall * lean) % (a.w + 60)) - 30;
      ctx.moveTo(x, y); ctx.lineTo(x - len * lean, y + len);
    }
    ctx.stroke();
  }
  // splashes: each one a little crown that spreads and fades where a drop lands
  ctx.strokeStyle = 'rgba(232,240,248,0.55)'; ctx.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const cycle = 700 + hash(i, 76) * 500;
    const n = Math.floor((a.t + hash(i, 77) * cycle) / cycle), q = ((a.t + hash(i, 77) * cycle) % cycle) / cycle;
    if (q > 0.45) continue;
    const k = q / 0.45;
    const x = hash(i, n) * a.w, y = hash(n, i + 5) * a.h;
    ctx.globalAlpha = 1 - k;
    ctx.beginPath(); ctx.ellipse(x, y, 1 + 4 * k, 0.5 + 1.6 * k, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // rings on the pond
  ctx.save();
  pondPath(ctx, 4); ctx.clip();
  ctx.strokeStyle = 'rgba(239,227,200,0.6)';
  for (let i = 0; i < 12; i++) {
    const cycle = 900 + hash(i, 78) * 600;
    const n = Math.floor((a.t + hash(i, 79) * cycle) / cycle), k = ((a.t + hash(i, 79) * cycle) % cycle) / cycle;
    const x = POND.x + hash(i, n + 3) * POND.w, y = POND.y + hash(n + 3, i) * POND.h;
    ctx.globalAlpha = 0.8 * (1 - k);
    ctx.beginPath(); ctx.ellipse(x, y, 1 + 9 * k, 0.6 + 3.5 * k, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawSky(ctx: CanvasRenderingContext2D, a: Ambience, home = false) {
  ctx.save();
  switch (a.sky) {
    case 'showers': {
      // an overcast sky: the whole plate dulls and cools
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'rgb(198,206,218)'; ctx.fillRect(0, 0, a.w, a.h);
      ctx.globalCompositeOperation = 'source-over';
      if (a.calm) break;
      drawShowers(ctx, a);
      break;
    }
    case 'snow':
      ctx.fillStyle = 'rgba(226,236,245,0.08)'; ctx.fillRect(0, 0, a.w, a.h);
      break;
    case 'warm': {
      ctx.fillStyle = 'rgba(214,140,60,0.08)'; ctx.fillRect(0, 0, a.w, a.h);
      if (a.calm) break;
      ctx.strokeStyle = 'rgba(255,235,200,0.25)'; ctx.lineWidth = 1.2;
      for (let i = 0; i < 6; i++) {
        const y = ((hash(i, 74) * a.h - a.t * 0.02) % a.h + a.h) % a.h, x0 = hash(i, 75) * a.w;
        ctx.beginPath(); ctx.moveTo(x0, y);
        for (let k = 1; k <= 6; k++) ctx.lineTo(x0 + k * 10, y + Math.sin(a.t / 160 + k + i) * 2);
        ctx.stroke();
      }
      break;
    }
    case 'long':
      ctx.fillStyle = 'rgba(255,214,107,0.07)'; ctx.fillRect(0, 0, a.w, a.h);
      break;
    case 'market': {
      if (!home) break; // the bunting is tied to the farmhouse, so it hangs on its screen alone
      // two swags of pennants, tied at the farmhouse eave, the top of the SHIP signpost and the oak's trunk
      const swags: [number, number, number, number][] = [[192, 100, 277, 121], [277, 121, 459, 104]];
      const colors = ['#9c3b2a', '#c08a2e', '#34466b', '#7d8f5a', '#efe3c8'];
      let k = 0;
      for (const [x1, y1, x2, y2] of swags) {
        const len = Math.hypot(x2 - x1, y2 - y1), sag = len * 0.09, mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + sag;
        ctx.strokeStyle = '#2b2118'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();
        const n = Math.round(len / 28);
        for (let i = 1; i < n; i++, k++) {
          const u = i / n;
          const x = (1 - u) * (1 - u) * x1 + 2 * u * (1 - u) * mx + u * u * x2;
          const y = (1 - u) * (1 - u) * y1 + 2 * u * (1 - u) * my + u * u * y2;
          const flap = a.calm ? 0 : wind(x, a.t) * 2.5;
          ctx.fillStyle = colors[k % colors.length];
          ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y); ctx.lineTo(x + flap, y + 9); ctx.closePath();
          ctx.fill(); ctx.stroke();
        }
      }
      break;
    }
  }
  ctx.restore();
}

/** Under the player and crops' overlays: water, smoke and cloud shadow. */
export function drawWorld(ctx: CanvasRenderingContext2D, a: Ambience) {
  drawPond(ctx, a);
  drawClouds(ctx, a);
}

/** Over everything but the light pass: smoke, seasonal motes and rain. */
export function drawAir(ctx: CanvasRenderingContext2D, a: Ambience) {
  drawSmoke(ctx, a);
  drawSteam(ctx, a);
  drawMotes(ctx, a);
  drawSky(ctx, a, true);
  drawRain(ctx, a);
  drawWeather(ctx, a);
  drawCrows(ctx, a);
}

/** The world beyond the farm has no pond or chimney: only the clouds and the weather. */
export function drawWorldElsewhere(ctx: CanvasRenderingContext2D, a: Ambience) {
  drawClouds(ctx, a);
}
export function drawAirElsewhere(ctx: CanvasRenderingContext2D, a: Ambience) {
  drawMotes(ctx, a);
  drawSky(ctx, a);
  drawRain(ctx, a);
  drawWeather(ctx, a);
}

/** After the dusk tint: lights that should glow through it, and the dawn fade after sleep. */
export function drawLights(ctx: CanvasRenderingContext2D, a: Ambience) {
  const dusk = lampsAt(a.day);
  if (dusk > 0.005) {
    const flick = a.calm ? 1 : 0.9 + 0.1 * Math.sin(a.t / 90) * Math.sin(a.t / 230);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const w of WINDOWS) {
      const cx = w.x + w.w / 2, cy = w.y + w.h / 2;
      // the window's halo, and the light it lets fall on the ground below
      const grd = ctx.createRadialGradient(cx, cy, 2, cx, cy, 58);
      grd.addColorStop(0, `rgba(255,170,70,${0.42 * dusk * flick})`);
      grd.addColorStop(1, 'rgba(255,170,70,0)');
      ctx.fillStyle = grd; ctx.fillRect(cx - 58, cy - 58, 116, 116);
      const gy = w.y + w.h + 34;
      const pool = ctx.createRadialGradient(cx, gy, 2, cx, gy, 40);
      pool.addColorStop(0, `rgba(255,180,90,${0.3 * dusk * flick})`);
      pool.addColorStop(1, 'rgba(255,180,90,0)');
      ctx.fillStyle = pool;
      ctx.beginPath(); ctx.ellipse(cx, gy, 40, 16, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    for (const w of WINDOWS) {
      ctx.fillStyle = `rgba(255,214,120,${0.9 * dusk})`; ctx.fillRect(w.x + 2, w.y + 2, w.w - 4, w.h - 4);
    }
    // fireflies over the grass in the warm seasons
    if (!a.calm && a.season < 3) {
      for (let i = 0; i < 12; i++) {
        const blink = Math.sin(a.t / (300 + hash(i, 41) * 400) + i * 3);
        if (blink < 0.2) continue;
        const x = hash(i, 42) * a.w + Math.sin(a.t / 1300 + i) * 22;
        const y = hash(i, 43) * a.h + Math.cos(a.t / 1700 + i * 2) * 16;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 7);
        g.addColorStop(0, `rgba(240,255,150,${0.9 * dusk * blink})`);
        g.addColorStop(1, 'rgba(240,255,150,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 7, y - 7, 14, 14);
      }
    }
  }
  drawDawn(ctx, a);
}

/** After a night's sleep the day fades in from blue-black. Every screen of the farm shares it. */
export function drawDawn(ctx: CanvasRenderingContext2D, a: Ambience) {
  if (a.dawnAt !== undefined) {
    const k = (a.t - a.dawnAt) / DAWN_MS;
    if (k >= 0 && k < 1) {
      ctx.fillStyle = `rgba(28,30,52,${0.85 * (1 - k) * (1 - k)})`;
      ctx.fillRect(0, 0, a.w, a.h);
    }
  }
}
