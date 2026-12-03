// Inside the farmhouse: one room, drawn in the same woodcut hand as the farm. The room is a still
// plate (walls, floor, hearth, bed, table) and a live layer over it: the fire, the window's sky,
// the keepsakes and rosettes earned so far, and the light of the hour. Everything paints in the house screen's own coordinates.
import { ROOM, type Fair } from './game';
import { CROPS, KEEPSAKES, type KeepsakeId } from './data';
import { drawFixture } from './fixtures';
import { C, INK, TILE, hash, hatch, line } from './pen';
import { gradeAt, lampsAt } from './light';

type Ctx = CanvasRenderingContext2D;

const T = TILE;
const VOID = '#1d1813';
const PLASTER = '#ead9b2', BEAM = '#5a3e28', STONE = '#b3a68c', PLANK = '#b88c5c';
/** The floor, the back wall's face, and the walls' outer edge, in pixels. */
const F = { x0: ROOM.floor.x0 * T, x1: (ROOM.floor.x1 + 1) * T, y0: ROOM.floor.y0 * T, y1: (ROOM.floor.y1 + 1) * T };
const WALL_TOP = (ROOM.y0) * T;
const OUT = { x0: ROOM.x0 * T, x1: (ROOM.x1 + 1) * T, y1: (ROOM.y1 + 1) * T };
/** The walls are drawn a little in from their tiles' outer edge: this is the room as drawn, walls and all. */
const BOX = { x0: OUT.x0 + 18, x1: OUT.x1 - 18, y0: WALL_TOP - 8, y1: F.y1 + 14 };
const HEARTH = { x: ROOM.hearth.x * T, open: { x0: ROOM.hearth.x * T + 14, x1: ROOM.hearth.x * T + 66, y0: F.y0 - 40, y1: F.y0 } };
const WIN = { x0: ROOM.window.x * T + 6, x1: ROOM.window.x * T + 34, y0: F.y0 - 70, y1: F.y0 - 22 };
/** The rosette board: two across, four down, the newest at the top left. */
const BOARD = { x0: ROOM.rosettes.x * T + 2, x1: ROOM.rosettes.x * T + 38, y0: F.y0 - 108, y1: F.y0 - 14 };
const ROSETTE_ROWS = 4;
/** Two shelves of three keepsakes each, every keepsake in its own place. */
const SHELF = { x0: ROOM.shelf.x * T + 4, x1: (ROOM.shelf.x + 2) * T - 4, boards: [F.y0 - 72, F.y0 - 24] };
const KEEPSAKE_SCALE = 0.6;
const CANDLE = { x: ROOM.table.x * T + 52, y: ROOM.table.y * T + 8 };

