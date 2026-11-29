// Static game content. Numbers mirror GDD.md.

export type Family = 'Root' | 'Greens' | 'Fruit' | 'Field';
export type CropId =
  | 'radish' | 'parsnip' | 'carrot' | 'potato'
  | 'kale' | 'cabbage'
  | 'strawberry' | 'squash'
  | 'bean' | 'corn';

export interface CropDef {
  id: CropId;
  name: string;
  family: Family;
  days: number;
  yield: number;
  regrow?: number;
  color: string;
  numeral: string;
}

export const CROPS: Record<CropId, CropDef> = {
  radish:     { id: 'radish',     name: 'Radish',     family: 'Root',   days: 1, yield: 3,  color: '#b8475a', numeral: 'I' },
  parsnip:    { id: 'parsnip',    name: 'Parsnip',    family: 'Root',   days: 2, yield: 6,  color: '#e2cf9a', numeral: 'II' },
  carrot:     { id: 'carrot',     name: 'Carrot',     family: 'Root',   days: 3, yield: 9,  color: '#d77a2b', numeral: 'III' },
  potato:     { id: 'potato',     name: 'Potato',     family: 'Root',   days: 3, yield: 7,  color: '#a8865a', numeral: 'IV' },
  kale:       { id: 'kale',       name: 'Kale',       family: 'Greens', days: 2, yield: 7,  color: '#4f6b3a', numeral: 'V' },
  cabbage:    { id: 'cabbage',    name: 'Cabbage',    family: 'Greens', days: 4, yield: 15, color: '#8fae6a', numeral: 'VI' },
  strawberry: { id: 'strawberry', name: 'Strawberry', family: 'Fruit',  days: 4, yield: 10, regrow: 2, color: '#c3302c', numeral: 'VII' },
  squash:     { id: 'squash',     name: 'Squash',     family: 'Fruit',  days: 3, yield: 11, color: '#d9a531', numeral: 'VIII' },
  bean:       { id: 'bean',       name: 'Bean',       family: 'Field',  days: 3, yield: 5,  regrow: 2, color: '#5d7d3c', numeral: 'IX' },
  corn:       { id: 'corn',       name: 'Corn',       family: 'Field',  days: 4, yield: 9,  regrow: 3, color: '#e8c33f', numeral: 'X' },
};

export const FAMILIES: Family[] = ['Root', 'Greens', 'Fruit', 'Field'];

export type Edition = 'none' | 'gold' | 'twin' | 'iridium' | 'perennial';
export const EDITION_TEXT: Record<Edition, string> = {
  none: '',
  gold: 'Gold: +$2 when harvested',
  twin: 'Twin: harvest yields two',
  iridium: 'Iridium: always Iridium quality',
  perennial: 'Perennial: regrows every 2 days',
};

/** 0 normal, 1 silver, 2 gold, 3 iridium */
export type Quality = 0 | 1 | 2 | 3;
export const QUALITY_NAME = ['Normal', 'Silver', 'Gold', 'Iridium'] as const;

// ---------------------------------------------------------------- patterns

export type PatternId =
  | 'single' | 'pair' | 'twoPair' | 'trio' | 'threeSisters'
  | 'rainbow' | 'family' | 'fullBasket' | 'quartet' | 'bumper';

export interface PatternDef {
  id: PatternId;
  name: string;
  rule: string;
  yield: number;
  quality: number;
  perYield: number;
  perQuality: number;
}

export const PATTERNS: Record<PatternId, PatternDef> = {
  single:       { id: 'single',       name: 'Single',        rule: 'Your best produce',        yield: 5,   quality: 1,  perYield: 10, perQuality: 1 },
  pair:         { id: 'pair',         name: 'Pair',          rule: '2 of a crop',              yield: 10,  quality: 2,  perYield: 15, perQuality: 1 },
  twoPair:      { id: 'twoPair',      name: 'Two Pair',      rule: '2 + 2',                    yield: 20,  quality: 2,  perYield: 20, perQuality: 1 },
  trio:         { id: 'trio',         name: 'Trio',          rule: '3 of a crop',              yield: 30,  quality: 3,  perYield: 20, perQuality: 2 },
  threeSisters: { id: 'threeSisters', name: 'Three Sisters', rule: 'Corn + Bean + Squash',     yield: 40,  quality: 3,  perYield: 25, perQuality: 2 },
  rainbow:      { id: 'rainbow',      name: 'Rainbow',       rule: '5 different crops',        yield: 30,  quality: 4,  perYield: 30, perQuality: 3 },
  family:       { id: 'family',       name: 'Family Basket', rule: '5 of one family',          yield: 35,  quality: 4,  perYield: 15, perQuality: 2 },
  fullBasket:   { id: 'fullBasket',   name: 'Full Basket',   rule: 'Trio + Pair',              yield: 40,  quality: 4,  perYield: 25, perQuality: 2 },
  quartet:      { id: 'quartet',      name: 'Quartet',       rule: '4 of a crop',              yield: 60,  quality: 7,  perYield: 30, perQuality: 3 },
  bumper:       { id: 'bumper',       name: 'Bumper Crop',   rule: '5 of a crop',              yield: 120, quality: 12, perYield: 35, perQuality: 3 },
};

