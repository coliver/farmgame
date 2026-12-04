// The farmer in motion: action poses, tools, hair and hats, the wardrobe portrait, and the dust and specks actions throw.
import { ACT_MS, CROPS, type ActKind, type CropId } from './data';
import { C, TILE, hash, line } from './pen';
import type { Cue, Dir } from './game';
import { DEFAULT_LOOK, colorOf, type Look } from './farmer';
import { drawPlant, inkedGlyph } from './crops';
import type { View } from './render';

/** An action pose: what was done, when, and to which tile. Harvest keeps the crop it lifted. */
export interface Act { kind: ActKind; at: number; x: number; y: number; crop?: CropId }

/** The pose a sound cue starts, if it starts one. */
export function actFor(c: Cue): ActKind | null {
  return c in ACT_MS ? (c as ActKind) : null;
}

export const DUST_MS = 280;
const CROUCH: ReadonlySet<ActKind> = new Set(['plant', 'harvest', 'fertilise', 'refill', 'place', 'lift']);

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const ease = (k: number) => k * k * (3 - 2 * k);

/** How far through its pose the current action is, 0 to 1, or null when none is playing. */
export function actProgress(view: View, t: number): number | null {
  const act = view.act;
  if (!act) return null;
  const p = (t - act.at) / ACT_MS[act.kind];
  return p >= 0 && p < 1 ? p : null;
}

/** The hoe's angle from the hand: 0 points forward, positive points down. Lift, strike, settle. */
function hoeAngle(p: number) {
  if (p < 0.45) return lerp(0.4, -1.5, ease(p / 0.45));
  if (p < 0.6) return lerp(-1.5, 0.9, (p - 0.45) / 0.15);
  return lerp(0.9, 0.4, ease((p - 0.6) / 0.4));
}

/** The watering can's tilt: tip it, pour, set it level. Refilling dips it instead. */
function canTilt(kind: ActKind, p: number) {
  if (kind === 'refill') return -0.25 * Math.sin(p * Math.PI);
  if (p < 0.2) return lerp(0, 0.75, ease(p / 0.2));
  if (p < 0.8) return 0.75;
  return lerp(0.75, 0, ease((p - 0.8) / 0.2));
}

interface Pose { kind: ActKind; p: number }
/** Where the farmer's working hand, and the can's spout, ended up this frame. */
interface Reach { hx: number; hy: number; tipX: number; tipY: number; headX: number; headY: number }

/** The farmer's look as colours and shapes, resolved once per drawing. */
interface Palette { skin: string; hair: string; smock: string; trousers: string; style: string; hat: string }
function paletteOf(look: Look): Palette {
  return {
    skin: colorOf(look, 'skin'), hair: colorOf(look, 'hair'), smock: colorOf(look, 'smock'),
    trousers: colorOf(look, 'trousers'), style: look.hairStyle, hat: look.hat,
  };
}

