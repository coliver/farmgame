# Yield — Game Design Document

*A cozy, walkable farming game where your seeds are a deck of cards.*

Version 0.2 · 2026-11-30

Each section is marked **Built** (the game plays this way now) or **Planned** (designed, not yet built). Numbers in Built sections match [src/data.ts](src/data.ts) and [src/orders.ts](src/orders.ts); if they disagree, the code wins and this document should be corrected.

---

## 1. Pillars

1. **Nothing is lost.** There is no game over, no quota to fail and no run to reset. A bad week is just a quieter week.
2. **Seeds are cards.** Each morning you draw a hand of seeds from your Pouch. Choosing which to plant, and where, is the day's main decision.
3. **The farm grows with you.** Soil you enrich stays rich. Fixtures stay where you place them. Planned steps add heirlooms, more ground and decoration, so the farm you return to keeps getting better.
4. **Daylight sets the rhythm, not the stakes.** Every step and action spends time, so a well laid-out farm gets more done in a day. Running out of daylight only ends the day.
5. **Goals invite; they never punish.** Weekly orders and (later) the Almanac give you something to aim for. Missing them costs nothing.
6. **No relationships.** There is no dating, gifting or friendship system. Characters are functional, like the Cart Keeper.

## 2. Why the design changed

Version 0.1 was a roguelike: weekly quotas you had to meet or lose the run, a poker-style scoring table at the shipping bin, and boss-like Omens. Playtesting with a simulated player showed that the two halves pulled against each other:

- **Choices came days before their payoff.** You chose what to plant days before it ripened, so the scoring hand was settled before you reached the bin. Shipping became arithmetic, not a decision.
- **The hand rankings didn't fit.** Four or five of one crop was the easiest thing to arrange, yet it paid like a rare poker hand. "Five different crops", the equivalent of a junk hand, scored well.
- **The quota made chores a chore.** Walking and watering are pleasant when nothing is at stake and tedious under a deadline. Even so, daylight almost never ran out.
- **The ending fought the farm.** Farming rewards a farm that lasts; a roguelike resets it.

The cozy direction keeps the walkable farm, the seed cards and the folk-almanac look, and drops the pressure.

## 3. Time

### 3.1 The calendar · Built
- A **day** runs from 6:00 for 14 hours of daylight (840 minutes).
- A **week** is always 5 days. After the fifth night the Traveling Cart calls, then the next week begins.
- A **season** is 3 weeks: Spring, Summer, Fall, Winter, then Spring again. The farm continues indefinitely.
- When a season turns, crops in the ground wither. Tilled soil, its richness and fixtures stay. *(Planned: replaced by dormancy, §9.1.)*

### 3.2 A day · Built
- **Morning:** your hand is filled to 7 seeds from the draw pile. When the pile is empty, it is reshuffled from your Pouch (leaving out the seeds already in your hand), so seeds never run out. A new week starts with a freshly shuffled pile and an empty hand.
- **Redraw:** once a day, for free, you can tip your whole hand back into the pile and draw a fresh one (`Q`). It costs no daylight.
- **Daylight** only moves when you act, so the game is unhurried:

  | Action | Minutes |
  |---|---|
  | Step | 5 |
  | Till | 20 (0 with Golden Hoe) |
  | Plant, water, harvest, fertilise, refill the can | 10 each |
  | Un-till | 10 |
  | Sell, fill an order, compost, redraw | free |

- **Sunset:** when daylight runs out, you walk home to bed and the day ends. You can also sleep early at the farmhouse door.
- **Night:** watered crops grow one day, every plot dries out, then each Sprinkler waters the plots beside it ready for the morning.

