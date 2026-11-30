# Yield — Game Design Document

> **Out of date (2026-11-30).** Yield has moved from a roguelike to a cozy farming game: quotas, losing, Omens and poker-style scoring are gone, replaced by selling and weekly orders. This document still describes the earlier design and will be rewritten. The README describes the game as it plays now.

*A walkable farming roguelike. Stardew-style days in the field, Balatro-style scoring at the shipping bin.*

Version 0.1 · 2026-11-29

---

## 1. Pillars

1. **The field is the deck's table.** Seeds are cards you draw each morning. Where and when you plant them is the strategy.
2. **The bin is the hand you play.** Harvested produce sits in your Basket like cards in hand. You choose up to five to ship, and the combination scores.
3. **Modifiers break the math.** Charms, seed editions, soil and almanac levels stack multiplicatively until numbers get silly.
4. **Walking is a cost.** Every step spends daylight, so farm layout (well, bin, sprinklers, plot placement) is a real optimisation problem.
5. **No relationships.** There is no dating, gifting, or friendship system. NPCs are functional (the Cart Keeper) or flavour (the Boss omens).

## 2. Structure of a run

| Balatro | Yield |
|---|---|
| Run | One **Year** (4 seasons). Prototype: one season, then endless |
| Ante | **Season** |
| Small / Big / Boss Blind | **Week 1 / Week 2 / Omen Week** |
| Blind target | **Quota** — total shipped score needed this week |
| Hands | **Shipments** per week (4) |
| Time limit | **Days** per week (5) |
| Deck | **Seed Pouch** |
| Hand | **Seed hand** (6 seeds) for planting, **Basket** (10 produce) for shipping |
| Discards | **Compost charges** (4 per week) |
| Chips × Mult | **Yield × Quality** |
| Jokers | **Charms** (5 slots) |
| Tarot | **Forecasts** (2 slots) |
| Planets | **Almanac Pages** |
| Card enhancements/editions | **Seed Editions** + **Soil Richness** |
| Vouchers | **Fixtures** (placed on the farm) |
| Shop | **The Traveling Cart** (between weeks) |

A week ends the night you meet its quota (you can keep farming that day, but not ship). If day 5 ends, or the last shipment is spent, without meeting the quota, the run is over. Crops in the ground persist across weeks; they wither when the season changes (except under Greenhouse glass, post-prototype).

## 3. A day

- **Daylight** runs 6:00 → 20:00 (840 minutes). It is the single resource for a day. It only advances when you act, so the game is deliberate rather than twitchy.
  - Step: 5 min · Till: 20 · Un-till: 10 · Plant: 10 · Water: 10 · Harvest: 10 · Fertilise: 10 · Refill can: 10 · Ship/Compost: free.
- At 20:00 you collapse and the day ends. You may sleep early at the farmhouse door.
- **Morning:** refill the seed hand to 6 from the week's draw pile. At the start of each week the full Pouch is shuffled into a fresh draw pile (seeds are reusable cards, not consumed).
- **Night:** watered crops grow one day; omen effects resolve; sprinklers wet their plots for the morning.

### Farming verbs (context action, `E`/`Space` on the facing tile)
- Grass in the field → **till**.
- Tilled, empty → **plant** the selected seed.
- Planted, dry → **water** (uses 1 can charge; can holds 10; refill at the Well).
- Ripe → **harvest** into the Basket.
- `F` → **fertilise** the facing tilled plot (spends 1 Fertiliser, raises Soil Richness, max 2).
- `R` → **place** the selected Fixture.
- `U` → **un-till** the facing empty plot back to grass, freeing it for a Fixture. Soil Richness is kept and returns when the plot is tilled again.

## 4. Crops

| Crop | Family | Days | Yield | Notes |
|---|---|---|---|---|
| Radish | Root | 1 | 3 | Fast filler |
| Parsnip | Root | 2 | 6 | |
| Carrot | Root | 3 | 9 | |
| Potato | Root | 3 | 7 | 25% chance of a second potato |
| Kale | Greens | 2 | 7 | |
| Cabbage | Greens | 4 | 15 | |
| Strawberry | Fruit | 4 | 10 | Regrows every 2 days |
| Squash | Fruit | 3 | 11 | Three Sisters piece |
| Bean | Field | 3 | 5 | Regrows every 2 days, Three Sisters piece |
| Corn | Field | 4 | 9 | Regrows every 3 days, Three Sisters piece |

