// The farmer's looks: chosen on the farmer panel and kept in this browser across runs.
// Appearance only. Nothing here touches the rules or the saved run.

export interface Option { id: string; name: string; color?: string }

export const PARTS = {
  skin: {
    name: 'Skin', options: [
      { id: 'cream', name: 'Cream', color: '#f3d9bd' },
      { id: 'wheat', name: 'Wheat', color: '#e8c9a0' },
      { id: 'honey', name: 'Honey', color: '#cf9f6f' },
      { id: 'chestnut', name: 'Chestnut', color: '#9e6b45' },
      { id: 'walnut', name: 'Walnut', color: '#6e4630' },
    ],
  },
  hair: {
    name: 'Hair', options: [
      { id: 'brown', name: 'Brown', color: '#6b4a2e' },
      { id: 'black', name: 'Black', color: '#2b2118' },
      { id: 'flax', name: 'Flaxen', color: '#d9b56c' },
      { id: 'auburn', name: 'Auburn', color: '#9c4a22' },
      { id: 'grey', name: 'Grey', color: '#a9a499' },
    ],
  },
  hairStyle: {
    name: 'Hair style', options: [
      { id: 'short', name: 'Short' },
      { id: 'long', name: 'Long' },
      { id: 'braid', name: 'Braid' },
      { id: 'shorn', name: 'Shorn' },
    ],
  },
  hat: {
    name: 'Hat', options: [
      { id: 'straw', name: 'Straw hat' },
      { id: 'cap', name: 'Flat cap' },
      { id: 'kerchief', name: 'Kerchief' },
      { id: 'none', name: 'Bare head' },
    ],
  },
  smock: {
    name: 'Smock', options: [
      { id: 'madder', name: 'Madder', color: '#9c3b2a' },
      { id: 'indigo', name: 'Indigo', color: '#34466b' },
      { id: 'sage', name: 'Sage', color: '#6f8350' },
      { id: 'ochre', name: 'Ochre', color: '#c08a2e' },
      { id: 'plum', name: 'Plum', color: '#6e4a7e' },
      { id: 'linen', name: 'Undyed linen', color: '#d9c9a5' },
    ],
  },
  trousers: {
    name: 'Trousers', options: [
      { id: 'indigo', name: 'Indigo', color: '#34466b' },
      { id: 'umber', name: 'Umber', color: '#5b4330' },
      { id: 'moss', name: 'Moss', color: '#56603f' },
      { id: 'charcoal', name: 'Charcoal', color: '#3a3530' },
    ],
  },
} as const satisfies Record<string, { name: string; options: readonly Option[] }>;

export type Part = keyof typeof PARTS;
export type Look = Record<Part, string>;
export const PART_ORDER = Object.keys(PARTS) as Part[];

/** The farmer as first drawn: straw hat, madder smock, indigo trousers. */
export const DEFAULT_LOOK: Look = {
  skin: 'wheat', hair: 'brown', hairStyle: 'short', hat: 'straw', smock: 'madder', trousers: 'indigo',
};

const optionsOf = (part: Part): readonly Option[] => PARTS[part].options;
const has = (part: Part, id: unknown) => optionsOf(part).some(o => o.id === id);

/** The colour of a part, falling back to the default when the id is unknown. */
export function colorOf(look: Look, part: Part): string {
  const opts = optionsOf(part);
  return (opts.find(o => o.id === look[part]) ?? opts.find(o => o.id === DEFAULT_LOOK[part]))?.color ?? '#000';
}

/** A look with every unknown or missing part put back to the default. */
export function cleanLook(raw: unknown): Look {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_LOOK };
  for (const part of PART_ORDER) if (has(part, src[part])) out[part] = src[part] as string;
  return out;
}

/** A look drawn at random, one option per part. */
export function randomLook(rand: () => number = Math.random): Look {
  const out = { ...DEFAULT_LOOK };
  for (const part of PART_ORDER) {
    const opts = optionsOf(part);
    out[part] = opts[Math.floor(rand() * opts.length) % opts.length].id;
  }
  return out;
}

// ---------------------------------------------------------------- preference

const KEY = 'yield.farmer';
function read(): Look {
  try { return cleanLook(JSON.parse(localStorage.getItem(KEY) ?? 'null')); }
  catch { return { ...DEFAULT_LOOK }; }
}
function write() {
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* the look lasts until reload */ }
}

let current = read();
export const look = (): Readonly<Look> => current;

/** Change one part. An id the part does not offer is ignored. */
export function setLook(part: Part, id: string) {
  if (!Object.hasOwn(PARTS, part) || !has(part, id)) return false;
  current = { ...current, [part]: id };
  write();
  return true;
}

export function replaceLook(next: Look) {
  current = cleanLook(next);
  write();
}