/** Display order, weakest first. */
export const PATTERN_ORDER: PatternId[] = [
  'single', 'pair', 'twoPair', 'trio', 'threeSisters', 'rainbow', 'family', 'fullBasket', 'quartet', 'bumper',
];

// ---------------------------------------------------------------- charms

export type CharmId =
  | 'greenThumb' | 'monoculture' | 'rootCellar' | 'sweetTooth' | 'earlyRiser'
  | 'compostHeap' | 'cropRotation' | 'marketBell' | 'speculator' | 'seedMaker'
  | 'crowsBargain' | 'almanacOwl' | 'luckyClover' | 'trellisTwine' | 'bigBasket'
  | 'goldenHoe' | 'dewCollector' | 'patchworkQuilt' | 'nightMarket';

export interface CharmDef { id: CharmId; name: string; text: string; cost: number; glyph: string }

export const CHARMS: Record<CharmId, CharmDef> = {
  greenThumb:     { id: 'greenThumb',     name: 'Green Thumb',     cost: 4, glyph: '☘', text: '+4 Yield per scoring produce' },
  monoculture:    { id: 'monoculture',    name: 'Monoculture',     cost: 6, glyph: '▥', text: '×3 Quality if every shipped produce is the same crop' },
  rootCellar:     { id: 'rootCellar',     name: 'Root Cellar',     cost: 5, glyph: '⌂', text: '+3 Quality per scoring Root' },
  sweetTooth:     { id: 'sweetTooth',     name: 'Sweet Tooth',     cost: 6, glyph: '❦', text: '×1.25 Quality per scoring Fruit' },
  earlyRiser:     { id: 'earlyRiser',     name: 'Early Riser',     cost: 5, glyph: '☀', text: '+2 hours of daylight' },
  compostHeap:    { id: 'compostHeap',    name: 'Compost Heap',    cost: 5, glyph: '♨', text: '+1 Quality per item composted this run' },
  cropRotation:   { id: 'cropRotation',   name: 'Crop Rotation',   cost: 4, glyph: '↻', text: '+25 Yield if the pattern differs from your last shipment' },
  marketBell:     { id: 'marketBell',     name: 'Market Bell',     cost: 5, glyph: '♫', text: '+10 Quality on the last shipment of the week' },
  speculator:     { id: 'speculator',     name: 'Speculator',      cost: 5, glyph: '$', text: 'Interest cap raised from $5 to $10' },
  seedMaker:      { id: 'seedMaker',      name: 'Seed Maker',      cost: 6, glyph: '✿', text: '1 in 3 harvests add a copy of that seed to your Pouch' },
  crowsBargain:   { id: 'crowsBargain',   name: "Crow's Bargain",  cost: 4, glyph: '✕', text: '+3 hours of daylight; each night a random unprotected crop is eaten' },
  almanacOwl:     { id: 'almanacOwl',     name: 'Almanac Owl',     cost: 6, glyph: '◉', text: '+2 Quality per level of the shipped pattern' },
  luckyClover:    { id: 'luckyClover',    name: 'Lucky Clover',    cost: 6, glyph: '✤', text: 'Each scoring produce: 1 in 4 chance of ×1.5 Quality' },
  trellisTwine:   { id: 'trellisTwine',   name: 'Trellis Twine',   cost: 7, glyph: '#',  text: 'The first scoring produce triggers twice' },
  bigBasket:      { id: 'bigBasket',      name: 'Big Basket',      cost: 4, glyph: '◡', text: '+4 Basket size, +1 seed hand size' },
  goldenHoe:      { id: 'goldenHoe',      name: 'Golden Hoe',      cost: 6, glyph: '⚒', text: 'Tilling costs no time; +$1 per Gold-or-better produce shipped' },
  dewCollector:   { id: 'dewCollector',   name: 'Dew Collector',   cost: 5, glyph: '❅', text: '+2 Yield per plot watered today' },
  patchworkQuilt: { id: 'patchworkQuilt', name: 'Patchwork Quilt', cost: 7, glyph: '▦', text: '×2.5 Quality if all four families are shipped' },
  nightMarket:    { id: 'nightMarket',    name: 'Night Market',    cost: 7, glyph: '☾', text: '+1 Shipment per week' },
};

