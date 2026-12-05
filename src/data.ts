// Static game content. GDD.md describes these; if the two disagree, these numbers are current.

export type Family = 'Root' | 'Greens' | 'Fruit' | 'Field';
export type CropId =
  | 'radish' | 'parsnip' | 'carrot' | 'potato' | 'beet' | 'garlic'
  | 'kale' | 'cabbage' | 'leek'
  | 'strawberry' | 'squash' | 'tomato' | 'melon' | 'pumpkin'
  | 'bean' | 'corn' | 'sunflower' | 'rye';

/** 0 Spring, 1 Summer, 2 Fall, 3 Winter. */
export type SeasonIdx = 0 | 1 | 2 | 3;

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
  /** The seasons it grows in. Out of season, a planted crop sleeps and its seed stays in the Pouch. */
  seasons: readonly SeasonIdx[];
}

export const CROPS: Record<CropId, CropDef> = {
  radish:     { id: 'radish',     name: 'Radish',     plural: 'Radishes',     family: 'Root',   days: 1, price: 1, color: '#b8475a', seasons: [0, 1] },
  parsnip:    { id: 'parsnip',    name: 'Parsnip',    plural: 'Parsnips',     family: 'Root',   days: 2, price: 2, color: '#e2cf9a', seasons: [0, 3] },
  carrot:     { id: 'carrot',     name: 'Carrot',     plural: 'Carrots',      family: 'Root',   days: 3, price: 3, color: '#d77a2b', seasons: [0, 2] },
  potato:     { id: 'potato',     name: 'Potato',     plural: 'Potatoes',     family: 'Root',   days: 3, price: 2, color: '#a8865a', seasons: [0, 2] },
  beet:       { id: 'beet',       name: 'Beet',       plural: 'Beets',        family: 'Root',   days: 3, price: 3, color: '#8b2a4a', seasons: [2, 3] },
  garlic:     { id: 'garlic',     name: 'Garlic',     plural: 'Garlic',       family: 'Root',   days: 4, price: 4, color: '#eee4d0', seasons: [3] },
  kale:       { id: 'kale',       name: 'Kale',       plural: 'Kale',         family: 'Greens', days: 2, price: 2, color: '#4f6b3a', seasons: [0, 3] },
  cabbage:    { id: 'cabbage',    name: 'Cabbage',    plural: 'Cabbages',     family: 'Greens', days: 4, price: 5, color: '#8fae6a', seasons: [0, 2] },
  leek:       { id: 'leek',       name: 'Leek',       plural: 'Leeks',        family: 'Greens', days: 3, price: 3, color: '#a7c47a', seasons: [2, 3] },
  strawberry: { id: 'strawberry', name: 'Strawberry', plural: 'Strawberries', family: 'Fruit',  days: 4, price: 3, regrow: 2, color: '#c3302c', seasons: [0, 1] },
  squash:     { id: 'squash',     name: 'Squash',     plural: 'Squashes',     family: 'Fruit',  days: 3, price: 4, color: '#d9a531', seasons: [1, 2] },
  tomato:     { id: 'tomato',     name: 'Tomato',     plural: 'Tomatoes',     family: 'Fruit',  days: 3, price: 3, regrow: 2, color: '#d2402e', seasons: [1] },
  melon:      { id: 'melon',      name: 'Melon',      plural: 'Melons',       family: 'Fruit',  days: 5, price: 8, color: '#9fbf5a', seasons: [1] },
  pumpkin:    { id: 'pumpkin',    name: 'Pumpkin',    plural: 'Pumpkins',     family: 'Fruit',  days: 5, price: 8, color: '#d9772a', seasons: [2] },
  bean:       { id: 'bean',       name: 'Bean',       plural: 'Beans',        family: 'Field',  days: 3, price: 2, regrow: 2, color: '#5d7d3c', seasons: [1] },
  corn:       { id: 'corn',       name: 'Corn',       plural: 'Corn',         family: 'Field',  days: 4, price: 3, regrow: 3, color: '#e8c33f', seasons: [1, 2] },
  sunflower:  { id: 'sunflower',  name: 'Sunflower',  plural: 'Sunflowers',   family: 'Field',  days: 4, price: 4, color: '#f0c030', seasons: [1] },
  rye:        { id: 'rye',        name: 'Rye',        plural: 'Rye',          family: 'Field',  days: 3, price: 2, regrow: 3, color: '#c9a868', seasons: [3] },
};