### 3.3 Farming verbs · Built
The context action (`E` / `Space`) acts on the tile you face:
- Untilled field → **till**.
- Tilled and empty → **plant** the selected seed.
- Growing and dry → **water** (uses 1 of the can's 10 charges; refill at the well or pond).
- Ripe → **harvest** into the Basket (10 produce; 14 with Big Basket).
- `F` **fertilises** the tilled plot you face. `R` **places** your next Fixture on untilled field ground. `U` **un-tills** an empty plot back to grass; its richness is kept for when it is tilled again.

## 4. Crops and produce · Built

| Crop | Family | Days to ripen | Price | Notes |
|---|---|---|---|---|
| Radish | Root | 1 | $1 | Quick filler |
| Parsnip | Root | 2 | $2 | |
| Carrot | Root | 3 | $3 | |
| Potato | Root | 3 | $2 | 1 in 4 harvests give a second potato |
| Kale | Greens | 2 | $2 | |
| Cabbage | Greens | 4 | $5 | |
| Strawberry | Fruit | 4 | $3 | Regrows every 2 days |
| Squash | Fruit | 3 | $4 | One of the Three Sisters |
| Bean | Field | 3 | $2 | Regrows every 2 days; one of the Three Sisters |
| Corn | Field | 4 | $3 | Regrows every 3 days; one of the Three Sisters |

**Starting Pouch (19 seeds):** 3 Radish, 4 Parsnip, 3 Kale, 2 Carrot, 2 Potato, 2 Bean, 1 Strawberry, 1 Squash, 1 Corn.

### Quality
Produce quality comes from the soil it grew in:

| Soil richness | Quality | Sale price |
|---|---|---|
| 0 | Normal | ×1 |
| 1 | Silver ★ | ×1.5 |
| 2 | Gold ★★ | ×2 |
| Iridium seed edition | Iridium ★★★ | ×3 |

Each produce's price is rounded up after the multiplier, so a Silver Radish sells for $2.

## 5. The Shipping Bin · Built

Open the bin and pick any produce from your Basket. With produce picked you can do two things.

### 5.1 Sell
Sell the picked produce for its combined price, with charm bonuses (§7) included. There is no limit on how much or how often you sell.

### 5.2 Fill an order
Each week posts **three orders**. When your picked produce is exactly what an order asks for, you can fill it. Filling pays the reward and sometimes adds a seed to your Pouch. Enter at the bin fills the first order your pick matches; if it matches none, Enter sells.

| Kind | Example | Rule | Posted when the Pouch holds |
|---|---|---|---|
| Crop | "3 Carrots" | Exactly that many of one crop (2–4) | at least 2 seeds of the crop; never more than the seeds held |
| Family | "4 Roots, Silver or better" | Exactly that many from one family, any crops (3–5) | at least 3 seeds of the family |
| Three Sisters | "Three Sisters" | One Corn, one Bean, one Squash | a seed of each |
| Variety | "4 different crops" | Exactly that many produce, each a different crop (3–5) | at least 3 different crops |

- Crop and family orders ask for **Silver or better** 1 time in 4.
- **Reward** = 4 × what the order's produce would sell for at the quality asked (averaged across the family, or across all crops, for family and variety orders), rounded up.
- **Seed gift**, 1 order in 3: a seed of the ordered crop, of a crop from the family, of one of the Three Sisters, or, for variety orders, of a crop your Pouch doesn't have yet.
- Orders are drawn from your Pouch, so each can be grown in principle. Growing it in time depends on the draw.
- **Unfilled orders lapse** at the end of the week, with no penalty. A new board comes with the new week.

### 5.3 Compost · Built
Compost turns spare seeds or produce into **fertiliser**, with 4 charges a week. A composted seed is replaced from the pile, and it stays in your Pouch. Fertilising a tilled plot raises its richness (0 → Silver → Gold) permanently.

## 6. Seed editions, Forecasts and Fixtures · Built

**Seed editions** belong to a seed card and come from Seed Packets or Forecasts:
- **Gold:** +$2 each time it is harvested.
- **Twin:** each harvest gives two produce.
- **Iridium:** its produce is always Iridium quality.
- **Perennial:** regrows every 2 days after its first harvest.

**Forecasts** are single-use, with 2 slots:
- **Rain:** waters every tilled plot now.
- **Heatwave:** every growing crop grows a day now.
- **Lightning:** the selected seed becomes Gold edition.
- **Twin Moon:** the selected seed becomes Twin edition.
- **Hard Frost:** removes the selected seed from your Pouch for good. It asks for a second press first.
- **Long Day:** +3 hours of daylight today.

**Fixtures** are placed on untilled field ground with `R`:
- **Sprinkler:** waters the 4 plots beside it every morning.
- **Scarecrow:** protects plots within 2 tiles from crows. It is not sold at present, because there are no crows; it may return with seasonal events.

## 7. Charms · Built (to be replaced by Heirlooms, §9.2)

There are 5 charm slots. Charms are bought at the Cart and sell back for half price.

| Charm | Effect | Cost |
|---|---|---|
| Early Riser | +2 hours of daylight | $50 |
| Seed Maker | 1 in 3 harvests add a copy of that seed to your Pouch | $70 |
| Big Basket | +4 Basket size, +1 seed hand size | $45 |
| Golden Hoe | Tilling costs no time; Gold-or-better produce sells for $1 more | $60 |
| Root Cellar | Roots sell for $1 more | $55 |
| Sweet Tooth | Fruit sells for $1 more | $55 |
| Lucky Clover | 1 in 4 harvests come up a quality higher (never past Iridium) | $65 |

## 8. Economy · Built

- **Income:** selling produce, filling orders, and Gold-edition harvests. You start with $10.
- **Traveling Cart**, every weekend: 2 Charms you don't own, a Sprinkler ($60), and 2 packs, each a Seed Packet ($20: choose 1 of 3 seeds, which carry an edition 35% of the time) or a Forecast Pack ($15: choose 1 of 2). After the Cart, the next week begins.
- **Tuning target:** Spring should afford one or two purchases a week, with orders about 40% of income.
- **Measured:** a simulated player over 60 farms earned about $67, $137 and $141 in the three weeks of Spring. Orders made up 60%, 40% and 34% of that, and the player bought 2–3 items a week.
- **Known gap:** from Summer on, coins pile up (about $400 by Fall), because the Cart runs out of things worth buying. The farm growth in §9.2 is meant to give money somewhere to go.

## 9. Roadmap · Planned

The cozy rebuild is in five steps, each leaving the game playable.

| Step | Contents | State |
|---|---|---|
| 1 | Remove failure: selling, the order board, five-day weeks, the looser seed hand | **Built** |
| 2 | Seasons and weather | Planned |
| 3 | Heirlooms and farm growth | Planned |
| 4 | The Almanac collection book | Planned |
| 5 | Documentation | This document; kept current from here on |

### 9.1 Seasons and weather (Step 2)
- **Seasonal crops:** each season has its own list of 6–8 crops, so the year has variety. Fall and Winter can bring trees and mushrooms.
- **Dormancy:** a crop out of season stops growing instead of withering, and wakes when its season returns.
- **Weather and events** take the Omens' slot without the threat: a rainy week, a warm spell, a market day. They bring variety, never punishment.
- **The harvest fair:** each year closes with a fair that celebrates the year (best produce, orders filled) and then carries on. It is not a reset.

### 9.2 Heirlooms and farm growth (Step 3)
- **Heirlooms** replace Charms: permanent upgrades you collect, with no slot limit and no selling. Examples: a bigger watering can, longer days, Seed Maker.
- **Farm growth:** spend coins to clear more field, lay paths and fences, and place decorations. This is the long-term money sink the economy needs.
- The Cart may move onto the map, as a visitor on a set weekday.

### 9.3 The Almanac (Step 4)
A collection book, drawn in the game's folk-almanac style: every crop at every quality, every kind of order filled, every heirloom found. It is the long-term goal.

### 9.4 Open questions
- How often should orders ask for Silver or Gold once soil improves across the farm?
- Should leftover produce carry across seasons, or be sold off at the fair?
- With no failure, does Hard Frost (permanently removing a seed) still earn its place?

## 10. Controls · Built

| Key | Action |
|---|---|
| WASD / arrows | Tap a new direction to turn in place; press again or hold to walk |
| E / Space | Context action on the facing tile |
| F | Fertilise the facing plot |
| R | Place the next Fixture |
| U | Un-till the facing empty plot |
| 1–9, Tab / click | Select a seed in hand |
| Q | Redraw the seed hand, once a day |
| Z / X | Use Forecast slot 1 / 2 |
| P | Seed Pouch |
| C | Dress your farmer (looks only) |
| H · M · N | Help · sound · music |
| Enter | Confirm the panel's main action (at the bin: fill a matching order, else sell) |
| 1–5 (Cart) | Buy a shelf item; 1–3 chooses from an open pack |
| Shift+1–5 (Cart) | Sell a charm (a second press confirms) |

Touch screens get a joystick, an action button that names what it will do, and a drawer for the side panel. The README has the details.

## 11. Art direction — Folk Almanac · Built

- Parchment ground, iron-gall ink outlines, woodcut hatching for shadow.
- Palette: parchment `#efe3c8`, ink `#2b2118`, ochre `#c08a2e`, sage `#7d8f5a`, madder `#9c3b2a`, indigo `#34466b`.
- Cards are tarot-proportioned with double rules; seed cards carry their family's colour along the foot.
- Type: EB Garamond for text and numbers, IM Fell English SC for titles.
- **Keep the HUD light.** Show numbers, swatches and glyphs; put the words in hover cards. Natural shapes (leaves, water, irregular ponds and trees) suit the style better than boxy ones.
- Everything is drawn on canvas and in the DOM, with no image assets. Sound and music are synthesised with Web Audio.