// ---------------------------------------------------------------- forecasts

export type ForecastId = 'rain' | 'heatwave' | 'lightning' | 'twinMoon' | 'hardFrost' | 'longDay';
export interface ForecastDef { id: ForecastId; name: string; text: string; glyph: string }
export const FORECASTS: Record<ForecastId, ForecastDef> = {
  rain:      { id: 'rain',      name: 'Rain',       glyph: '☂', text: 'Water every plot now' },
  heatwave:  { id: 'heatwave',  name: 'Heatwave',   glyph: '☼', text: 'Every crop grows one day now' },
  lightning: { id: 'lightning', name: 'Lightning',  glyph: 'ϟ', text: 'Selected seed becomes Gold edition' },
  twinMoon:  { id: 'twinMoon',  name: 'Twin Moon',  glyph: '☽', text: 'Selected seed becomes Twin edition' },
  hardFrost: { id: 'hardFrost', name: 'Hard Frost', glyph: '❄', text: 'Remove the selected seed from your Pouch for good' },
  longDay:   { id: 'longDay',   name: 'Long Day',   glyph: '◷', text: '+3 hours of daylight today' },
};

// ---------------------------------------------------------------- fixtures

export type FixtureId = 'sprinkler' | 'scarecrow';
export interface FixtureDef { id: FixtureId; name: string; text: string; cost: number; glyph: string }
export const FIXTURES: Record<FixtureId, FixtureDef> = {
  sprinkler: { id: 'sprinkler', name: 'Sprinkler', cost: 6, glyph: '✺', text: 'Waters the 4 adjacent plots every morning' },
  scarecrow: { id: 'scarecrow', name: 'Scarecrow', cost: 4, glyph: '♰', text: 'Protects plots within 2 tiles from crows' },
};

// ---------------------------------------------------------------- omens

export type OmenId = 'drought' | 'crows' | 'earlyFrost' | 'taxCollector' | 'locusts';
export interface OmenDef { id: OmenId; name: string; text: string; glyph: string }
export const OMENS: Record<OmenId, OmenDef> = {
  drought:      { id: 'drought',      name: 'The Drought',       glyph: '☉', text: 'Watering takes twice as long; Rain does nothing' },
  crows:        { id: 'crows',        name: 'The Crows',         glyph: '⩔', text: 'Each night, 2 unprotected crops are eaten' },
  earlyFrost:   { id: 'earlyFrost',   name: 'Early Frost',       glyph: '❆', text: 'This week has only 3 days' },
  taxCollector: { id: 'taxCollector', name: 'The Tax Collector', glyph: '⚖', text: 'All Charms are disabled' },
  locusts:      { id: 'locusts',      name: 'The Locusts',       glyph: '⁂', text: 'The first shipment each day scores 0' },
};

// ---------------------------------------------------------------- economy & tuning

export const QUOTAS: number[][] = [
  [150, 300, 450],
  [800, 1400, 2000],
  [3500, 5500, 8000],
  [12000, 18000, 26000],
];

export function quotaFor(season: number, week: number): number {
  if (season <= QUOTAS.length) return QUOTAS[season - 1][week - 1];
  const last = QUOTAS[QUOTAS.length - 1][week - 1];
  return Math.round(last * Math.pow(1.8, season - QUOTAS.length) / 50) * 50;
}

export const SEASON_NAMES = ['Spring', 'Summer', 'Fall', 'Winter'];

export const TUNING = {
  dayMinutes: 14 * 60,
  stepCost: 5,
  tillCost: 20,
  untillCost: 10,
  plantCost: 10,
  waterCost: 10,
  harvestCost: 10,
  fertiliseCost: 10,
  refillCost: 10,
  canMax: 10,
  handSize: 6,
  basketSize: 10,
  shipments: 4,
  compostCharges: 4,
  weekDays: 5,
  charmSlots: 5,
  forecastSlots: 2,
  startMoney: 4,
  weekReward: [3, 4, 5],
  rerollBase: 2,
  packCost: { seed: 3, almanac: 4, forecast: 3 },
};

export const STARTING_POUCH: CropId[] = [
  'radish', 'radish', 'radish',
  'parsnip', 'parsnip', 'parsnip', 'parsnip',
  'kale', 'kale', 'kale',
  'carrot', 'carrot',
  'potato', 'potato',
  'bean', 'bean',
  'strawberry', 'squash', 'corn',
];
