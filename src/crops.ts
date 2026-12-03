// The planted field: crops at each stage, the soil beneath them, the plants themselves, and crop icons.
import { CROPS, type Family } from './data';
import { wind } from './ambient';
import { C, TILE, hash, hatch, line } from './pen';
import type { Growing } from './game';

/** A crop out of season sleeps: drawn faded under a bed of straw, with a moon to say it waits. */
export function drawCrop(ctx: CanvasRenderingContext2D, px: number, py: number, g: Growing, t: number, asleep = false, calm = false) {
  const def = CROPS[g.seed.crop];
  const prog = g.ripe ? 1 : g.age / g.target;
  const cx = px + TILE / 2, base = py + TILE - 8;
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
  if (prog === 0) {
    ctx.fillStyle = '#4a3624';
    ctx.beginPath(); ctx.ellipse(cx, base - 2, 5, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    return;
  }
  if (g.seed.edition !== 'none') {
    // a special seed shows as a ring of colour in the earth round its stem
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = EDITION_INK[g.seed.edition]; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(cx, base, 11, 4, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  const s = 0.5 + 0.7 * prog;
  const sway = asleep ? 0 : wind(px, t) * (g.ripe ? 0.09 : 0.06) + (g.ripe ? Math.sin(t / 500 + px) * 0.02 : 0);
  ctx.save();
  if (asleep) ctx.globalAlpha = 0.5;
  ctx.translate(cx, base);
  ctx.rotate(sway);
  ctx.scale(s, s);
  drawPlant(ctx, def.family, def.id, def.color, g.ripe);
  ctx.restore();
  if (asleep) {
    // straw mulch tucked round the stem
    ctx.save();
    ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    for (let k = 0; k < 7; k++) {
      const a = (k / 6 - 0.5) * 2.4, r = 6 + (k % 3) * 2;
      line(ctx, cx + Math.sin(a) * 2, base - 1, cx + Math.sin(a) * r, base + 1 - Math.cos(a) * 3);
    }
    ctx.restore();
  }
  // Ripe crops catch the light now and then, each on its own beat, rather than all wearing a badge.
  if (g.ripe && !asleep) {
    const beat = 2600 + hash(px, py, 7) * 1800;
    const q = calm ? 0.5 : ((t + hash(px, py, 8) * beat) % beat) / 420;
    if (q < 1) {
      const a = Math.sin(q * Math.PI);
      const gx = cx + 7 - hash(px, py, 9) * 14, gy = base - 14 * s - hash(px, py, 10) * 6;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.moveTo(gx, gy - 6 * a); ctx.lineTo(gx + 1.3, gy - 1.3); ctx.lineTo(gx + 6 * a, gy); ctx.lineTo(gx + 1.3, gy + 1.3);
      ctx.lineTo(gx, gy + 6 * a); ctx.lineTo(gx - 1.3, gy + 1.3); ctx.lineTo(gx - 6 * a, gy); ctx.lineTo(gx - 1.3, gy - 1.3);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

/** The faced plot tells everything: its soil's richness, its seed's edition, and a sleeping crop's moon. */
export function drawPlotDetail(ctx: CanvasRenderingContext2D, px: number, py: number, richness: number, g: Growing | null, asleep: boolean) {
  if (richness > 0) inkedGlyph(ctx, richness === 2 ? '★★' : '★', px + 4, py + TILE - 4, 11, richness === 2 ? '#ffd36b' : '#f2f2f2', 'left');
  if (!g) return;
  if (asleep) inkedGlyph(ctx, '☾', px + 8, py + 13, 12, '#dfe6f2', 'center');
  if (g.seed.edition !== 'none') {
    ctx.fillStyle = EDITION_INK[g.seed.edition];
    ctx.beginPath(); ctx.arc(px + TILE - 7, py + 7, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.stroke();
  }
}

const EDITION_INK = { gold: C.ochre, twin: C.indigo, iridium: '#7b4f8f', perennial: C.sage } as const;

/** Which sides of a tilled plot run on into another tilled plot. */
export interface Joins { l: boolean; r: boolean; u: boolean; d: boolean }

/** A plot's soil shape: it reaches across joined sides and rounds only its open corners. */
function soilPath(ctx: CanvasRenderingContext2D, px: number, py: number, n: Joins, over = 0) {
  const x0 = px + (n.l ? -over : 2), x1 = px + TILE - (n.r ? -over : 2);
  const y0 = py + (n.u ? -over : 2), y1 = py + TILE - (n.d ? -over : 2);
  const r = (a: boolean, b: boolean) => (a || b ? 0 : 6);
  ctx.beginPath(); ctx.roundRect(x0, y0, x1 - x0, y1 - y0, [r(n.l, n.u), r(n.r, n.u), r(n.r, n.d), r(n.l, n.d)]);
}

/** Soil richness shows in the earth itself: darker, with flecks of compost worked in. */
const SOIL = ['#8a6a46', '#76573a', '#5f452e'];
const SOIL_WET = ['#5b4330', '#4d3828', '#3f2d20'];

/**
 * A tilled bed. Neighbouring plots join into one bed whose furrows run straight across, ridged
 * (lit on top, shadowed below) with a few clods. Water soaks in as `wet` rises from 0 to 1,
 * darkening the earth and leaving a glint or two.
 */
export function drawSoil(ctx: CanvasRenderingContext2D, px: number, py: number, x: number, y: number, wet: number, rich: number, n: Joins, snowy = false) {
  soilPath(ctx, px, py, n);
  ctx.fillStyle = SOIL[rich]; ctx.fill();
  if (wet > 0) {
    ctx.save(); ctx.globalAlpha *= wet;
    ctx.fillStyle = SOIL_WET[rich]; ctx.fill();
    ctx.restore();
  }
  ctx.save(); ctx.clip();
  ctx.lineWidth = 1.6;
  const x0 = px + (n.l ? 0 : 3), x1 = px + TILE - (n.r ? 0 : 3);
  for (let k = 0; k < 4; k++) {
    // a furrow's line belongs to its row, so it runs on unbroken from plot to plot
    const ry = py + 9 + k * 8 + (hash(0, y, k + 80) - 0.5) * 1.5;
    ctx.strokeStyle = wet > 0.5 ? 'rgba(150,120,90,0.3)' : 'rgba(180,140,100,0.38)';
    line(ctx, x0, ry - 1, x1, ry - 1);
    ctx.strokeStyle = 'rgba(30,20,12,0.5)';
    line(ctx, x0, ry + 1.5, x1, ry + 1.5);
  }
  ctx.fillStyle = 'rgba(30,20,12,0.45)';
  for (let k = 0; k < 3; k++) {
    ctx.beginPath(); ctx.ellipse(px + 6 + hash(x, y, k + 90) * 28, py + 6 + hash(x, y, k + 93) * 28, 1.8, 1.2, 0, 0, Math.PI * 2); ctx.fill();
  }
  // compost worked into rich soil: pale flecks of straw and leaf
  for (let k = 0; k < rich * 4; k++) {
    ctx.fillStyle = k % 2 ? 'rgba(214,180,100,0.55)' : 'rgba(120,140,70,0.5)';
    ctx.fillRect(px + 4 + hash(x, y, k + 110) * 30, py + 5 + hash(x, y, k + 120) * 30, 2.2, 1.2);
  }
  if (snowy) {
    // snow settles along the ridges and in a few soft drifts
    ctx.strokeStyle = 'rgba(244,246,250,0.75)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const ry = py + 8 + k * 8 + (hash(0, y, k + 80) - 0.5) * 1.5;
      for (let sx = px; sx < px + TILE; sx += 8) {
        const a = hash(sx, ry, 181);
        if (a < 0.4) continue;
        line(ctx, Math.max(x0, sx + 1), ry, Math.min(x1, sx + 2 + a * 6), ry);
      }
    }
    ctx.fillStyle = 'rgba(244,246,250,0.7)';
    for (let k = 0; k < 2; k++) {
      ctx.beginPath(); ctx.ellipse(px + hash(x, y, k + 130) * 40, py + hash(x, y, k + 135) * 40, 9, 4, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (wet > 0.5 && !snowy) {
    ctx.fillStyle = `rgba(226,236,245,${0.5 * wet})`;
    for (let k = 0; k < 2; k++) ctx.fillRect(px + 6 + hash(x, y, k + 96) * 26, py + 8 + hash(x, y, k + 98) * 24, 3, 1);
  }
  ctx.restore();
}

/** The bed's inked rim, only along its open sides, so joined plots read as one bed. */
export function drawSoilEdge(ctx: CanvasRenderingContext2D, px: number, py: number, n: Joins) {
  ctx.save();
  ctx.beginPath(); ctx.rect(px - (n.l ? 0 : 2), py - (n.u ? 0 : 2), TILE + (n.l ? 0 : 2) + (n.r ? 0 : 2), TILE + (n.u ? 0 : 2) + (n.d ? 0 : 2));
  ctx.clip();
  soilPath(ctx, px, py, n, 3);
  ctx.strokeStyle = 'rgba(43,33,24,0.75)'; ctx.lineWidth = 1.2; ctx.stroke();
  // the bed's lip catches the light along its top
  if (!n.u) {
    ctx.strokeStyle = 'rgba(200,165,120,0.45)'; ctx.lineWidth = 1;
    line(ctx, px + (n.l ? 0 : 7), py + 3.5, px + TILE - (n.r ? 0 : 7), py + 3.5);
  }
  ctx.restore();
}

/** A small glyph with an ink outline, legible over any soil, grass or crop. */
export function inkedGlyph(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, fill: string, align: CanvasTextAlign) {
  ctx.font = `${size}px serif`; ctx.textAlign = align;
  ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = C.ink;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, ang: number, fill: string) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.4, -len * 0.35, len, 0);
  ctx.quadraticCurveTo(len * 0.4, len * 0.35, 0, 0);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

export function drawPlant(ctx: CanvasRenderingContext2D, fam: Family, id: string, color: string, ripe: boolean) {
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
  const green = '#6f8a4a';
  switch (fam) {
    case 'Root': {
      leaf(ctx, 0, -6, 16, -Math.PI / 2 - 0.5, green);
      leaf(ctx, 0, -6, 18, -Math.PI / 2, green);
      leaf(ctx, 0, -6, 16, -Math.PI / 2 + 0.5, green);
      if (ripe && id === 'garlic') {
        // a papery bulb drawn to a point, its cloves marked
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.moveTo(0, -12);
        ctx.bezierCurveTo(4, -8, 9, -5, 7, 0); ctx.quadraticCurveTo(0, 4, -7, 0); ctx.bezierCurveTo(-9, -5, -4, -8, 0, -12);
        ctx.fill(); ctx.stroke();
        ctx.lineWidth = 0.8; line(ctx, -2.5, -7, -3, 0); line(ctx, 2.5, -7, 3, 0); ctx.lineWidth = 1.5;
      } else if (ripe) {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.ellipse(0, -2, id === 'potato' ? 9 : 7, id === 'beet' ? 7 : 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        hatch(ctx, -2, -6, 8, 8, 3, 'rgba(43,33,24,0.35)');
        if (id === 'beet') line(ctx, 0, 5, 1, 9); // the tap root
      }
      break;
    }
    case 'Greens': {
      if (id === 'leek') {
        // a pale shank, then a fan of flat blue-green leaves
        ctx.fillStyle = ripe ? '#f0ead2' : '#cfd8a8';
        ctx.beginPath(); ctx.roundRect(-3, -14, 6, 14, 2); ctx.fill(); ctx.stroke();
        const blade = ripe ? '#5f8a6a' : green;
        leaf(ctx, 0, -13, 16, -Math.PI / 2 - 0.45, blade);
        leaf(ctx, 0, -13, 19, -Math.PI / 2 + 0.05, blade);
        leaf(ctx, 0, -13, 15, -Math.PI / 2 + 0.55, blade);
        break;
      }
      const fill = ripe ? color : green;
      for (let i = 0; i < 5; i++) leaf(ctx, 0, -4, 15, -Math.PI + (i * Math.PI) / 4, fill);
      if (ripe) {
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, -8, id === 'cabbage' ? 10 : 7, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -8, 4, Math.PI, Math.PI * 2); ctx.stroke();
      }
      break;
    }
    case 'Fruit': {
      line(ctx, 0, 0, 0, -18);
      leaf(ctx, 0, -10, 14, -Math.PI + 0.3, green);
      leaf(ctx, 0, -14, 14, -0.3, green);
      if (ripe && (id === 'pumpkin' || id === 'melon')) {
        // a big fruit lying on the ground: a ribbed pumpkin with its stalk, or a striped melon
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.ellipse(0, -6, 12, id === 'pumpkin' ? 8.5 : 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.save(); ctx.clip();
        ctx.lineWidth = 1; ctx.strokeStyle = id === 'pumpkin' ? 'rgba(43,33,24,0.55)' : '#5f7d3f';
        for (const dx of [-6, 0, 6]) { ctx.beginPath(); ctx.ellipse(dx, -6, 3, 9, 0, 0, Math.PI * 2); ctx.stroke(); }
        ctx.restore();
        ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
        if (id === 'pumpkin') { ctx.fillStyle = '#6b5a2e'; ctx.fillRect(-1.5, -18, 3, 5); ctx.strokeRect(-1.5, -18, 3, 5); }
      } else if (ripe) {
        ctx.fillStyle = color;
        const pts = id === 'squash' ? [[0, -4, 9]] : [[-7, -6, 5], [6, -9, 5], [-1, -18, 4.5]];
        for (const [x, y, r] of pts) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      }
      break;
    }
    case 'Field': {
      ctx.lineWidth = 2; line(ctx, 0, 0, 0, -28); ctx.lineWidth = 1.5;
      leaf(ctx, 0, -8, 14, -Math.PI + 0.6, green);
      leaf(ctx, 0, -14, 14, -0.6, green);
      leaf(ctx, 0, -20, 12, -Math.PI + 0.7, green);
      if (ripe) {
        ctx.fillStyle = color;
        if (id === 'corn') { ctx.beginPath(); ctx.ellipse(5, -20, 4, 9, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        else if (id === 'sunflower') {
          // a broad head of petals round a dark seed disc, nodding a little
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            ctx.beginPath(); ctx.ellipse(Math.cos(a) * 7, -30 + Math.sin(a) * 7, 4, 2, a, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
          ctx.fillStyle = '#5a3a1e';
          ctx.beginPath(); ctx.arc(0, -30, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        } else if (id === 'rye') {
          // three bearded ears at the top
          for (const [x, a] of [[-4, -0.35], [0, 0], [4, 0.35]]) {
            ctx.save(); ctx.translate(x, -28); ctx.rotate(a);
            ctx.beginPath(); ctx.ellipse(0, -5, 2.2, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.lineWidth = 0.7; line(ctx, 0, -11, 0, -16); ctx.lineWidth = 1.5;
            ctx.restore();
          }
        } else for (const [x, y] of [[-6, -12], [6, -18], [-5, -24]]) {
          ctx.beginPath(); ctx.ellipse(x, y, 2.5, 6, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }
      break;
    }
  }
}