export const SEASON_NAMES = ['Spring', 'Summer', 'Fall', 'Winter'];

export const inSeason = (crop: CropId, s: SeasonIdx) => CROPS[crop].seasons.includes(s);
/** The crops that grow in a season, in the order they are listed above. */
export const seasonCrops = (s: SeasonIdx) => (Object.keys(CROPS) as CropId[]).filter(c => inSeason(c, s));
/** "Spring and Summer", "Winter". */
export const seasonList = (crop: CropId) => {
  const names = CROPS[crop].seasons.map(i => SEASON_NAMES[i]);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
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

// ---------------------------------------------------------------- heirlooms

/** Heirlooms are kept for good: there is no slot limit, and they are never sold. */
export type HeirloomId =
  | 'earlyRiser' | 'hornOfPlenty' | 'bigBasket' | 'goldenHoe' | 'luckyClover' | 'copperCan'
  | 'rootCellar' | 'kitchenGarden' | 'sweetTooth' | 'threshingFloor';

export interface HeirloomDef { id: HeirloomId; name: string; text: string; cost: number; glyph: string }

export const HEIRLOOMS: Record<HeirloomId, HeirloomDef> = {
  earlyRiser:     { id: 'earlyRiser',     name: 'Early Riser',     cost: 240, glyph: '☀', text: 'Wake at 4 am: two more hours every day' },
  hornOfPlenty:   { id: 'hornOfPlenty',   name: 'Horn of Plenty',  cost: 330, glyph: '⁂', text: '1 in 8 harvests give one more produce' },
  bigBasket:      { id: 'bigBasket',      name: 'Big Basket',      cost: 180, glyph: '◡', text: '+4 Basket size' },
  goldenHoe:      { id: 'goldenHoe',      name: 'Golden Hoe',      cost: 270, glyph: '⚒', text: 'Tilling turns three plots in a row; Gold-or-better produce sells for $1 more' },
  luckyClover:    { id: 'luckyClover',    name: 'Lucky Clover',    cost: 300, glyph: '✤', text: '1 in 4 harvests come up a quality higher' },
  copperCan:      { id: 'copperCan',      name: 'Copper Can',      cost: 180, glyph: '⚱', text: 'The watering can holds 20' },
  rootCellar:     { id: 'rootCellar',     name: 'Root Cellar',     cost: 210, glyph: '⌂', text: 'Roots sell for $1 more' },
  kitchenGarden:  { id: 'kitchenGarden',  name: 'Kitchen Garden',  cost: 210, glyph: '❧', text: 'Greens sell for $1 more' },
  sweetTooth:     { id: 'sweetTooth',     name: 'Sweet Tooth',     cost: 210, glyph: '❦', text: 'Fruit sells for $1 more' },
  threshingFloor: { id: 'threshingFloor', name: 'Threshing Floor', cost: 210, glyph: '≋', text: 'Field crops sell for $1 more' },
};
/** The family each price heirloom favours. */
export const FAMILY_HEIRLOOM: Record<Family, HeirloomId> = {
  Root: 'rootCellar', Greens: 'kitchenGarden', Fruit: 'sweetTooth', Field: 'threshingFloor',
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
  longDay:   { id: 'longDay',   name: 'Long Day',   glyph: '◷', text: 'The clock stands still for three hours' },
};

// ---------------------------------------------------------------- the homestead

/**
 * Things you place on the farm with R and lift again with U. They go on grass or untilled field.
 * Only the Sprinkler does any work; the rest make the farm yours. Stepping stones and fences come
 * in bundles of `per`. A `solid` one can't be walked through; stepping stones speed your walk.
 */
export type FixtureId = 'sprinkler' | 'stones' | 'fence' | 'flowerbed' | 'skep' | 'lantern' | 'bench' | 'scarecrow' | KeepsakeId;
/** Given for completing a set in the Almanac, never sold. They are placed like anything else. */
export type KeepsakeId = 'sundial' | 'chest' | 'birdbath' | 'stall' | 'dolly' | 'weathervane';
export interface FixtureDef { id: FixtureId; name: string; text: string; cost: number; glyph: string; per: number; solid: boolean }
export const FIXTURES: Record<FixtureId, FixtureDef> = {
  sprinkler: { id: 'sprinkler', name: 'Sprinkler',       cost: 100, per: 1, solid: true,  glyph: '✺', text: 'Waters the 4 plots beside it every morning' },
  stones:    { id: 'stones',    name: 'Stepping stones', cost: 10, per: 5, solid: false, glyph: '⁘', text: 'You walk faster on them' },
  fence:     { id: 'fence',     name: 'Fence',           cost: 15, per: 5, solid: true,  glyph: '♯', text: 'Rails join up with the fence beside them. A ring of fence keeps Reza the raccoon off the crops inside' },
  flowerbed: { id: 'flowerbed', name: 'Flower bed',      cost: 20, per: 1, solid: true,  glyph: '❀', text: 'Flowers for every season' },
  skep:      { id: 'skep',      name: 'Bee skep',        cost: 35, per: 1, solid: true,  glyph: '◓', text: 'A straw hive. The bees come out from Spring to Fall' },
  lantern:   { id: 'lantern',   name: 'Lantern',         cost: 25, per: 1, solid: true,  glyph: '♁', text: 'Lights itself as the sun goes down' },
  bench:     { id: 'bench',     name: 'Bench',           cost: 30, per: 1, solid: true,  glyph: '⊓', text: 'Somewhere to sit at the end of the day' },
  scarecrow: { id: 'scarecrow', name: 'Scarecrow',       cost: 25, per: 1, solid: true,  glyph: '♰', text: 'Keeps an eye on the field' },
  sundial:     { id: 'sundial',     name: 'Sundial',        cost: 0, per: 1, solid: true, glyph: '◔', text: 'Its shadow goes round with the day' },
  chest:       { id: 'chest',       name: 'Heirloom chest', cost: 0, per: 1, solid: true, glyph: '▣', text: 'Oak and iron, for things worth keeping' },
  birdbath:    { id: 'birdbath',    name: 'Birdbath',       cost: 0, per: 1, solid: true, glyph: '⚘', text: 'A stone bowl with a visitor' },
  stall:       { id: 'stall',       name: 'Market stall',   cost: 0, per: 1, solid: true, glyph: '◭', text: 'A striped awning over the best of the field' },
  dolly:       { id: 'dolly',       name: 'Corn dolly',     cost: 0, per: 1, solid: true, glyph: '❉', text: 'Plaited straw, tied with a red ribbon' },
  weathervane: { id: 'weathervane', name: 'Weathervane',    cost: 0, per: 1, solid: true, glyph: '⚐', text: 'A cockerel that turns with the wind' },
};
/** The Cart's homestead stock, in shelf order. */
export const HOMESTEAD: FixtureId[] = ['sprinkler', 'stones', 'fence', 'flowerbed', 'skep', 'lantern', 'bench', 'scarecrow'];
export const KEEPSAKES: KeepsakeId[] = ['sundial', 'chest', 'birdbath', 'stall', 'dolly', 'weathervane'];
/** Every kind of thing the shed can hold, in the order it lists them. */
export const SHED_ORDER: FixtureId[] = [...HOMESTEAD, ...KEEPSAKES];

/**
 * Wild ground, thick with bramble until you pay to clear it. Cleared, it is field like the rest.
 * The two small meadows at either end of the home field come first, then the three large ones
 * out on the east, south and far-corner screens, which start with richer soil. Coordinates are
 * the world's.
 */
export type LandId = 'west' | 'east' | 'farEast' | 'south' | 'corner';
export interface LandDef { id: LandId; name: string; cost: number; x0: number; x1: number; y0: number; y1: number; richness: 0 | 1 }
export const LAND: Record<LandId, LandDef> = {
  west: { id: 'west', name: 'West meadow', cost: 800, x0: 1, x1: 3, y0: 6, y1: 11, richness: 0 },
  east: { id: 'east', name: 'East meadow', cost: 1500, x0: 16, x1: 18, y0: 6, y1: 11, richness: 0 },
  farEast: { id: 'farEast', name: 'Far east meadow', cost: 3000, x0: 24, x1: 33, y0: 5, y1: 11, richness: 1 },
  south: { id: 'south', name: 'South meadow', cost: 4500, x0: 6, x1: 15, y0: 15, y1: 21, richness: 1 },
  corner: { id: 'corner', name: 'Corner meadow', cost: 6500, x0: 24, x1: 33, y0: 15, y1: 21, richness: 1 },
};
export const LAND_ORDER: LandId[] = ['west', 'east', 'farEast', 'south', 'corner'];
/** The meadows beside the home field: the ones the simulated player, who stays on that screen, can use. */
export const HOME_LAND: LandId[] = ['west', 'east'];

// ---------------------------------------------------------------- works

/**
 * Great improvements to the farm, bought at the Cart a stage at a time. They earn nothing: they are
 * what coins are for once everything that works for you is owned.
 */
export type WorkId = 'pond' | 'house' | 'lane' | 'woods';
export interface WorkStage { name: string; text: string; cost: number }
export interface WorkDef { id: WorkId; name: string; stages: readonly WorkStage[] }
const stages = (...s: [name: string, text: string][]): WorkStage[] =>
  s.map(([name, text], i) => ({ name, text, cost: [1000, 2500, 5000][i] }));
export const WORKS: Record<WorkId, WorkDef> = {
  pond: { id: 'pond', name: 'Pond', stages: stages(
    ['Ducks', 'A pair of ducks take to the water, with ducklings in Spring and Summer'],
    ['Jetty', 'A plank jetty, with a rowing boat tied up beside it'],
    ['Willow', 'A willow leans over the bank and trails in the water'],
  ) },
  house: { id: 'house', name: 'Farmhouse', stages: stages(
    ['Roses', 'Roses climb the timbers and arch over the door'],
    ['Thatch', 'A deep roof of new thatch, pinned along the ridge'],
    ['Dovecote', 'A dovecote on the roof, and doves wheeling about it'],
  ) },
  lane: { id: 'lane', name: 'Lane', stages: stages(
    ['Cobbles', 'The lane is laid with cobblestones'],
    ['Gates', 'Stone posts and a field gate at each end of the lane'],
    ['Lamps', 'Lamps along the lane that light as the sun goes down'],
  ) },
  woods: { id: 'woods', name: 'Woodland edge', stages: stages(
    ['Blossom', 'Blossom, elderflower, scarlet leaves and winter berries around the farm'],
    ['Birds', 'An owl takes a perch, and small birds nest in the trees'],
    ['Old oak', 'A great oak, with a rope swing that stirs in the wind'],
  ) },
};
/** The Cart's shelf order. */
export const WORK_ORDER: WorkId[] = ['pond', 'house', 'lane', 'woods'];

// ---------------------------------------------------------------- the harvest feast

/** At each fair you may host one feast. It earns nothing, and leaves a pennant on the farmhouse. */
export type FeastId = 'supper' | 'feast' | 'grand';
export interface FeastDef { id: FeastId; name: string; text: string; cost: number; color: string }
export const FEASTS: Record<FeastId, FeastDef> = {
  supper: { id: 'supper', name: 'Supper',      cost: 1000,  color: '#c08a2e', text: 'Lanterns are strung out from the farmhouse' },
  feast:  { id: 'feast',  name: 'Feast',       cost: 4000,  color: '#34466b', text: 'Lanterns and bunting' },
  grand:  { id: 'grand',  name: 'Grand feast', cost: 10000, color: '#9c3b2a', text: 'Lanterns and bunting, with fireworks at dusk' },
};
export const FEAST_ORDER: FeastId[] = ['supper', 'feast', 'grand'];

// ---------------------------------------------------------------- weather

/** Each week has a weather. None of it hurts: it only changes how the week goes. */
export type WeatherId = 'fair' | 'showers' | 'warm' | 'long' | 'market' | 'snow';
export interface WeatherDef { id: WeatherId; name: string; text: string; glyph: string }
export const WEATHER: Record<WeatherId, WeatherDef> = {
  fair:    { id: 'fair',    name: 'Fair',        glyph: '☀', text: 'Settled weather. Nothing out of the ordinary' },
  showers: { id: 'showers', name: 'Showers',     glyph: '☂', text: 'Rain waters every tilled plot each morning' },
  warm:    { id: 'warm',    name: 'Warm spell',  glyph: '☼', text: 'Watered crops grow two days a night' },
  long:    { id: 'long',    name: 'Long days',   glyph: '◷', text: 'The clock runs slower: two more hours every day' },
  market:  { id: 'market',  name: 'Market week', glyph: '⚑', text: 'Every produce sells for $1 more at the bin' },
  snow:    { id: 'snow',    name: 'Snow',        glyph: '❅', text: 'Snow keeps every tilled plot damp: no watering needed' },
};
/** How often each weather comes, by season. A farm's first week is always fair. */
export const WEATHER_ODDS: Record<SeasonIdx, Partial<Record<WeatherId, number>>> = {
  0: { fair: 4, showers: 3, warm: 1, market: 1 },
  1: { fair: 4, warm: 2, long: 2, showers: 1, market: 1 },
  2: { fair: 4, showers: 2, market: 3 },
  3: { fair: 3, snow: 4, market: 1 },
};

// ---------------------------------------------------------------- economy & tuning

/** The farming actions that play a pose, keyed to the sound cue each one already sends. */
export type ActKind = 'till' | 'untill' | 'water' | 'plant' | 'harvest' | 'fertilise' | 'refill' | 'place' | 'lift';

/**
 * How long each pose plays, in real ms. A farming action holds the farmer until its pose ends, so
 * the work itself takes time; placing and lifting never hold.
 */
export const ACT_MS: Record<ActKind, number> = {
  till: 340, untill: 340, water: 480, plant: 340, harvest: 460, fertilise: 400, refill: 440, place: 280, lift: 280,
};
/** Poses that hold the farmer still while they play. */
export const HOLDS: ReadonlySet<ActKind> = new Set(['till', 'untill', 'water', 'plant', 'harvest', 'fertilise', 'refill']);

export const TUNING = {
  /** The clock runs from 6 am to 2 am. */
  dayMinutes: 20 * 60,
  /** Sunset, 8 pm, in minutes after 6 am: the light fades by then, and the evening is lamplit. */
  sunsetMinutes: 14 * 60,
  /** Real milliseconds a game minute takes: 0.7 s, so the day lasts 14 real minutes. */
  msPerMinute: 700,
  /**
   * Walking speed, in tiles a second. Stardew Valley's 5 pixels a frame on 64-pixel tiles at 60
   * frames is 4.7; the farmer is a little slower than that, as 4.7 felt too quick.
   */
  walkSpeed: 4.0,
  /** The lane and the stepping stones are a little quicker underfoot. */
  pathBoost: 1.15,
  canMax: 10,
  copperCanMax: 20,
  /** Horn of Plenty: the chance a harvest gives one more produce. Its card text says the same. */
  plentyChance: 1 / 8,
  basketSize: 10,
  /** Seeds in a packet from the bin's shelf. */
  packet: 5,
  orders: 3,
  /** An order pays this many times what its produce would sell for. */
  orderBonus: 4,
  compostCharges: 4,
  weekDays: 5,
  weeksPerSeason: 3,
  forecastSlots: 2,
  startMoney: 10,
  /** A new season brings a bundle of its seeds: one of each the Pouch lacks, then enough to hold this many. */
  bundleTarget: 15,
  bundleMin: 4,
  /** Long days slow the clock so the day lasts this many game minutes more, in real time. */
  longDays: 120,
  packCost: { seed: 20, forecast: 15 },
  /** The chance Reza the raccoon comes by in the night and takes one ripe crop that no fence closes in. */
  rezaChance: 0.3,
};

/** All Spring crops: the others come with their seasons. */
export const STARTING_POUCH: CropId[] = [
  'radish', 'radish', 'radish', 'radish', 'radish',
  'parsnip', 'parsnip', 'parsnip',
  'kale', 'kale',
];

/** What a packet costs at the bin's shelf: about half what its seeds' crops sell for, and a little more for one that regrows. */
export const packetPrice = (c: CropId) => Math.round(CROPS[c].price * TUNING.packet / 2) + (CROPS[c].regrow ? 2 : 0);