Post-prototype: each season has its own crop list; Fall/Winter introduce trees and mushrooms.

### Produce quality (from Soil Richness)
| Richness | Quality | Bonus |
|---|---|---|
| 0 | Normal | — |
| 1 | Silver ★ | +1 Quality |
| 2 | Gold ★★ | +2 Quality |
| Iridium edition | Iridium ★★★ | ×1.5 Quality |

## 5. Shipping and scoring

At the Shipping Bin, select 1–5 produce from the Basket and ship. The best matching **pattern** is detected:

| Pattern | Rule | Base Yield | Base Quality | Per level |
|---|---|---|---|---|
| Single | Highest-yield produce | 5 | 1 | +10 / +1 |
| Pair | 2 of a crop | 10 | 2 | +15 / +1 |
| Two Pair | 2 + 2 | 20 | 2 | +20 / +1 |
| Trio | 3 of a crop | 30 | 3 | +20 / +2 |
| Three Sisters | Corn + Bean + Squash | 40 | 3 | +25 / +2 |
| Rainbow | 5 different crops | 30 | 4 | +30 / +3 |
| Family Basket | 5 of one family | 35 | 4 | +15 / +2 |
| Full Basket | Trio + Pair | 40 | 4 | +25 / +2 |
| Quartet | 4 of a crop | 60 | 7 | +30 / +3 |
| Bumper Crop | 5 of a crop | 120 | 12 | +35 / +3 |

**Score order** (only produce that forms the pattern "scores", as in Balatro):
1. Start with the pattern's Yield and Quality (including Almanac levels).
2. For each scoring produce, left to right: add its Yield, apply its quality, apply its edition, then trigger any per-produce Charms.
3. Trigger Charms left to right (flat bonuses, then × multipliers in slot order).
4. **Score = Yield × Quality**, added to the week's tally.

Worked example: Trio of Gold-quality Carrots, Almanac Trio level 2, charm *Green Thumb* (+4 Yield per produce), charm *Root Cellar* (+3 Quality per Root).
- Pattern: 50 Yield × 5 Quality.
- Carrots: +27 Yield, +6 Quality (Gold); Green Thumb +12 Yield; Root Cellar +9 Quality.
- 89 × 20 = **1,780**.

## 6. Modifier layers

### 6.1 Charms (5 slots; bought at the Cart, sold for half)
| Charm | Effect | Cost |
|---|---|---|
| Green Thumb | +4 Yield per scoring produce | 4 |
| Monoculture | ×3 Quality if every shipped produce is the same crop | 6 |
| Root Cellar | +3 Quality per scoring Root | 5 |
| Sweet Tooth | ×1.25 Quality per scoring Fruit | 6 |
| Early Riser | +2 hours of daylight | 5 |
| Compost Heap | +1 Quality for each item composted this run | 5 |
| Crop Rotation | +25 Yield if the pattern differs from last shipment | 4 |
| Market Bell | +10 Quality on the last shipment of the week | 5 |
| Speculator | Interest cap raised from $5 to $10 | 5 |
| Seed Maker | 1 in 3 harvests add a copy of that seed to the Pouch | 6 |
| Crow's Bargain | +3 hours daylight; each night a random unprotected crop is eaten | 4 |
| Almanac Owl | +2 Quality per level of the shipped pattern | 6 |
| Lucky Clover | Each scoring produce: 1 in 4 chance of ×1.5 Quality | 6 |
| Trellis Twine | The first scoring produce triggers twice | 7 |
| Big Basket | +4 Basket size, +1 seed hand size | 4 |
| Golden Hoe | Tilling costs no time; +$1 per Gold-or-better produce shipped | 6 |
| Dew Collector | +2 Yield per plot watered today | 5 |
| Patchwork Quilt | ×2.5 Quality if all four families are shipped | 7 |
| Night Market | +1 Shipment per week | 7 |

### 6.2 Seed editions (on Pouch cards; appear in Seed Packets)
- **Gold** — +$2 when harvested.
- **Twin** — harvest yields two produce.
- **Iridium** — produce is always Iridium quality.
- **Perennial** — the crop regrows every 2 days after its first harvest.