const plates = new Map<number, HTMLCanvasElement>();
/** The room's still plate, painted once for each scale it is shown at. */
function plate(scale: number): HTMLCanvasElement {
  let c = plates.get(scale);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = 20 * T * scale; c.height = 13 * T * scale;
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  paintRoom(ctx);
  plates.clear();
  plates.set(scale, c);
  return c;
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, lw = 1.5) {
  ctx.fillStyle = fill; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.strokeRect(x, y, w, h);
}
function shadow(ctx: Ctx, x: number, y: number, rx: number, ry: number, a = 0.22) {
  ctx.fillStyle = `rgba(40,28,18,${a})`;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

function paintRoom(ctx: Ctx) {
  ctx.fillStyle = VOID; ctx.fillRect(0, 0, 20 * T, 13 * T);
  floor(ctx);
  backWall(ctx);
  sideAndFrontWalls(ctx);
  rug(ctx);
  hearth(ctx);
  windowFrame(ctx);
  rosetteBoard(ctx);
  shelves(ctx);
  pegs(ctx);
  armchair(ctx);
  bed(ctx);
  table(ctx);
}

/** Wide boards running across the room, their joins staggered, worn paler down the middle. */
function floor(ctx: Ctx) {
  ctx.fillStyle = PLANK; ctx.fillRect(F.x0, F.y0, F.x1 - F.x0, F.y1 - F.y0);
  const wear = ctx.createRadialGradient((F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2 + 20, 10, (F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2, 200);
  wear.addColorStop(0, 'rgba(236,206,160,0.35)'); wear.addColorStop(1, 'rgba(236,206,160,0)');
  ctx.fillStyle = wear; ctx.fillRect(F.x0, F.y0, F.x1 - F.x0, F.y1 - F.y0);
  ctx.strokeStyle = 'rgba(60,38,20,0.55)'; ctx.lineWidth = 1;
  for (let y = F.y0, row = 0; y < F.y1; y += 13, row++) {
    line(ctx, F.x0, y, F.x1, y);
    for (let x = F.x0 + 20 + hash(row, 3) * 70; x < F.x1; x += 70 + hash(row, x) * 50) line(ctx, x, y, x, Math.min(F.y1, y + 13));
    // a knot here and there
    if (hash(row, 9) < 0.3) {
      const kx = F.x0 + 10 + hash(row, 11) * (F.x1 - F.x0 - 20);
      ctx.beginPath(); ctx.ellipse(kx, y + 6.5, 3, 1.6, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
}

/** The back wall's face: plaster between the timbers, a beam along the top, a skirting board. */
function backWall(ctx: Ctx) {
  const y0 = WALL_TOP, y1 = F.y0;
  rect(ctx, F.x0, y0, F.x1 - F.x0, y1 - y0, PLASTER, 2);
  ctx.fillStyle = 'rgba(160,130,90,0.12)';
  for (let i = 0; i < 40; i++) ctx.fillRect(F.x0 + hash(i, 1) * (F.x1 - F.x0), y0 + hash(i, 2) * (y1 - y0), 3, 1.5);
  ctx.fillStyle = BEAM;
  for (const x of [F.x0 + 240, F.x1 - 4]) { ctx.fillRect(x - 2, y0, 6, y1 - y0); ctx.lineWidth = 1; ctx.strokeRect(x - 2, y0, 6, y1 - y0); }
  rect(ctx, F.x0, y0, F.x1 - F.x0, 9, BEAM, 1.2);
  rect(ctx, F.x0, y1 - 6, F.x1 - F.x0, 6, '#7a5636', 1);
  // the floor meets the wall in shadow
  const g = ctx.createLinearGradient(0, y1, 0, y1 + 14);
  g.addColorStop(0, 'rgba(40,28,18,0.3)'); g.addColorStop(1, 'rgba(40,28,18,0)');
  ctx.fillStyle = g; ctx.fillRect(F.x0, y1, F.x1 - F.x0, 14);
}

/** The side and front walls, seen from above: thick, with a timber cap; the doorway is a gap. */
function sideAndFrontWalls(ctx: Ctx) {
  const cap = (x: number, y: number, w: number, h: number) => {
    rect(ctx, x, y, w, h, '#cdbb94', 1.8);
    hatch(ctx, x + 2, y + 2, w - 4, h - 4, 7, 'rgba(90,62,40,0.25)');
  };
  cap(BOX.x0, BOX.y0, F.x0 - BOX.x0, BOX.y1 - BOX.y0);
  cap(F.x1, BOX.y0, BOX.x1 - F.x1, BOX.y1 - BOX.y0);
  rect(ctx, BOX.x0, BOX.y0, BOX.x1 - BOX.x0, 8, BEAM, 1.5);
  const dx = ROOM.doorway.x * T, fy = F.y1;
  cap(BOX.x0, fy, dx - BOX.x0, BOX.y1 - fy);
  cap(dx + T, fy, BOX.x1 - dx - T, BOX.y1 - fy);
  // the threshold: a worn stone step and a mat inside it
  rect(ctx, dx, fy, T, 14, STONE, 1.2);
  ctx.fillStyle = 'rgba(255,240,210,0.25)'; ctx.fillRect(dx + 3, fy + 3, T - 6, 3);
  rect(ctx, dx + 4, fy - 15, T - 8, 13, '#9a7b4c', 1);
  ctx.strokeStyle = 'rgba(60,38,20,0.5)'; ctx.lineWidth = 0.8;
  for (let x = dx + 7; x < dx + T - 6; x += 3) line(ctx, x, fy - 13, x, fy - 4);
  // daylight comes in at the open door
  const g = ctx.createLinearGradient(0, fy + 14, 0, fy - 30);
  g.addColorStop(0, 'rgba(255,238,200,0.4)'); g.addColorStop(1, 'rgba(255,238,200,0)');
  ctx.fillStyle = g; ctx.fillRect(dx + 2, fy - 30, T - 4, 44);
}

/** A round rag rug before the hearth, in rings of madder, ochre and indigo. */
function rug(ctx: Ctx) {
  const x = HEARTH.x + 52, y = F.y0 + 62;
  shadow(ctx, x + 2, y + 3, 60, 20, 0.15);
  const rings = ['#9c3b2a', '#c08a2e', '#efe3c8', '#34466b', '#c08a2e', '#9c3b2a'];
  rings.forEach((col, i) => {
    const k = 1 - i / rings.length;
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, 58 * k, 20 * k, 0, 0, Math.PI * 2); ctx.fill();
  });
  ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.ellipse(x, y, 58, 20, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(43,33,24,0.3)'; ctx.lineWidth = 0.6;
  for (let i = 1; i < rings.length; i++) {
    const k = 1 - i / rings.length;
    ctx.beginPath(); ctx.ellipse(x, y, 58 * k, 20 * k, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

/** A stone chimney breast with an arched fireplace, a hearthstone, fire-irons and a kettle. */
function hearth(ctx: Ctx) {
  const x0 = HEARTH.x + 2, x1 = HEARTH.x + 2 * T - 2, o = HEARTH.open;
  rect(ctx, x0, WALL_TOP + 9, x1 - x0, F.y0 - WALL_TOP - 9, STONE, 2);
  ctx.strokeStyle = 'rgba(43,33,24,0.45)'; ctx.lineWidth = 0.8;
  for (let y = WALL_TOP + 9, k = 0; y < F.y0; y += 10, k++) {
    line(ctx, x0, y, x1, y);
    for (let x = x0 + (k % 2) * 9; x < x1; x += 18) line(ctx, x, y, x, y + 10);
  }
  // the opening, dark inside, under an arch
  ctx.fillStyle = '#1e1712'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(o.x0, o.y1); ctx.lineTo(o.x0, o.y0 + 14);
  ctx.quadraticCurveTo((o.x0 + o.x1) / 2, o.y0 - 8, o.x1, o.y0 + 14); ctx.lineTo(o.x1, o.y1); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // mantel shelf, with a candlestick and a jug
  rect(ctx, x0 - 4, o.y0 - 8, x1 - x0 + 8, 6, BEAM, 1.2);
  rect(ctx, x0 + 6, o.y0 - 20, 6, 12, '#d9cdb0', 0.8);
  rect(ctx, x1 - 16, o.y0 - 22, 10, 14, '#7d8f5a', 0.8);
  // the hearthstone on the floor
  rect(ctx, x0 - 2, F.y0, x1 - x0 + 4, 16, '#a39678', 1.5);
  // logs on fire-dogs
  ctx.fillStyle = '#6b4a2e'; ctx.strokeStyle = INK; ctx.lineWidth = 1;
  for (const [lx, ly] of [[o.x0 + 8, o.y1 - 8], [o.x0 + 18, o.y1 - 12]] as const) {
    ctx.beginPath(); ctx.ellipse(lx + 13, ly + 3, 15, 3.5, -0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // poker and brush leaning by it
  ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
  line(ctx, x1 + 6, F.y0 + 10, x1 + 2, o.y0 + 16);
  ctx.fillStyle = '#c08a2e'; ctx.fillRect(x1 + 3, F.y0 + 2, 6, 9); ctx.strokeRect(x1 + 3, F.y0 + 2, 6, 9);
}

/** The window's frame, curtains and sill. Its glass is painted live, with the hour's sky. */
function windowFrame(ctx: Ctx) {
  const w = WIN;
  ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.strokeRect(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0);
  // curtains gathered back each side
  ctx.fillStyle = '#9c3b2a';
  for (const [x, d] of [[w.x0 - 10, 1], [w.x1 + 10, -1]] as const) {
    ctx.beginPath(); ctx.moveTo(x, w.y0 - 6); ctx.lineTo(x + d * 16, w.y0 - 6);
    ctx.quadraticCurveTo(x + d * 4, w.y0 + 20, x + d * 6, w.y1 + 6); ctx.lineTo(x, w.y1 + 6); ctx.closePath();
    ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(43,33,24,0.4)'; ctx.lineWidth = 0.7;
    line(ctx, x + d * 4, w.y0 - 4, x + d * 3, w.y1 + 4); line(ctx, x + d * 8, w.y0 - 4, x + d * 5, w.y1 + 4);
    ctx.strokeStyle = INK;
  }
  rect(ctx, w.x0 - 14, w.y0 - 9, w.x1 - w.x0 + 28, 5, BEAM, 1);
  rect(ctx, w.x0 - 6, w.y1, w.x1 - w.x0 + 12, 6, '#7a5636', 1.2);
  // a pot of geraniums on the sill
  rect(ctx, w.x1 - 18, w.y1 - 9, 10, 9, '#b0603a', 0.9);
  for (const [dx, dy, col] of [[-2, -12, '#5f7446'], [3, -14, '#5f7446'], [-1, -15, '#d36b4a'], [4, -17, '#d36b4a']] as const) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(w.x1 - 13 + dx, w.y1 + dy, 3, 0, Math.PI * 2); ctx.fill();
  }
}

/** A board covered in green baize, in a frame, for the fair rosettes. */
function rosetteBoard(ctx: Ctx) {
  const b = BOARD;
  rect(ctx, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, '#6b4a2e', 1.8);
  rect(ctx, b.x0 + 3, b.y0 + 3, b.x1 - b.x0 - 6, b.y1 - b.y0 - 6, '#5f7446', 1);
  hatch(ctx, b.x0 + 3, b.y0 + 3, b.x1 - b.x0 - 6, b.y1 - b.y0 - 6, 4, 'rgba(30,40,20,0.18)');
  ctx.fillStyle = INK; ctx.fillRect((b.x0 + b.x1) / 2 - 1, b.y0 - 6, 2, 6); // its nail
}

/** Three plain shelves on brackets. The keepsakes stand on them, drawn live. */
function shelves(ctx: Ctx) {
  for (const y of SHELF.boards) {
    rect(ctx, SHELF.x0, y, SHELF.x1 - SHELF.x0, 4, '#7a5636', 1.1);
    ctx.fillStyle = 'rgba(40,28,18,0.18)'; ctx.fillRect(SHELF.x0 + 1, y + 4, SHELF.x1 - SHELF.x0 - 2, 3);
    // a bracket under each end
    ctx.fillStyle = '#6b4a2e'; ctx.strokeStyle = INK; ctx.lineWidth = 0.9;
    for (const x of [SHELF.x0 + 3, SHELF.x1 - 3]) {
      ctx.beginPath(); ctx.moveTo(x - 2, y + 4); ctx.lineTo(x + 2, y + 4); ctx.lineTo(x, y + 11); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
}

/** Pegs above the bed with a coat and a spare straw hat on them. */
function pegs(ctx: Ctx) {
  const x = ROOM.bed.x * T + 18, y = F.y0 - 96;
  rect(ctx, x, y, 44, 5, BEAM, 1);
  ctx.fillStyle = '#7a8a5c'; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(x + 8, y + 4); ctx.lineTo(x + 2, y + 40); ctx.lineTo(x + 20, y + 42); ctx.lineTo(x + 14, y + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c9a66b';
  ctx.beginPath(); ctx.ellipse(x + 32, y + 9, 12, 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(x + 32, y + 4, 6.5, 6, 0, Math.PI, 0); ctx.fill(); ctx.stroke();
  ctx.fillStyle = C.madder; ctx.fillRect(x + 25.5, y + 3, 13, 2);
}

/** A high-backed armchair, turned to the fire. */
function armchair(ctx: Ctx) {
  const x = ROOM.chair.x * T, y = ROOM.chair.y * T;
  shadow(ctx, x + 22, y + 36, 16, 4);
  rect(ctx, x + 22, y - 10, 11, 42, '#6f8350', 1.5); // the back, against the right
  rect(ctx, x + 6, y + 10, 22, 20, '#7d9460', 1.5);  // the seat
  rect(ctx, x + 6, y + 4, 24, 7, '#5f7446', 1.2);    // arms
  rect(ctx, x + 6, y + 28, 24, 7, '#5f7446', 1.2);
  ctx.fillStyle = '#efe3c8'; ctx.fillRect(x + 23, y - 6, 9, 9); ctx.strokeRect(x + 23, y - 6, 9, 9); // an antimacassar
}

/** A wooden bed under a patchwork quilt, its headboard against the wall. */
function bed(ctx: Ctx) {
  const x0 = ROOM.bed.x * T + 3, x1 = (ROOM.bed.x + 2) * T - 3, y0 = ROOM.bed.y * T, y1 = (ROOM.bed.y + 2) * T - 4;
  shadow(ctx, (x0 + x1) / 2 + 4, y1 + 2, (x1 - x0) / 2, 5);
  rect(ctx, x0, y0 - 26, x1 - x0, 30, '#6b4a2e', 2); // headboard
  ctx.strokeStyle = 'rgba(20,14,8,0.5)'; ctx.lineWidth = 0.8;
  for (let x = x0 + 12; x < x1; x += 12) line(ctx, x, y0 - 22, x, y0 + 2);
  rect(ctx, x0 + 2, y0, x1 - x0 - 4, y1 - y0, '#efe3c8', 1.5); // sheet
  for (const px of [x0 + 7, (x0 + x1) / 2 + 2]) { // pillows
    ctx.fillStyle = '#fbf6ea'; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(px, y0 + 4, (x1 - x0) / 2 - 11, 14, 5); ctx.fill(); ctx.stroke();
  }
  // the quilt, in squares, turned down at the top
  const qy = y0 + 24, cols = 6, rows = 3, cw = (x1 - x0 - 4) / cols, ch = (y1 - qy) / rows;
  const cloth = ['#9c3b2a', '#c08a2e', '#34466b', '#7d8f5a', '#e9a6a0', '#efe3c8'];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    ctx.fillStyle = cloth[Math.floor(hash(c, r, 5) * cloth.length)];
    ctx.fillRect(x0 + 2 + c * cw, qy + r * ch, cw, ch);
  }
  ctx.strokeStyle = 'rgba(43,33,24,0.45)'; ctx.lineWidth = 0.7;
  for (let c = 1; c < cols; c++) line(ctx, x0 + 2 + c * cw, qy, x0 + 2 + c * cw, y1);
  for (let r = 1; r < rows; r++) line(ctx, x0 + 2, qy + r * ch, x1 - 2, qy + r * ch);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.strokeRect(x0 + 2, qy, x1 - x0 - 4, y1 - qy);
  rect(ctx, x0 + 2, qy - 4, x1 - x0 - 4, 6, '#fbf6ea', 1);
  rect(ctx, x0, y1, x1 - x0, 5, '#6b4a2e', 1.5); // footboard
}

/** A plain table with a chair at each end; a loaf, a jug and a candle on it. */
function table(ctx: Ctx) {
  const x0 = ROOM.table.x * T + 2, x1 = (ROOM.table.x + 2) * T - 2, y0 = ROOM.table.y * T + 6, y1 = (ROOM.table.y + 1) * T - 4;
  for (const [cx, d] of [[x0 - 34, 1], [x1 + 6, -1]] as const) {
    shadow(ctx, cx + 14, y1 + 2, 12, 3.5);
    rect(ctx, cx + 4, y0 + 6, 22, 22, '#8a6440', 1.4);
    rect(ctx, d > 0 ? cx + 2 : cx + 22, y0 - 8, 6, 36, '#6b4a2e', 1.4); // the back, away from the table
  }
  shadow(ctx, (x0 + x1) / 2 + 4, y1 + 3, (x1 - x0) / 2 + 2, 5);
  rect(ctx, x0 + 4, y1 - 4, 5, 8, '#6b4a2e', 1); rect(ctx, x1 - 9, y1 - 4, 5, 8, '#6b4a2e', 1);
  rect(ctx, x0, y0, x1 - x0, y1 - y0, '#a0764a', 2);
  ctx.strokeStyle = 'rgba(60,38,20,0.5)'; ctx.lineWidth = 0.8;
  line(ctx, x0, y0 + 10, x1, y0 + 10); line(ctx, x0, y0 + 20, x1, y0 + 20);
  // a cloth runner, a loaf on a board, a jug
  ctx.fillStyle = 'rgba(239,227,200,0.85)'; ctx.fillRect(x0 + 18, y0 + 1, 30, y1 - y0 - 2);
  rect(ctx, x0 + 8, y0 + 8, 20, 12, '#c9a66b', 0.8);
  ctx.fillStyle = '#c08a2e'; ctx.strokeStyle = INK; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(x0 + 18, y0 + 13, 8, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  line(ctx, x0 + 14, y0 + 10, x0 + 16, y0 + 16); line(ctx, x0 + 19, y0 + 9, x0 + 21, y0 + 16);
  rect(ctx, x0 + 34, y0 + 4, 9, 12, '#34466b', 1);
  // the candle in its holder
  ctx.fillStyle = '#c08a2e'; ctx.beginPath(); ctx.ellipse(CANDLE.x, CANDLE.y + 8, 6, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  rect(ctx, CANDLE.x - 2, CANDLE.y - 2, 4, 10, '#fbf6ea', 0.8);
}

/** What the live layer needs: the hour, the weather, the time, and whether to keep still. */
export interface RoomScene {
  day: number; sky?: string; t: number; calm: boolean; season: number;
  keepsakes: readonly KeepsakeId[]; fairs: readonly Fair[];
}

/** The room's still plate. */
export function drawRoom(ctx: Ctx, scale: number) {
  ctx.drawImage(plate(scale), 0, 0, 20 * T, 13 * T);
}

/** Before the farmer: the sky in the window, the fire, and daylight on the floor. */
export function drawRoomLive(ctx: Ctx, s: RoomScene) {
  const night = lampsAt(s.day);
  // the window's glass: the hour's sky
  const w = WIN;
  const { rgb } = gradeAt(s.day);
  const sky = s.sky === 'showers' ? [170, 180, 190] : s.sky === 'snow' ? [220, 226, 232] : [176, 206, 232];
  const glass = sky.map((v, i) => Math.round(v * rgb[i] / 255 * (1 - night * 0.55)));
  ctx.fillStyle = `rgb(${glass[0]},${glass[1]},${glass[2]})`;
  ctx.fillRect(w.x0 + 1, w.y0 + 1, w.x1 - w.x0 - 2, w.y1 - w.y0 - 2);
  // a far hedge line, or stars at night, or rain on the glass
  ctx.fillStyle = `rgba(80,100,60,${0.6 * (1 - night)})`;
  ctx.fillRect(w.x0 + 1, w.y1 - 10, w.x1 - w.x0 - 2, 9);
  if (night > 0.3 && !s.sky) {
    ctx.fillStyle = `rgba(255,250,220,${night})`;
    for (let i = 0; i < 6; i++) ctx.fillRect(w.x0 + 3 + hash(i, 1) * (w.x1 - w.x0 - 6), w.y0 + 3 + hash(i, 2) * (w.y1 - w.y0) * 0.6, 1.5, 1.5);
  }
  if (s.sky === 'showers' || s.sky === 'snow') {
    ctx.strokeStyle = s.sky === 'snow' ? 'rgba(255,255,255,0.9)' : 'rgba(230,236,245,0.7)'; ctx.lineWidth = 1;
    const fall = s.calm ? 0 : s.t / (s.sky === 'snow' ? 60 : 12);
    ctx.save(); ctx.beginPath(); ctx.rect(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0); ctx.clip();
    for (let i = 0; i < 9; i++) {
      const hh = w.y1 - w.y0, x = w.x0 + hash(i, 4) * (w.x1 - w.x0), y = w.y0 + ((hash(i, 5) * hh + fall) % hh);
      if (s.sky === 'snow') ctx.strokeRect(x, y, 1, 1); else line(ctx, x, y, x - 2, y + 6);
    }
    ctx.restore();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
  line(ctx, (w.x0 + w.x1) / 2, w.y0, (w.x0 + w.x1) / 2, w.y1); line(ctx, w.x0, (w.y0 + w.y1) / 2, w.x1, (w.y0 + w.y1) / 2);
  ctx.lineWidth = 2.4; ctx.strokeRect(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0);
  // daylight falls through the window onto the floor
  const day = (1 - night) * (s.sky ? 0.5 : 1);
  if (day > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(255,236,190,${0.22 * day})`;
    ctx.beginPath();
    ctx.moveTo(w.x0, F.y0); ctx.lineTo(w.x1, F.y0); ctx.lineTo(w.x1 + 30, F.y0 + 110); ctx.lineTo(w.x0 + 10, F.y0 + 110); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  fire(ctx, s);
  keepsakes(ctx, s);
  rosettes(ctx, s.fairs);
}

/** Each keepsake earned, in miniature, in its own place on the shelves. */
function keepsakes(ctx: Ctx, s: RoomScene) {
  const k = KEEPSAKE_SCALE, slot = (SHELF.x1 - SHELF.x0) / 3;
  KEEPSAKES.forEach((id, i) => {
    if (!s.keepsakes.includes(id)) return;
    const cx = SHELF.x0 + slot * (i % 3 + 0.5), base = SHELF.boards[Math.floor(i / 3)];
    ctx.save();
    ctx.translate(cx - k * T / 2, base - k * (T - 4));
    ctx.scale(k, k);
    drawFixture(ctx, id, 0, 0, { season: s.season, t: s.t, calm: true, day: 0 });
    ctx.restore();
  });
}

/** The ribbon on a rosette tells the best in show's quality; its middle is the crop's colour. */
const RIBBON = ['#34466b', '#9aa6b8', '#c08a2e', '#7a5a9c'];
/** A rosette for each fair: the newest eight, newest first. */
function rosettes(ctx: Ctx, fairs: readonly Fair[]) {
  const shown = fairs.slice(-2 * ROSETTE_ROWS).reverse();
  const b = BOARD;
  shown.forEach((f, i) => {
    const x = i % 2 ? b.x1 - 10 : b.x0 + 10, y = b.y0 + 14 + Math.floor(i / 2) * ((b.y1 - b.y0 - 22) / (ROSETTE_ROWS - 1) - 2);
    const ribbon = f.best ? RIBBON[f.best.quality] : C.madder;
    // two tails, notched
    ctx.fillStyle = ribbon; ctx.strokeStyle = INK; ctx.lineWidth = 0.8;
    for (const d of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(x + d * 1, y); ctx.lineTo(x + d * 5, y + 13); ctx.lineTo(x + d * 3, y + 11); ctx.lineTo(x + d * 1.5, y + 13.5); ctx.lineTo(x - d * 1.5, y + 2); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    // the pleated ring
    ctx.beginPath();
    for (let a = 0; a <= 24; a++) {
      const r = a % 2 ? 6.5 : 7.5, th = (a / 24) * Math.PI * 2;
      ctx.lineTo(x + Math.cos(th) * r, y + Math.sin(th) * r);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = f.best ? CROPS[f.best.crop].color : '#efe3c8';
    ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  });
}

/** Flames in the fireplace, licking up from the logs. */
function fire(ctx: Ctx, s: RoomScene) {
  const o = HEARTH.open, cx = (o.x0 + o.x1) / 2, base = o.y1 - 10;
  const glow = ctx.createRadialGradient(cx, base, 2, cx, base, 26);
  glow.addColorStop(0, 'rgba(255,200,90,0.9)'); glow.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = glow; ctx.fillRect(o.x0, o.y0, o.x1 - o.x0, o.y1 - o.y0);
  for (let i = 0; i < 5; i++) {
    const flick = s.calm ? 0.5 : 0.5 + 0.5 * Math.sin(s.t / (90 + i * 17) + i * 2.1);
    const fx = cx - 14 + i * 7, h = 12 + 10 * flick * (i % 2 ? 0.8 : 1.1);
    ctx.fillStyle = i % 2 ? '#ffd36b' : '#f08a3a';
    ctx.beginPath(); ctx.moveTo(fx - 5, base); ctx.quadraticCurveTo(fx - 3, base - h * 0.6, fx + (flick - 0.5) * 4, base - h);
    ctx.quadraticCurveTo(fx + 3, base - h * 0.5, fx + 5, base); ctx.closePath(); ctx.fill();
  }
}

/** Over the farmer: the room darkens with the evening, but the fire and the candle glow on. */
export function drawRoomLight(ctx: Ctx, s: RoomScene) {
  const night = lampsAt(s.day);
  const { rgb, a } = gradeAt(s.day);
  ctx.save();
  // indoors the hour's tint is softer, and evening brings the dark in
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * 0.5})`;
  ctx.fillRect(BOX.x0, BOX.y0, BOX.x1 - BOX.x0, BOX.y1 - BOX.y0);
  if (night > 0.01) {
    ctx.fillStyle = `rgba(70,66,110,${0.6 * night})`;
    ctx.fillRect(BOX.x0, BOX.y0, BOX.x1 - BOX.x0, BOX.y1 - BOX.y0);
  }
  // and the glow keeps to the room
  ctx.beginPath(); ctx.rect(BOX.x0, BOX.y0, BOX.x1 - BOX.x0, BOX.y1 - BOX.y0); ctx.clip();
  ctx.globalCompositeOperation = 'screen';
  const flick = s.calm ? 1 : 0.92 + 0.08 * Math.sin(s.t / 130) * Math.sin(s.t / 47);
  const o = HEARTH.open, hx = (o.x0 + o.x1) / 2, hy = o.y1;
  const glowAt = (x: number, y: number, r: number, k: number) => {
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, `rgba(255,170,80,${k})`); g.addColorStop(0.5, `rgba(255,140,60,${k * 0.35})`); g.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  glowAt(hx, hy, 190 * flick, (0.18 + 0.32 * night) * flick);
  if (night > 0.01) {
    glowAt(CANDLE.x, CANDLE.y, 90, 0.35 * night);
    // the candle is lit
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(255,214,110,${night})`;
    const sway = s.calm ? 0 : Math.sin(s.t / 160) * 0.8;
    ctx.beginPath(); ctx.ellipse(CANDLE.x + sway * 0.5, CANDLE.y - 6, 2, 4, sway * 0.1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Past the room's walls is nothing: the dark of the house around it. */
export const ROOM_VOID = VOID;