function arm(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, pal: Palette) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.ink; ctx.lineWidth = 4.5; line(ctx, x1, y1, x2, y2);
  ctx.strokeStyle = pal.smock; ctx.lineWidth = 2.5; line(ctx, x1, y1, x2, y2);
  ctx.lineCap = 'butt';
  ctx.fillStyle = pal.skin; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(x2, y2, 2.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

/** The hoe or watering can in the working hand, mirrored to the side the farmer faces. */
function drawTool(ctx: CanvasRenderingContext2D, pose: Pose, hx: number, hy: number, side: number) {
  ctx.save();
  ctx.translate(hx, hy); ctx.scale(side, 1);
  ctx.strokeStyle = C.ink;
  if (pose.kind === 'till' || pose.kind === 'untill') {
    ctx.rotate(hoeAngle(pose.p));
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#6b4a2a'; line(ctx, -4, 0, 20, 0);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
    ctx.fillStyle = '#8b8f94';
    ctx.beginPath(); ctx.moveTo(18, -1); ctx.lineTo(23, -1); ctx.lineTo(24, 7); ctx.lineTo(19, 6); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else {
    ctx.rotate(canTilt(pose.kind, pose.p));
    ctx.lineWidth = 1.4; ctx.fillStyle = '#8b8f94';
    ctx.fillRect(0, -3, 10, 8); ctx.strokeRect(0, -3, 10, 8);
    ctx.lineWidth = 2; line(ctx, 10, 2, 16, -3);
    ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(5, -3, 4, Math.PI, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/** A soft shadow at the farmer's feet, for indoors, where no sun casts one. */
export function footShadow(ctx: CanvasRenderingContext2D, px: number, py: number) {
  ctx.fillStyle = 'rgba(43,33,24,0.25)';
  ctx.beginPath(); ctx.ellipse(px + TILE / 2, py + TILE - 4, 10, 3.5, 0, 0, Math.PI * 2); ctx.fill();
}

/**
 * The farmer. `walk` is 0 at rest or the step's progress (0–1); `lead` alternates the leg that
 * swings forward each step. `pose` is the action being played, if any. `look` is the farmer's
 * chosen skin, hair, hat and clothes.
 */
export function drawPlayer(
  ctx: CanvasRenderingContext2D, px: number, py: number, facing: Dir, walk: number, lead: number,
  pose: Pose | null, t: number, calm: boolean, look: Look = DEFAULT_LOOK,
): Reach {
  const pal = paletteOf(look);
  const cx = px + TILE / 2, by = py + TILE - 4;
  const swing = walk ? Math.sin(walk * Math.PI) * lead : 0;
  const bob = Math.abs(swing) * 2;
  const p = pose?.p ?? 0;
  const arc = Math.sin(p * Math.PI);
  const crouch = pose && CROUCH.has(pose.kind) ? arc * 0.14 : 0;
  const breathe = !walk && !pose && !calm ? Math.sin(t / 700) * 0.015 : 0;
  const sideways = facing === 'left' || facing === 'right';
  const side = facing === 'left' ? -1 : 1;

  ctx.save();
  ctx.translate(cx, by - bob); ctx.scale(1 + crouch * 0.4, 1 - crouch + breathe); ctx.translate(-cx, -by);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;

  // Legs scissor when seen from the side, and lift in turn when seen from the front or back.
  for (const [i, x0] of [[-1, cx - 6], [1, cx + 1]]) {
    const dx = sideways ? swing * 3 * i : 0;
    const lift = sideways ? 0 : Math.max(0, swing * i) * 2.5;
    ctx.fillStyle = pal.trousers; ctx.lineWidth = 1.6;
    ctx.fillRect(x0 + dx, by - 11, 5, 8 - lift); ctx.strokeRect(x0 + dx, by - 11, 5, 8 - lift);
    // boots, toes pointing the way they walk
    const toe = sideways ? side * 2 : 0;
    ctx.fillStyle = '#4a3624';
    ctx.beginPath(); ctx.roundRect(x0 + dx - 0.5 + Math.min(0, toe), by - 4 - lift, 6 + Math.abs(toe), 4, 1.5); ctx.fill(); ctx.stroke();
  }

  // The working hand: on the facing side, swinging opposite to the legs, or reaching for the job.
  const sx = cx + side * 7, sy = by - 21;
  let hx = cx + side * 9 - (sideways ? swing * 3 : 0), hy = by - 13 + (sideways ? 0 : swing * 2);
  if (pose) {
    if (pose.kind === 'till' || pose.kind === 'untill') { hx = cx + side * 9; hy = by - 16; }
    else if (pose.kind === 'water' || pose.kind === 'refill') { hx = cx + side * 10; hy = by - 15 + (pose.kind === 'refill' ? arc * 4 : 0); }
    else {
      hx = cx + side * (9 + 5 * arc); hy = by - 13 + 5 * arc;
      if (pose.kind === 'fertilise') hx += Math.sin(t / 30) * 1.5;
    }
  }
  const tooled = pose && (pose.kind === 'till' || pose.kind === 'untill' || pose.kind === 'water' || pose.kind === 'refill');
  const tool = () => { if (tooled) drawTool(ctx, pose, hx, hy, side); arm(ctx, sx, sy, hx, hy, pal); };

  if (facing === 'up') tool(); // seen from behind, the body hides the tool
  // smock
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
  ctx.fillStyle = pal.smock;
  ctx.beginPath(); ctx.moveTo(cx - 9, by - 9); ctx.lineTo(cx - 8.5, by - 20);
  ctx.quadraticCurveTo(cx - 8, by - 25, cx - 3, by - 25); ctx.lineTo(cx + 3, by - 25);
  ctx.quadraticCurveTo(cx + 8, by - 25, cx + 8.5, by - 20); ctx.lineTo(cx + 9, by - 9); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.save(); ctx.clip();
  // shade the far side, then a belt and, from the front, a collar and buttons
  ctx.fillStyle = 'rgba(30,20,12,0.22)'; ctx.fillRect(sideways ? cx - side * 9 : cx + 3, by - 26, 7, 18);
  ctx.fillStyle = '#4a3624'; ctx.fillRect(cx - 10, by - 14, 20, 2.5);
  ctx.fillStyle = C.ochre; ctx.fillRect(cx - 1.5 + (sideways ? side * 4 : 0), by - 14.5, 3, 3.5);
  ctx.restore();
  if (facing === 'down') {
    ctx.fillStyle = '#efe3c8'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx - 4, by - 25); ctx.lineTo(cx, by - 21); ctx.lineTo(cx + 4, by - 25); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.ink; ctx.fillRect(cx - 0.6, by - 19, 1.2, 1.2); ctx.fillRect(cx - 0.6, by - 16.5, 1.2, 1.2);
  }
  // the other arm, only visible from the front or back
  if (!sideways) {
    const ox = cx - side * 9, oy = by - 13 - swing * 2;
    arm(ctx, cx - side * 7, sy, ox, oy, pal);
  }
  // head, with long hair or a braid falling past it
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
  const hy0 = by - 30;
  drawFallingHair(ctx, pal, facing, cx, hy0);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
  ctx.fillStyle = facing === 'up' ? pal.hair : pal.skin;
  ctx.beginPath(); ctx.arc(cx, hy0, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, hy0, 5.2, 0, Math.PI * 2); ctx.clip();
  drawHeadHair(ctx, pal, facing, cx, hy0);
  // a brim's or a peak's shadow across the brow
  if (pal.hat === 'straw' || pal.hat === 'cap') { ctx.fillStyle = 'rgba(43,33,24,0.25)'; ctx.fillRect(cx - 7, hy0 - 6, 14, 3); }
  ctx.restore();
  ctx.fillStyle = C.ink;
  if (facing === 'down') {
    ctx.fillRect(cx - 3, hy0, 1.6, 1.8); ctx.fillRect(cx + 1.5, hy0, 1.6, 1.8);
    ctx.fillStyle = 'rgba(200,90,70,0.45)';
    ctx.beginPath(); ctx.arc(cx - 3.5, hy0 + 3, 1.3, 0, Math.PI * 2); ctx.arc(cx + 3.5, hy0 + 3, 1.3, 0, Math.PI * 2); ctx.fill();
  }
  if (sideways) {
    ctx.fillRect(cx + side * 3 - 0.8, hy0, 1.6, 1.8);
    ctx.fillStyle = pal.skin; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx + side * 6, hy0 + 1.5, 1.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); // nose
    ctx.lineWidth = 1.8;
  }
  drawHat(ctx, pal, facing, cx, hy0);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
  if (facing !== 'up') tool();
  ctx.restore();

  // The spout tip in map coordinates, for the water to pour from. The body's squash is small
  // enough to leave out.
  const tilt = pose ? canTilt(pose.kind, p) : 0;
  const tipX = hx + side * (16 * Math.cos(tilt) + 3 * Math.sin(tilt));
  const tipY = hy - bob + 16 * Math.sin(tilt) - 3 * Math.cos(tilt);
  return { hx, hy: hy - bob, tipX, tipY, headX: cx, headY: by - 40 };
}

/**
 * Hair that falls past the head: long hair over the shoulders, or a braid down the back. Drawn
 * before the head, so the face sits in front of it.
 */
function drawFallingHair(ctx: CanvasRenderingContext2D, pal: Palette, facing: Dir, cx: number, hy0: number) {
  const sideways = facing === 'left' || facing === 'right';
  const side = facing === 'left' ? -1 : 1;
  ctx.fillStyle = pal.hair; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
  if (pal.style === 'long') {
    ctx.beginPath();
    if (facing === 'up') ctx.roundRect(cx - 6.5, hy0 - 2, 13, 13, [2, 2, 4, 4]);
    else if (sideways) ctx.roundRect(side > 0 ? cx - 7.5 : cx + 2, hy0 - 3, 5.5, 13, [2, 2, 3, 3]);
    else { ctx.roundRect(cx - 7.5, hy0 - 2, 4, 11, 2); ctx.roundRect(cx + 3.5, hy0 - 2, 4, 11, 2); }
    ctx.fill(); ctx.stroke();
  } else if (pal.style === 'braid' && facing !== 'down') {
    // three plaited lobes, tied off with a twist of cloth and a tuft below it
    const x = facing === 'up' ? cx : cx - side * 5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.ellipse(x + (i % 2 ? 0.6 : -0.6), hy0 + 5 + i * 3.6, 2.3, 2.1, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(x - 1.8, hy0 + 15.5); ctx.lineTo(x, hy0 + 19); ctx.lineTo(x + 1.8, hy0 + 15.5); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = pal.smock === C.madder ? C.ochre : C.madder;
    ctx.fillRect(x - 2, hy0 + 14, 4, 1.8); ctx.strokeRect(x - 2, hy0 + 14, 4, 1.8);
  }
}

/** Hair on the head itself, inside its outline: at the temples, behind the ear, over the crown when bare. */
function drawHeadHair(ctx: CanvasRenderingContext2D, pal: Palette, facing: Dir, cx: number, hy0: number) {
  if (facing === 'up') return; // seen from behind, the whole head is hair already
  const sideways = facing === 'left' || facing === 'right';
  const side = facing === 'left' ? -1 : 1;
  const shorn = pal.style === 'shorn', long = pal.style === 'long' || pal.style === 'braid';
  ctx.fillStyle = pal.hair;
  if (facing === 'down' && !shorn) {
    const h = long ? 9 : 6;
    ctx.fillRect(cx - 7, hy0 - 6, 3, h); ctx.fillRect(cx + 4, hy0 - 6, 3, h);
  }
  if (sideways) {
    const w = shorn ? 4 : 6, h = shorn ? 6 : long ? 11 : 9;
    ctx.fillRect(side > 0 ? cx - 7 : cx + 7 - w, hy0 - 6, w, h);
  }
  if (pal.hat === 'none') {
    // the crown, with a fringe across the brow unless it is cropped close
    ctx.beginPath(); ctx.ellipse(cx - (sideways ? side : 0), hy0 - 5.2, 7, shorn ? 2.2 : 3.9, 0, 0, Math.PI * 2); ctx.fill();
    if (!shorn && facing === 'down') {
      ctx.beginPath(); ctx.moveTo(cx - 4, hy0 - 3); ctx.lineTo(cx - 1, hy0 - 1.2); ctx.lineTo(cx + 2.5, hy0 - 2.8); ctx.lineTo(cx + 1, hy0 - 4); ctx.closePath(); ctx.fill();
    }
  }
}

const CAP = '#6d6250';
const KERCHIEF = '#3f5f86';

function drawHat(ctx: CanvasRenderingContext2D, pal: Palette, facing: Dir, cx: number, hy0: number) {
  const sideways = facing === 'left' || facing === 'right';
  const side = facing === 'left' ? -1 : 1;
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
  if (pal.hat === 'straw') {
    // a broad brim, a red band, a woven crown
    ctx.fillStyle = C.ochre;
    ctx.beginPath(); ctx.ellipse(cx, hy0 - 4, 12, 3.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, hy0 - 7, 6, 5, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = pal.smock === C.madder || pal.smock === C.ochre ? C.madder : pal.smock;
    ctx.fillRect(cx - 6, hy0 - 7.5, 12, 2.2);
    ctx.strokeStyle = 'rgba(43,33,24,0.45)'; ctx.lineWidth = 0.7;
    for (const d of [-3, 0, 3]) line(ctx, cx + d, hy0 - 8, cx + d * 0.6, hy0 - 11);
  } else if (pal.hat === 'cap') {
    // a soft woollen crown pulled forward, a stiff peak and a button on top
    const off = sideways ? side : 0;
    ctx.fillStyle = CAP; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(cx + off, hy0 - 4.5, 7, 5, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(239,227,200,0.35)'; ctx.lineWidth = 0.7;
    for (const d of [-3.5, 0, 3.5]) line(ctx, cx + off + d, hy0 - 5, cx + off + d * 0.7, hy0 - 8.5);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.3; ctx.fillStyle = CAP;
    if (facing === 'down') {
      ctx.beginPath(); ctx.ellipse(cx, hy0 - 4.5, 6.5, 2.6, 0, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (sideways) {
      ctx.beginPath(); ctx.moveTo(cx + side * 4, hy0 - 5.5);
      ctx.quadraticCurveTo(cx + side * 10, hy0 - 5.5, cx + side * 10.5, hy0 - 3.5); ctx.lineTo(cx + side * 4, hy0 - 3.8); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(cx + off, hy0 - 9.4, 1.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (pal.hat === 'kerchief') {
    // a spotted cloth over the crown, knotted at the nape with two loose tails
    ctx.fillStyle = KERCHIEF; ctx.lineWidth = 1.3;
    ctx.beginPath();
    if (facing === 'up') ctx.arc(cx, hy0, 6.4, Math.PI - 0.35, Math.PI * 2 + 0.35);
    else ctx.arc(cx - (sideways ? side * 0.6 : 0), hy0 - 1.2, 6.4, Math.PI + 0.08, Math.PI * 2 - 0.08);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.clip();
    ctx.fillStyle = C.parchment;
    for (const [dx, dy] of [[-3.5, -3], [0, -5.5], [3.5, -3], [-1.5, -2], [2, -2.2], [-4.5, 0.5], [4.5, 0.5]]) {
      ctx.beginPath(); ctx.arc(cx + dx, hy0 + dy, 0.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    if (facing !== 'down') {
      const kx = facing === 'up' ? cx : cx - side * 6.2, ky = facing === 'up' ? hy0 + 4.5 : hy0 - 2;
      const back = facing === 'up' ? 0 : -side;
      ctx.fillStyle = KERCHIEF; ctx.lineWidth = 1.1;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + back * 2 + s * 2.6, ky + 5); ctx.lineTo(kx + back * 3 + s * 0.6, ky + 5.5); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(kx, ky, 1.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
}

/** The farmer panel's portrait: the farmer from the front, the side and behind, side by side. */
export const PORTRAIT_W = 3 * 56;
export const PORTRAIT_H = 64;
const PORTRAIT_SIDES: Dir[] = ['down', 'right', 'up'];
const PORTRAIT_STEP_MS = 520;

/** Paints the portrait into `canvas`, which may be any multiple of PORTRAIT_W × PORTRAIT_H. They
 *  walk on the spot, or stand still for reduced motion. */
export function drawPortrait(canvas: HTMLCanvasElement, look: Look, t: number, calm: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const s = canvas.width / PORTRAIT_W;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(s, 0, 0, s, 0, 0);
  const walk = calm ? 0 : (t / PORTRAIT_STEP_MS) % 1;
  const lead = Math.floor(t / PORTRAIT_STEP_MS) % 2 ? -1 : 1;
  const slot = PORTRAIT_W / PORTRAIT_SIDES.length;
  PORTRAIT_SIDES.forEach((facing, i) => {
    drawPlayer(ctx, i * slot + (slot - TILE) / 2, PORTRAIT_H - TILE, facing, walk, lead, null, t, calm, look);
  });
}

/** A small puff of dust, `q` from 0 (just raised) to 1 (gone). */
export function dust(ctx: CanvasRenderingContext2D, x: number, y: number, q: number, color = C.parchDark) {
  ctx.save();
  ctx.globalAlpha = 0.8 * (1 - q);
  ctx.fillStyle = color; ctx.strokeStyle = C.inkSoft; ctx.lineWidth = 1;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath(); ctx.arc(x + i * (4 + 6 * q), y - 2 * q - (i === 0 ? 2 : 0), 1.5 + 3 * q, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

/** A round speck: a clod, a droplet, a seed, a pinch of fertiliser. */
function speck(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

/** What flies off the tile being worked: clods, water, seed, a lifted crop, ripples. */
export function drawEffects(ctx: CanvasRenderingContext2D, act: Act, p: number, reach: Reach) {
  const tx = act.x * TILE + TILE / 2, ty = act.y * TILE + TILE / 2;
  const seed = act.at;
  switch (act.kind) {
    case 'till': case 'untill': {
      if (p < 0.58) break;
      const q = (p - 0.58) / 0.42;
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (hash(i, seed) - 0.5) * 2.4;
        const v = 12 + hash(i, seed, 1) * 10;
        speck(ctx, tx + Math.cos(a) * v * q, ty + 6 + Math.sin(a) * v * q + 26 * q * q, 2.6 - q,
          act.kind === 'till' ? C.soil : C.grassInk, 1 - q);
      }
      break;
    }
    case 'water': {
      for (let i = 0; i < 10; i++) {
        const q = (p - 0.15 - i * 0.055) / 0.22;
        if (q < 0 || q >= 1) continue;
        const ex = tx + (hash(i, seed) - 0.5) * 16, ey = ty + (hash(i, seed, 1) - 0.5) * 12;
        speck(ctx, lerp(reach.tipX, ex, q), lerp(reach.tipY, ey, q * q), 1.6, C.pond);
      }
      if (p > 0.35) {
        const q = (p - 0.35) / 0.65;
        ctx.save();
        ctx.globalAlpha = 0.6 * (1 - q); ctx.strokeStyle = C.pond; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(tx, ty + 2, 4 + 12 * q, 2 + 5 * q, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'plant': {
      const q = clamp01((p - 0.2) / 0.35);
      if (q < 1) speck(ctx, lerp(reach.hx, tx, q), lerp(reach.hy, ty + 10, q * q), 2.4, '#4a3624');
      else dust(ctx, tx, ty + 12, (p - 0.55) / 0.45, C.soil);
      break;
    }
    case 'harvest': {
      if (!act.crop) break;
      const def = CROPS[act.crop];
      const q = ease(p);
      ctx.save();
      ctx.globalAlpha = p < 0.8 ? 1 : (1 - p) / 0.2;
      ctx.translate(lerp(tx, reach.headX, q), lerp(ty + 12, reach.headY, q) - 22 * Math.sin(q * Math.PI));
      ctx.scale(1 - 0.45 * q, 1 - 0.45 * q);
      drawPlant(ctx, def.family, def.id, def.color, true);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = 1 - p;
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i - 1) * 0.9;
        inkedGlyph(ctx, '✦', tx + Math.cos(a) * (6 + 16 * p), ty + Math.sin(a) * (6 + 16 * p), 10, '#ffd36b', 'center');
      }
      ctx.restore();
      break;
    }
    case 'fertilise': {
      for (let i = 0; i < 10; i++) {
        const q = (p - i * 0.05) / 0.45;
        if (q < 0 || q >= 1) continue;
        const ex = tx + (hash(i, seed) - 0.5) * 22, ey = ty + (hash(i, seed, 1) - 0.5) * 16;
        speck(ctx, lerp(reach.hx, ex, q), lerp(reach.hy, ey, q * q), 1.4, i % 2 ? C.ochre : C.sage, 1 - q * 0.5);
      }
      break;
    }
    case 'refill': {
      ctx.save();
      ctx.strokeStyle = C.pond; ctx.lineWidth = 1.5;
      for (const off of [0, 0.3]) {
        const q = clamp01((p - off) / 0.7);
        if (q <= 0 || q >= 1) continue;
        ctx.globalAlpha = 0.7 * (1 - q);
        ctx.beginPath(); ctx.ellipse(tx, ty, 4 + 14 * q, 2 + 6 * q, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI / 2 + (i - 1.5) * 0.5;
        speck(ctx, tx + Math.cos(a) * 14 * p, ty + Math.sin(a) * 20 * Math.sin(p * Math.PI), 1.5, C.pond, 1 - p);
      }
      break;
    }
    case 'place':
    case 'lift':
      dust(ctx, tx, ty + 12, p);
      break;
  }
}
