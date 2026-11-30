// Static game content. GDD.md describes the earlier roguelike design; these numbers are current.

export type Family = 'Root' | 'Greens' | 'Fruit' | 'Field';
export type CropId =
  | 'radish' | 'parsnip' | 'carrot' | 'potato'
  | 'kale' | 'cabbage'
  | 'strawberry' | 'squash'
  | 'bean' | 'corn';

export interface CropDef {
  id: CropId;
  name: string;
  plural: string;
  family: Family;
  days: number;
  /** Coins for one Normal-quality produce at the Shipping Bin. */
  price: number;
  regrow?: number;
  color: string;
}

export const CROPS: Record<CropId, CropDef> = {
  radish:     { id: 'radish',     name: 'Radish',     plural: 'Radishes',     family: 'Root',   days: 1, price: 1, color: '#b8475a' },
  parsnip:    { id: 'parsnip',    name: 'Parsnip',    plural: 'Parsnips',     family: 'Root',   days: 2, price: 2, color: '#e2cf9a' },
  carrot:     { id: 'carrot',     name: 'Carrot',     plural: 'Carrots',      family: 'Root',   days: 3, price: 3, color: '#d77a2b' },
  potato:     { id: 'potato',     name: 'Potato',     plural: 'Potatoes',     family: 'Root',   days: 3, price: 2, color: '#a8865a' },
  kale:       { id: 'kale',       name: 'Kale',       plural: 'Kale',         family: 'Greens', days: 2, price: 2, color: '#4f6b3a' },
  cabbage:    { id: 'cabbage',    name: 'Cabbage',    plural: 'Cabbages',     family: 'Greens', days: 4, price: 5, color: '#8fae6a' },
  strawberry: { id: 'strawberry', name: 'Strawberry', plural: 'Strawberries', family: 'Fruit',  days: 4, price: 3, regrow: 2, color: '#c3302c' },
  squash:     { id: 'squash',     name: 'Squash',     plural: 'Squashes',     family: 'Fruit',  days: 3, price: 4, color: '#d9a531' },
  bean:       { id: 'bean',       name: 'Bean',       plural: 'Beans',        family: 'Field',  days: 3, price: 2, regrow: 2, color: '#5d7d3c' },
  corn:       { id: 'corn',       name: 'Corn',       plural: 'Corn',         family: 'Field',  days: 4, price: 3, regrow: 3, color: '#e8c33f' },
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
/** Sale price multiplier for each quality, rounded up per produce. */
export const QUALITY_PRICE = [1, 1.5, 2, 3] as const;

// ---------------------------------------------------------------- charms

export type CharmId =
  | 'earlyRiser' | 'seedMaker' | 'bigBasket' | 'goldenHoe' | 'rootCellar' | 'sweetTooth' | 'luckyClover';

export interface CharmDef { id: CharmId; name: string; text: string; cost: number; glyph: string }

export const CHARMS: Record<CharmId, CharmDef> = {
  earlyRiser:  { id: 'earlyRiser',  name: 'Early Riser',  cost: 50, glyph: '☀', text: '+2 hours of daylight' },
  seedMaker:   { id: 'seedMaker',   name: 'Seed Maker',   cost: 70, glyph: '✿', text: '1 in 3 harvests add a copy of that seed to your Pouch' },
  bigBasket:   { id: 'bigBasket',   name: 'Big Basket',   cost: 45, glyph: '◡', text: '+4 Basket size, +1 seed hand size' },
  goldenHoe:   { id: 'goldenHoe',   name: 'Golden Hoe',   cost: 60, glyph: '⚒', text: 'Tilling costs no time; Gold-or-better produce sells for $1 more' },
  rootCellar:  { id: 'rootCellar',  name: 'Root Cellar',  cost: 55, glyph: '⌂', text: 'Roots sell for $1 more' },
  sweetTooth:  { id: 'sweetTooth',  name: 'Sweet Tooth',  cost: 55, glyph: '❦', text: 'Fruit sells for $1 more' },
  luckyClover: { id: 'luckyClover', name: 'Lucky Clover', cost: 65, glyph: '✤', text: '1 in 4 harvests come up a quality higher' },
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

// The Scarecrow is not sold while there are no crows; it stays so a placed one still draws.
export type FixtureId = 'sprinkler' | 'scarecrow';
export interface FixtureDef { id: FixtureId; name: string; text: string; cost: number; glyph: string }
export const FIXTURES: Record<FixtureId, FixtureDef> = {
  sprinkler: { id: 'sprinkler', name: 'Sprinkler', cost: 60, glyph: '✺', text: 'Waters the 4 adjacent plots every morning' },
  scarecrow: { id: 'scarecrow', name: 'Scarecrow', cost: 40, glyph: '♰', text: 'Protects plots within 2 tiles from crows' },
};

// ---------------------------------------------------------------- economy & tuning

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
  handSize: 7,
  redraws: 1,
  basketSize: 10,
  orders: 3,
  /** An order pays this many times what its produce would sell for. */
  orderBonus: 4,
  compostCharges: 4,
  weekDays: 5,
  weeksPerSeason: 3,
  charmSlots: 5,
  forecastSlots: 2,
  startMoney: 10,
  packCost: { seed: 20, forecast: 15 },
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