### 6.3 Soil Richness
Composting produces Fertiliser. Fertilising a tilled plot raises its Richness (0–2), permanently, for the whole run. This is the farm's "card enhancement" layer: you are upgrading positions, not just cards.

### 6.4 Forecasts (2 slots; one use)
- **Rain** — water every planted plot now.
- **Heatwave** — every crop grows one day now.
- **Lightning** — the selected seed becomes Gold edition.
- **Twin Moon** — the selected seed becomes Twin edition.
- **Hard Frost** — remove the selected seed from the Pouch permanently (deck thinning).
- **Long Day** — +3 hours of daylight today.

### 6.5 Almanac Pages
Each page levels one pattern permanently for the run. Sold in Almanac Packs (pick 1 of 3).

### 6.6 Fixtures (placed on untilled field tiles with `R`)
- **Sprinkler** — waters the 4 adjacent plots every morning. ($6)
- **Scarecrow** — protects plots within 2 tiles from Crows. ($4)
- Post-prototype: Greenhouse frame, Bee House (+Quality to adjacent Fruit), Keg (artisan conversion).

## 7. Omen Weeks (bosses)
Revealed at the start of each season so you can prepare.
| Omen | Effect |
|---|---|
| The Drought | Watering takes twice as long; Rain does nothing |
| The Crows | Each night, 2 unprotected crops are eaten |
| Early Frost | The week has only 3 days |
| The Tax Collector | All Charms are disabled |
| The Locusts | The first shipment each day scores 0 |

## 8. Economy
- Start: $4.
- Week cleared: $3 / $4 / $5 (Omen), +$1 per unused Shipment, +$1 interest per $5 held (cap $5).
- Gold-edition harvests and certain Charms add income mid-week.
- **Traveling Cart:** 2 Charms, 1 Fixture, 2 Packs (Seed Packet $3, Almanac Pack $4, Forecast Pack $3). Reroll $2, +$1 per reroll that visit.

## 9. Quotas
| Season | Week 1 | Week 2 | Omen |
|---|---|---|---|
| 1 Spring | 150 | 300 | 450 |
| 2 Summer | 800 | 1,400 | 2,000 |
| 3 Fall | 3,500 | 5,500 | 8,000 |
| 4 Winter | 12,000 | 18,000 | 26,000 |
| Endless | ×1.8 per season |

## 10. Meta progression (post-prototype)
- **Starting Farms** (decks): Meadow (balanced), Orchard (all perennials, hand size 5), Allotment (small field, +1 Charm slot), Bog (Richness starts at 1, Drought every Omen).
- **Hardiness** (stakes): 8 levels adding constraints (shorter days, crop withering if unwatered two days, pricier Cart).
- **Almanac Codex**: discovery collection for crops, Charms, Omens.

## 11. Controls
| Key | Action |
|---|---|
| WASD / Arrows | Tap a new direction to turn in place; press again or hold to walk |
| E / Space | Context action on facing tile |
| F | Fertilise facing plot |
| R | Place selected Fixture |
| 1–9, Tab / click | Select seed in hand |
| Z / X | Use Forecast slot 1 / 2 |
| 1–5 (Cart) | Buy a shelf item; 1–3 chooses from an open pack |
| Shift+1–5 (Cart) | Sell a charm (second press confirms) |
| R (Cart) | Reroll charms |
| Enter | Confirm the panel's main action |

## 12. Art direction — Folk Almanac
- Parchment ground, iron-gall ink outlines, woodcut hatching for shadow.
- Palette: parchment `#efe3c8`, ink `#2b2118`, ochre `#c08a2e`, sage `#7d8f5a`, madder `#9c3b2a`, indigo `#34466b`.
- Cards are tarot-proportioned with double rules and Roman numerals. Charms read like almanac woodcut plates; Omens are drawn as celestial portents.
- Type: IM Fell English (body) and IM Fell English SC (headings).

## 13. Prototype scope
One season (3 weeks, then endless), all 10 crops, 19 Charms, 6 Forecasts, 4 editions, 2 Fixtures, 5 Omens, Almanac levelling, the Cart. Synthesised sound effects (no music). Autosave of the current run; no meta progression.
