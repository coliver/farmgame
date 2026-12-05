# Yield — Game Design Document

*A cozy, walkable farming game where your seeds are a deck of cards.*

Version 0.19.1 · 2026-12-05

A section marked **Built** describes how the game plays now. A new design is marked **Planned** until it is built, or **Proposed** while it waits for approval; there are none at present. Numbers in Built sections match [src/data.ts](src/data.ts), [src/orders.ts](src/orders.ts) and [src/almanac.ts](src/almanac.ts); if they disagree, the code wins and this document should be corrected.

---

## 1. Pillars

1. **Nothing is lost.** There is no game over, no quota to fail and no run to reset. A bad week is just a quieter week. The one exception is Reza the raccoon (§3.2), who now and then takes a single ripe crop left out overnight; a fence keeps him out.
2. **Seeds are stock.** Every kind in your Pouch that grows this season is on offer, and planting uses one. What to buy, and what to plant and where, is the day's main decision.
3. **The farm grows with you.** Soil you enrich stays rich. Heirlooms are kept for good. Cleared land stays cleared, and what you place stays where you put it until you move it. Crops caught out of season sleep rather than die. The farm you return to keeps getting better.
4. **The clock sets the rhythm, not the stakes.** The day runs in real time, as in Stardew Valley, and stops whenever a panel is open. Running out of day only sends you to bed.
5. **Goals invite; they never punish.** Weekly orders and the Almanac give you something to aim for. Missing them costs nothing.
6. **No relationships.** There is no dating, gifting or friendship system. Any characters are functional only; the farmer is the only one in the game, and the Traveling Cart just trades.

## 2. Why the design changed

Version 0.1 was a roguelike: weekly quotas you had to meet or lose the run, a poker-style scoring table at the shipping bin, and boss-like Omens. Playtesting with a simulated player showed that the two halves pulled against each other:

- **Choices came days before their payoff.** You chose what to plant days before it ripened, so the scoring hand was settled before you reached the bin. Shipping became arithmetic, not a decision.
- **The hand rankings didn't fit.** Four or five of one crop was the easiest thing to arrange, yet it paid like a rare poker hand. "Five different crops", the equivalent of a junk hand, scored well.
- **The quota made chores a chore.** Walking and watering are pleasant when nothing is at stake and tedious under a deadline. Even so, daylight almost never ran out.
- **The ending fought the farm.** Farming rewards a farm that lasts; a roguelike resets it.

The cozy direction keeps the walkable farm, the seed cards and the folk-almanac look, and drops the pressure.

## 3. Time

### 3.1 The calendar · Built
- A **day** runs from 6 am to 2 am (20 hours, 1,200 game minutes) in 14 real minutes: 7 real seconds for every 10 game minutes. The sun sets at 8 pm and the evening after is lamplit.
- A **week** is always 5 days. After the fifth night the Traveling Cart calls, then the next week begins.
- A **season** is 3 weeks: Spring, Summer, Fall, Winter, then Spring again. Each season has its own crops (§4) and weather (§6.1).
- A **year** is four seasons. After Winter's last week comes the harvest fair (§6.2), then the next year. The farm continues indefinitely.
- When a season turns, nothing is cleared. Tilled soil, its richness, fixtures and crops all stay; crops out of season sleep (§4.1).

### 3.2 A day · Built
- **The tray:** one card for each crop and edition in the Pouch that grows this season, with how many of it the Pouch holds. Planting uses one seed, and a kind drops out with its last. How much is sown in a day is limited by seeds, coins, the clock and the water to hand. In a week of Showers or Snow, every tilled plot starts the morning watered. A seed that arrives mid-day shows at once; one bought at the Cart shows the next morning.
- **The seed shelf** is at the store in town (§3.4), always stocked, and the clock stops while you shop. It sells packets of 5 for the crops in season, at about half what 5 of that crop sell for at Normal quality, and 2 more for a crop that regrows: Radish $3, Parsnip, Potato, Kale $5, Carrot $8, Strawberry $10, Cabbage $13, Melon and Pumpkin $20. Silver and Gold produce sell for more, so the margin grows with the soil.
- **Saving seed:** at the compost heap, one produce becomes one seed, with no charge. It is a poor price for the crop, so the shelf still matters.
- **A neighbour's packet:** with no seeds to plant, no crop growing, an empty basket and too little for the cheapest packet, the next morning brings a free packet of the cheapest seed in season, so a farm can never run dry for good.
- **History:** the morning draw of 7 seeds with a free redraw (`Q`) and the Seed Tin heirloom were replaced on 2026-12-01, first by picking from every seed in season, then by seed stock. A farm that owned the Seed Tin gets its $150 back.
- **The clock** runs in real time while you farm, shown in ten-minute steps. It stops while any panel is open (the bin, compost heap, Almanac, help, the Cart) and when the tab is hidden. Actions cost no clock time, but each farming action holds the farmer for its moment (about a third to half a second) before the next. Walking is in §3.5.
- **Midnight** brings a reminder. **At 2 am** you head home to bed and the day ends. You can also sleep early in the farmhouse.
- **History:** until 2026-12-02 the clock only moved when you acted: 14 hours of daylight, spent at 5 minutes a step and 10–20 an action. The simulated player ran out of daylight on 25–67% of days. In real time, even a 3-minute day never runs out for it, and its income rose about a fifth (§11).
- **Reza the raccoon:** on about 3 nights in 10 (`TUNING.rezaChance`), before anything grows, Reza comes out of the woods and takes one ripe crop that was left unharvested. A crop that regrows starts over; any other leaves the plot tilled and empty. The morning says what he took. He goes anywhere on the farm except through a fence, so plots ringed with fence are safe. The rails must join: two fences that touch only at a corner leave a gap he slips through. He only finds what was left ripe through the day; crops that ripen in the night are safe until the next night. On a night he will come, from 10 pm he sits at the farm's edge nearest his plot, just inside the woods, eyes shining in the dark: a warning to harvest or fence that crop before bed. The morning after, his paw prints cross the plot he raided, until the next night.
- **Night:** watered crops grow one day (two in a Warm spell), every plot dries out, then each Sprinkler waters the plots beside it ready for the morning. Sleeping crops do not grow.

### 3.3 The world · Built
The world is made of screens 20 × 13 tiles each, as in the early Zelda games. The road and the town are single screens with no scrolling: walking off an edge where the lane leaves slides the view to the next screen (a cut with reduced motion), and the farmer waits for it. The farm is a block of four screens, 40 × 26 tiles, and the view follows the farmer across it, stopping at its edges. From the east:

- **The farm.** Home, with the field, the bin, the compost heap, the well and the pond, in the north-west corner of the block. Its lane runs out of the west edge. The home screen is open to the east and the south, where the **east farm**, the **south farm** and the **far corner** lie, walled outside by woods. Each has a large bramble meadow for the Cart to clear (§8.1) and a landmark of its own: a **pond** on the east farm (four tiles by two, under the northern woods; it refills the can like the home pond, and freezes in Winter), an **orchard** of eight apple trees on the south farm (blossom, green apples, ripe fruit, then bare boughs; for looking at, it bears nothing to pick), and a **fallen stone shed** on the far corner, overgrown with ivy. All of them are solid, and none earns anything.
- **The road.** A trail winding through thick woods, with a signpost. The trees are solid and close, so the only way across is the long way round: four long legs up and down the screen, about 45 tiles to cross a screen 20 wide, about 10 seconds' walk. Nothing is done here; it is the walk, and a place for later things.
- **Town.** The lane runs on past the **store**, three cottages' worth of town and a fountain. The lane ends in woods at the west edge.
- **The farmhouse.** One room, twelve tiles by six inside its walls, with darkness around it. `E` at the farmhouse door, or walking on into it, goes in; walking down through the doorway in the front wall comes out onto the lane, in front of the door. The view cuts and fades up from dark each way. Inside are a hearth with a fire, a window, pegs with a coat and hat, and the **bed**: `E` at the bed asks whether to sleep. On the back wall, the **keepsake shelf** holds a small model of every keepsake earned from the Almanac (§10.2), each in its own place, whether or not it is placed outside; and the **rosette board** has a rosette for each harvest fair, newest first (the latest eight show). A rosette's ribbon is the colour of that year's best in show's quality, and its middle the crop's colour. `E` at either says what is there. The window shows the hour's sky, rain or snow; daylight falls through it onto the floor, and at night the room darkens but for the fire. The clock runs indoors.

The farm's four screens are the only ones where things can be placed (only the home screen has a field until the Cart clears the meadows on the others). A new day starts in the farmhouse, by the bed (the very first morning starts outside, at the door). Each screen is lit by the same hour and weather as the rest.

### 3.4 The store · Built
The door of the store faces the lane in town; `E` opens it and the clock stops. It is open all day and sells:

- **Seeds** by the packet, as in §3.2: packets of 5 for the crops in season, at about half what 5 of that crop sell for at Normal quality.
- **Things for the farm** (§8.2), always stocked: Sprinkler, stepping stones, fences, flower beds, bee skep, lantern, bench and scarecrow.

The Shipping Bin only sells produce and fills orders. The Traveling Cart brings Heirlooms, packs, land and works.

### 3.5 Walking · Built
The farmer walks freely, not tile by tile, as in Stardew Valley. They can stand anywhere; what bumps into things is their feet, a small box low in the figure (0.6 of a tile wide), so they slide along walls and fences, and are nudged into a gap their feet just clip, as at the lane out of the farm.

- **Speed.** 4 tiles a second. Stardew Valley's 5 pixels a frame is 4.7 tiles a second on 64-pixel tiles at 60 frames (the wiki's figure; the conversion is ours), and that felt too quick, so the farmer is a little slower. The lane and stepping stones are 15% quicker. A diagonal is no quicker than a straight line. It is one constant, `TUNING.walkSpeed`.
- **Facing.** The farmer faces the way they walk, and acts on the tile their feet are on, one step that way. Plots, crops and placed things stay on the grid.
- **Between screens.** On the farm the view follows the farmer, centred on them, and stops at the farm's edges. Where the view changes region (the farm, the road, the town) and the farmer's feet cross an edge, the view slides, and they walk on by themselves for the quarter of a second it takes, so they are fully on the new screen; keys are not heard until it stops.
- **While working.** Each farming action holds the farmer for its moment; walking waits for it, and walking off ends any pose.
- **Placing.** Nothing can be placed where the farmer's feet are, even partly.
- **The simulated player** still plans its walks tile by tile and spends the time they would take.

### 3.6 Farming verbs · Built
The context action (`E` / `Space`) acts on the tile you face:
- Untilled field → **till**.
- Tilled and empty → **plant** the selected seed.
- Growing and dry → **water** (uses 1 of the can's 10 charges, 20 with the Copper Can; refill at the well or pond).
- Growing and already watered → says how many days until it is ripe.
- Sleeping → says which season it wakes in. Nothing is spent.
- Ripe → **harvest** into the Basket (10 produce; 14 with Big Basket).
- Bramble → says the Cart can clear it (§8.1). A placed thing → names it.
- Around the farm: the farmhouse door → **go inside** (§3.2); the bed → **sleep**; the Shipping Bin → **sell** (§5); the compost heap → **compost** (§5.3); the well or pond → **refill** the can.
- `F` **fertilises** the tilled plot you face. `R` **places** the chosen thing from the shed (§8.2), and `T` chooses another. `U` **lifts** a placed thing back into the shed, **un-tills** an empty plot back to grass (its richness is kept for when it is tilled again), or **pulls up** a sleeping crop for free, leaving the plot tilled. The seed was never spent, so nothing is lost.

## 4. Crops and produce · Built

Each season has 6–8 crops; most grow in two. The Three Sisters (Corn, Bean, Squash) all grow in Summer.

| Crop | Family | Seasons | Days to ripen | Price | Notes |
|---|---|---|---|---|---|
| Radish | Root | Spring, Summer | 1 | $1 | Quick filler |
| Parsnip | Root | Spring, Winter | 2 | $2 | |
| Carrot | Root | Spring, Fall | 3 | $3 | |
| Potato | Root | Spring, Fall | 3 | $2 | 1 in 4 harvests give a second potato |
| Beet | Root | Fall, Winter | 3 | $3 | |
| Garlic | Root | Winter | 4 | $4 | |
| Kale | Greens | Spring, Winter | 2 | $2 | |
| Cabbage | Greens | Spring, Fall | 4 | $5 | |
| Leek | Greens | Fall, Winter | 3 | $3 | |
| Strawberry | Fruit | Spring, Summer | 4 | $3 | Regrows every 2 days |
| Squash | Fruit | Summer, Fall | 3 | $4 | One of the Three Sisters |
| Tomato | Fruit | Summer | 3 | $3 | Regrows every 2 days |
| Melon | Fruit | Summer | 5 | $8 | |
| Pumpkin | Fruit | Fall | 5 | $8 | |
| Bean | Field | Summer | 3 | $2 | Regrows every 2 days; one of the Three Sisters |
| Corn | Field | Summer, Fall | 4 | $3 | Regrows every 3 days; one of the Three Sisters |
| Sunflower | Field | Summer | 4 | $4 | |
| Rye | Field | Winter | 3 | $2 | Regrows every 3 days |

By season: **Spring** Radish, Parsnip, Carrot, Potato, Kale, Cabbage, Strawberry (7). **Summer** Radish, Strawberry, Squash, Tomato, Melon, Bean, Corn, Sunflower (8). **Fall** Carrot, Potato, Beet, Cabbage, Leek, Squash, Pumpkin, Corn (8). **Winter** Parsnip, Beet, Garlic, Kale, Leek, Rye (6).

**Starting Pouch (10 seeds, all Spring):** 5 Radish, 3 Parsnip, 2 Kale. It was 28 until 2026-12-02, which was more than the first days could plant. Everything else is bought at the store in town, saved at the compost heap, or comes in a season's bundle. A farm starts with three kinds, so the first week's orders are drawn from those three.

Full-size seed cards (in the Pouch, packs, the compost heap and the fair's prize) show four season marks (❀ ☀ ❦ ❅), lit for the seasons the crop grows in. The smaller cards in the hand and the Cart's seed bundle leave them out; their hover cards name the seasons. In the Pouch, seeds out of season are listed after the rest, faded.

### 4.1 Dormancy
- An unripe crop out of its season **sleeps**: it does not grow and needs no water. It wakes when one of its seasons returns, at the age it reached. A moon and a bed of straw mark it on the field.
- A **ripe** crop never sleeps, so it can be harvested in any season. A regrowing crop harvested out of season then sleeps until its season.
- A sleeping crop can be **pulled up** for free (`U`), to free the plot.

### 4.2 Season bundles
At the last Cart of each season, a **bundle** of the coming season's seeds joins the Pouch: one of each of its crops the Pouch lacks, then more of its crops at random until the Pouch holds **15 seeds** for that season, and never fewer than **4 seeds** in all. The Cart shows the bundle above its shelf.

### 4.3 Quality
Produce quality comes from the soil it grew in:

| Soil richness | Quality | Sale price |
|---|---|---|
| 0 | Normal | ×1 |
| 1 | Silver ★ | ×1.5 |
| 2 | Gold ★★ | ×2 |
| Iridium seed edition | Iridium ★★★ | ×3 |

Each produce's price is rounded up after the multiplier, so a Silver Radish sells for $2. The Lucky Clover (§9) sometimes lifts a harvest one step, which is the other way to Iridium.

## 5. The Shipping Bin · Built

Open the bin and pick any produce from your Basket. With produce picked you can do two things.

### 5.1 Sell
Sell the picked produce for its combined price, with heirloom bonuses (§9) and a Market week's $1 included. There is no limit on how much or how often you sell.

**Sell all** sells the whole Basket, whatever is picked. It first shows the count and the total and waits for a yes (the button or Enter). Esc, "Keep them" or any other click calls it off.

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
- **Seed gift**, 1 order in 3: a seed of the ordered crop, of a crop from the family, of one of the Three Sisters, or, for variety orders, of a crop of the season your Pouch lacks (any of the season's crops if it lacks none).
- Orders are drawn from your Pouch's seeds **in season**, so each can be grown in principle. Growing it in time is up to you. Gift seeds are always of the season's crops.
- Family and variety rewards are averaged over the season's crops. Heirlooms and a Market week don't change what an order pays.
- **Unfilled orders lapse** at the end of the week, with no penalty. A new board comes with the new week.

### 5.3 Compost · Built
At the compost heap, a seed or produce from your Basket turns into **fertiliser**, with 4 charges a week. A composted seed is gone. Fertilising a tilled plot raises its richness (0 → Silver → Gold) permanently.

## 6. Weather and the harvest fair · Built

### 6.1 Weather
Every week has a weather, drawn when the week begins and shown as a glyph beside the week's name (its words are in the hover card). Touch screens hide that line, so there the weather shows only on the farm and in a message as the week begins. Weather never does harm. A farm's first week is always Fair.

| Weather | Effect | Spring | Summer | Fall | Winter |
|---|---|---|---|---|---|
| ☀ Fair | Nothing out of the ordinary | 4 | 4 | 4 | 3 |
| ☂ Showers | Rain waters every tilled plot each morning | 3 | 1 | 2 | |
| ☼ Warm spell | Watered crops grow two days a night | 1 | 2 | | |
| ◷ Long days | The clock runs slower: two more hours every day | | 2 | | |
| ⚑ Market week | Every produce sells for $1 more at the bin | 1 | 1 | 3 | 1 |
| ❅ Snow | Every tilled plot is damp each morning | | | | 4 |

The numbers are relative odds within each season. On the farm, Showers fall as a light drizzle, Snow thickens Winter's flakes, a Warm spell hangs an amber haze, Long days a golden one, and a Market week strings bunting from the farmhouse.

### 6.2 The harvest fair
After the last week of Winter, before the Cart, the **harvest fair** celebrates the year:
- Five rosettes: coins earned (Gold-edition harvests included), produce harvested, orders filled, kinds of crop grown (out of 18), and entries new to the Almanac (§10).
- **Best in show:** the finest produce harvested that year, judged by its sale price.
- **A prize:** choose one of three Spring seeds, each with an edition. A prize not chosen at the fair waits at the Cart.

Then the year's tally starts again and the farm carries on into Spring. Nothing is reset.

### 6.3 The harvest feast · Built
At each fair you may host one feast. It earns nothing, and skipping it costs nothing.

| Feast | Cost | On the farm for the first week of Spring |
|---|---|---|
| Supper | $1,000 | Lanterns |
| Feast | $4,000 | Lanterns and bunting |
| Grand feast | $10,000 | The same, with fireworks at dusk |

Every feast leaves a pennant under the farmhouse eave, coloured by its size; the newest twelve show. On the fair screen, `Q` `W` `E` host one on a second press, and a click or tap hosts at once. Hosting sets off a shower of leaves.

**Measured** (`npm run sim -- --weeks 96`, 200 farms, with the large meadows bought first): hosting the largest feast it can once every work is built, the simulated player's first is at the week 96 fair on 141 of 200 farms, and a Grand feast is still beyond it. (Before the large meadows were on offer they were weeks 72 and 84.)

## 7. Seed editions and Forecasts · Built

**Seed editions** belong to a seed card and come from Seed Packets, Forecasts or the fair's prize:
- **Gold:** +$2 each time it is harvested.
- **Twin:** each harvest gives two produce.
- **Iridium:** its produce is always Iridium quality.
- **Perennial:** regrows every 2 days after its first harvest.

**Forecasts** are single-use, with 2 slots:
- **Rain:** waters every tilled plot now.
- **Heatwave:** every growing crop grows a day now (sleeping crops excepted).
- **Lightning:** the selected seed becomes Gold edition.
- **Twin Moon:** the selected seed becomes Twin edition.
- **Hard Frost:** removes the selected seed from your Pouch for good. It asks for a second press first.
- **Long Day:** the clock stands still for three hours (about two real minutes).

## 8. The homestead · Built

The store's **For the farm** shelf is always stocked and can be bought from as often as you like. It is where coins go once the seeds and heirlooms are settled. The Cart clears the meadows.

### 8.1 The meadows
Bramble grows in five places. The two **small meadows** are at either end of the home field, three columns by six rows each, with a tree or two in each. The three **large meadows** are out on the farm's other screens, ten columns by seven rows each (70 plots): the **far east meadow** on the east screen, the **south meadow** and the **corner meadow**. The bramble is solid, and drawn in the season's colours: blossom in Spring, berries in Summer and Fall, bare canes over snow in Winter.

The Cart clears them in a fixed order, one on offer at a time:

| Meadow | Cost | Plots | Soil when cleared |
|---|---|---|---|
| West | $800 | 18 | plain |
| East | $1,500 | 18 | plain |
| Far east | $3,000 | 70 | Silver |
| South | $4,500 | 70 | Silver |
| Corner | $6,500 | 70 | Silver |

Cleared, a meadow is field like the rest, and the field's double rule widens to take in the small ones; each large meadow gets a rule of its own. The large meadows start as Silver-grade soil, a reason to walk out to them (a plot can still be enriched to Gold). The large prices were set with the simulator (§11): it buys them in weeks 29, 38 and 48, after the small meadows and every Sprinkler and before the works, so they are the coin sink between the two.

### 8.2 Things to place
Bought things wait in **the shed**, shown as small pictures in the side panel with how many are left. `R` places the chosen kind on the grass or untilled field you face, if nothing stands there and it is not the lane; `T` (or a click) chooses another kind. `U` lifts a placed thing back into the shed. Placing and lifting hold nothing up, so a layout can be changed freely.

| Thing | Cost | Notes |
|---|---|---|
| Sprinkler | $100 | Waters the 4 tilled plots beside it every morning. The only working fixture |
| Stepping stones | $10 for 5 | Walkable. You walk faster on them, as on the lane |
| Fence | $15 for 5 | Rails join to the fence beside it, across and down. A ring of fence keeps Reza the raccoon off the crops inside |
| Flower bed | $20 | Tulips, then marigolds and daisies, asters, and hellebores in snow |
| Bee skep | $35 | Bees loop about it by day from Spring to Fall |
| Lantern | $25 | Lights at dusk |
| Bench | $30 | |
| Scarecrow | $25 | There are still no crows; it keeps an eye on things |

The Almanac's keepsakes (§10) go in the shed too, and are placed and lifted the same way. The Cart doesn't sell them.

All but the stepping stones are solid. A thing on the field keeps that plot from being tilled until it is lifted. Fences and the rest can wall the farmer in, but whatever is in front of you can always be lifted, so it never traps you.

### 8.3 Works · Built
Great improvements to the farm, bought at the Cart a stage at a time, from the first Cart on. They earn nothing and save no time. They change only the pond, the farmhouse, the lane and the tree border, so nothing you have placed moves.

| Work | Stage 1, $1,000 | Stage 2, $2,500 | Stage 3, $5,000 |
|---|---|---|---|
| Pond | Ducks paddling | Jetty and rowing boat | Willow trailing in the water |
| Farmhouse | Climbing roses | Thatched roof | Dovecote with doves in flight |
| Lane | Cobbles | Gates at both ends | Lamps that light at dusk |
| Woodland edge | Blossom and autumn colour | Owl and nesting birds | Old oak with a rope swing |

- The Cart's third row, **Works**, shows the next stage of each. Keys `Q` `W` `E` `R` buy them, on a second press, since two of those keys also walk and act on the farm. A click or tap buys at once.
- The woodland edge's blossom trees and the owl's stump are solid, since along the farm's open east and south edges no real tree stands under them.
- All twelve cost $34,000. **Measured** (`npm run sim -- --weeks 96`, 200 farms): the simulated player builds the cheapest stage it can once everything lasting is owned. Median weeks, with the $14,000 of large meadows bought first: four stages built by week 54, eight by 67, every work by 91 (on 162 of 200 farms). Before the large meadows, every third stage was done by week 66.

## 9. Heirlooms · Built

Heirlooms are permanent: there is no slot limit and they are never sold. The Cart offers **two you don't own** each week, until you own them all.

| Heirloom | Effect | Cost |
|---|---|---|
| Early Riser | Wake at 4 am: two more hours every day | $240 |
| Horn of Plenty | 1 in 8 harvests give one more produce, if the Basket has room | $330 |
| Big Basket | +4 Basket size | $180 |
| Golden Hoe | Tilling turns three plots in a row; Gold-or-better produce sells for $1 more | $270 |
| Lucky Clover | 1 in 4 harvests come up a quality higher (never past Iridium) | $300 |
| Copper Can | The watering can holds 20, and arrives full | $180 |
| Root Cellar | Roots sell for $1 more | $210 |
| Kitchen Garden | Greens sell for $1 more | $210 |
| Sweet Tooth | Fruit sells for $1 more | $210 |
| Threshing Floor | Field crops sell for $1 more | $210 |

All ten cost $2,340. They replace the Charms of earlier versions, which had 5 slots, cost $45–70 and sold back for half; a farm saved with Charms keeps them as Heirlooms.

The Horn of Plenty replaces **Seed Maker** (a copy of the harvested seed, 1 harvest in 3). A simulated player earned *less* with it: in a year the copies grew the Pouch from about 51 seeds to 205, of lower average value. A farm that had Seed Maker gets the Horn.

## 10. The Almanac · Built

A collection book in the game's folk-almanac style: every crop at every quality, every kind of order filled, every heirloom found. It is the long-term goal. It is read for free, on the farm, with `B` or its button.

### 10.1 Entries
Ninety, on three pages:

| Page | Entries | Written when |
|---|---|---|
| Crops | Each of the 18 crops at Normal, Silver, Gold and Iridium (72) | Harvested |
| Orders | A stamp for each: a single-crop order, each of the four families, Three Sisters, different crops (7) | An order of that kind is filled |
| Heirlooms | The 10 heirlooms (10) | Bought |

- **A higher quality fills the lower marks.** Enriched soil stays rich, so a Normal mark would otherwise get harder to earn as the farm improves.
- A new entry shows a notice in the corner (above any open panel), sounds a stamp, and dots the book's button until the book is next closed. New entries are ringed in the book, and it opens at the first page that has one.
- Each entry keeps the season and year it was first found. Crops count how many have been harvested.

### 10.2 Keepsakes
Completing a set puts a keepsake in the shed, once. Keepsakes are decoration and earn nothing.

| Complete | Keepsake | Typical week |
|---|---|---|
| Every crop found | Sundial, whose shadow goes round with the day | 10 |
| Every heirloom | Heirloom chest | 10 |
| Every crop at Silver | Birdbath | 17 |
| Every order stamp | Market stall | 22 |
| Every crop at Gold | Corn dolly | 30 |
| Every crop at Iridium | Weathervane | 65 |

### 10.3 The book
- Three pages, turned by tab, `←` `→` (or `A` `D`) or `1`–`3`. A count and a bar show how full the book is.
- Crops are drawn plates with four quality seals; unfound ones are faint ink silhouettes. Orders are wax seals pressed with their crops; heirlooms sit in oval gilt frames.
- Each page shows its keepsakes along the foot, in silhouette until earned, with how far each set has got.
- Words stay in hover cards, which say when something was found or how to find it. On a touch screen a tap writes them under the page.

### 10.4 One book per farm
A new farm starts a new book. A farm saved before the Almanac gets one begun from what it can still show: its heirlooms, the produce in its Basket, this year's crops and best in show (and the year at the fair, if saved there), and the orders filled this week. Those entries are marked as found before the book was begun, count for no year, and complete keepsakes like any others. Harvest counts start from then. Older finds were never recorded.

### 10.5 Pacing
**Measured**: the simulated player (§11) on 200 farms over six years. It doesn't seek out missing entries, so a person who does would probably finish sooner.

- A median of 26 entries by week 4, 68 by the end of year 1, 82 after year 2 and 86 after year 3.
- The weeks in §10.2 are medians over all 200 farms, a farm still waiting counting as later than any that has the keepsake. Within six years the Birdbath came to 196 of them, the Market stall to 190, the Corn dolly to 187 and the Weathervane to 125.
- `npm run sim -- --weeks 72` plays these farms. Its milestone list takes each median among only the farms that got there, so some read sooner: the Weathervane at week 53, not 65.
- 120 farms filled the whole book within the six years, half of all farms by week 65. Iridium is the slow part.

## 11. Economy · Built

- **Income:** selling produce, filling orders, and Gold-edition harvests. You start with $10 and a Rain Forecast.
- **Traveling Cart**, every weekend: 2 Heirlooms you don't own and 2 packs, each a Seed Packet ($20: choose 1 of 3 seeds of the season the next week falls in, which carry an edition 35% of the time) or a Forecast Pack ($15: choose 1 of 2). Below them, the next meadow to clear (§8.1) and the works (§8.3). The store in town (§3.4) sells the rest of the homestead stock. After the Cart, the next week begins.
- **Tuning target:** Spring should afford one or two purchases a week, with orders about 40% of income.
- **Measured** (Step 2): a simulated player over 40 farms earned a median of about $70, $170 and $210 in the three weeks of Spring, $205–250 a week in Summer, $240–280 in Fall and $200–230 in Winter. Orders made up 60% of the first week's income, then 17–40%. The first year closed with about $1,300 in the purse.
- The player pulled up sleeping crops whenever it ran out of empty plots. A version that never did had nearly the whole field asleep by the second Winter, and earned under $75 a week. This is why pulling up is free.
- **Money sinks** (Step 3): the heirlooms ($2,490 in all), the two small meadows ($2,300), Sprinklers, and decoration without limit. Before Step 3 the first year closed with about $1,300 unspent, because the Cart ran out of things worth buying from Summer on.
- **Measured** (Step 3): a simulated player ([sim/](sim/), `npm run sim -- --no-works`, which leaves out Step 6) on 200 farms buys heirlooms as soon as it can, then the meadows, then up to 12 Sprinklers, and never buys decoration. Medians:

| | Result |
|---|---|
| Income, Spring weeks 1–3 | $71, $181, $220 |
| Income, a week in Summer / Fall / Winter of year 1 | $226–387 / $262–427 / $235–332 |
| Heirlooms bought a week in Spring, weeks 1–3 | 0, 0.8, 0.9 |
| All 11 heirlooms · west meadow · east meadow · 12 Sprinklers | week 11 · 13 · 16 · 21 |
| Income, year 1 / year 2 | $3,346 / $6,087 (buying nothing: $2,361 / $2,918) |
| Coins at the end of year 1 / year 2 | $356 / $2,807 |
| Orders' share of income | 56%, 36%, 27% in Spring; 13–15% in the second Summer |

- Buying Sprinklers before the meadows instead (`--order sprinklers --no-works`) places all 12 by week 16, owns every heirloom by week 13, and ends year 2 with $3,516.
- In week 1 nothing lasting is affordable (the player has about $80): the first Cart is for packs and decoration.
- **Meadows earn nothing by themselves.** The extra ground spreads the same seed hand and working time thinner, and the simulated player earned slightly less with it ($6–13 a week). With Sprinklers on every plot it earned $9 a week more. They are bought for room, not return.
- **The large meadows** (the simulated player now walks the whole farm, and refills at the east pond): bought in weeks 29, 38 and 48, ahead of the works. On a new farm they add about $105 a week (±8) for $14,000, a payback of 134 weeks; on a farm that has everything else, taking them away raised a 12-week income by $62 (±18), because the walk out to them costs more daylight than their Silver soil returns. They are a place to put coins and room to decorate, not a way to earn, which is what the prices are for. Year 2 income is unchanged at $5,589 (was $5,555), and later years are $7,531, $8,245 and $8,919.
- **Value of each heirloom**, in extra income a week, on a new farm and on a fully developed one: Horn of Plenty $20 and $38; Lucky Clover $22 and $38; Big Basket $15 and $36; Sweet Tooth $12 and $26; Golden Hoe $6 and $11; Kitchen Garden $4 and $7. At these prices most pay for themselves in 5–25 weeks. The slowest are Kitchen Garden (30–54), Golden Hoe (25–44), Threshing Floor on a new farm (33) and the Copper Can once Sprinklers are down (45). These figures, and the others in this section, are from before seeds stopped being drawn at random (2026-12-01). The simulated player now buys packets, plants the seed that pays most a day, stops at 28 crops needing hand watering, and builds every work at about week 84 (before week 72), so treat them as needing a re-run.
- Without Step 6, every lasting purchase is made by about week 21, and a median of about $39,000 has gathered after six years.
- **Measured** (real-time day, 2026-12-02): `npm run sim` on 200 farms, 14-minute day. Year 1 median income $3,485 (was $2,884 with spent daylight), year 2 $6,127 (was $5,089). First heirloom in week 2 (was 3), east meadow week 18 (was 20), 12 Sprinklers by week 22 on 185 of 200 farms (was week 24 on 70). Days of 3, 5, 8, 10 and 14 minutes gave identical results: the simulated player, with a quarter-second pause per action, never runs out of day. Only a 1-minute day binds.
- **Measured** (Step 6): works (§8.3) and feasts (§6.3) take those coins. Income is unchanged, since neither earns. Median coins at the end of years 2 to 8: $448, $1,341, $2,295, $2,611, $1,942, $2,537 and $3,731.
- **Still open:** a year's income passes the Grand feast's $10,000 in about year 6 and reaches $11,270 in year 8, so coins begin to gather again, slowly.

## 12. Roadmap

The cozy rebuild was planned in five steps, each leaving the game playable. All are built. Step 6 gives coins a lasting use.

| Step | Contents | State |
|---|---|---|
| 1 | Remove failure: selling, the order board, five-day weeks, the looser seed hand | **Built** |
| 2 | Seasons and weather: seasonal crops, dormancy, season bundles, weekly weather, the harvest fair | **Built** |
| 3 | Heirlooms and farm growth: heirlooms, the meadows, things to place | **Built** |
| 4 | The Almanac collection book | **Built** |
| 5 | Documentation | This document; kept current from here on |
| 6 | Works and the harvest feast | **Built** |

### 12.1 Seasons and weather (Step 2)
Built: see §4 and §6. Trees and mushrooms for Fall and Winter were left out; orchard trees may come with farm growth.

### 12.2 Heirlooms and farm growth (Step 3)
Built: see §8 and §9. Left out for now: the Cart moving onto the map as a weekday visitor, and orchard trees.

### 12.3 The Almanac (Step 4)
Built as proposed: see §10. Left out: pages for weather, seed editions and decorations; rewards that earn; and one book spanning every farm. One addition: a farm that gets its book late is also given stamps for the orders filled that week.

### 12.4 Works and the harvest feast (Step 6)
Built as planned: see §8.3 and §6.3. One change: the keys ask for a second press. It answers what coins buy once everything lasting is owned. An orchard was set aside, because fruit would earn and make coins gather faster. The Almanac then had 90 entries; the Seed Tin's removal made it 89.

### 12.5 Open questions
- Should a large meadow earn more than it costs the walk? At $14,000 they pay back in about 134 weeks, and on a farm with everything the walk out costs more than the Silver soil brings. If they should feel worth the trip, they need better soil, a Sprinkler discount, or a crop only they grow.
- Are the large meadows' starting Silver soil and their distance enough of a reason to clear them, or should each screen have more to it?
- Walking is quick, so the three screens cost about 20 seconds a day in town trips; the day does not run short. Should the farmer walk slower, the field grow, or the world grow past the town?
- What else is in town (a place to sell, a noticeboard for orders, a tool shop), and what lies past the road in other directions?
- Should the store close at night, or keep its hours with the day?
- How often should orders ask for Silver or Gold once soil improves across the farm?
- Should leftover produce carry across seasons, or be sold off at the fair? (It carries over at present.)
- Should the fair judge anything else, such as a Gold produce of every family, now that it only reports?
- A Warm spell doubles a week's growth. Is it too generous once coins have somewhere to go?
- With no failure, does Hard Frost (permanently removing a seed) still earn its place?
- Orders fall well short of 40% of income once the farm grows. Should the board, or its rewards, grow with the farm?
- Should cleared meadows come with a reason to farm them, such as soil that starts rich?
- Seeds now cost coins and a farm starts with 10 of them and $10. Is that enough for a first day, and when does the first trip to town come? The sim made it a median week 1 income of $96, against $146 with 28 seeds.
- Should decorations do anything at all (bees nudging nearby Fruit, a bench as a place to end the day), or stay purely for looks?
- Is a third piece of land worth having, such as an orchard north of the lane?
- Iridium makes the last stretch of the Almanac long, with chance deciding much of it (an Iridium seed, or the Lucky Clover on a Gold harvest). Should there be a surer way?
- Should the Almanac have more pages once these are full?
- Income outgrows the Grand feast from about year 6. Is a larger feast, or more works, worth having?
- Should works and feasts be recorded in the Almanac?
- With free walking at Stardew's speed, is 4 tiles a second right for screens this size? It is one constant to change.
- With a real-time day, time rarely runs short, so Early Riser, Long days, the Long Day forecast, stepping stones and the Golden Hoe's tilling save something that is seldom scarce. Should they do something else?
- Is 14 minutes right for a farm this size, or should the clock run faster? A person is slower than the simulated player, so playtesting should decide.

## 13. Controls · Built

| Key | Action |
|---|---|
| WASD / arrows | Walk, in any of eight directions; the farmer faces the way they go |
| E / Space | Context action on the facing tile |
| F | Fertilise the facing plot |
| R | Place the chosen thing from the shed |
| T / Shift+T | Choose what R places |
| U | Lift a placed thing, un-till the facing empty plot, or pull up a sleeping crop |
| 1–9, Tab / Shift+Tab, click | Select a seed |
| Z / X | Use Forecast slot 1 / 2 |
| P | Seed Pouch |
| B | Open the Almanac. In it, arrows, A D or 1–3 turn the pages; B, Enter or Esc close it |
| C | Dress your farmer (looks only) |
| H · M · N | Help · sound · music |
| Esc | Close a panel, call off Sell all, or skip a pack |
| Enter | Confirm the panel's main action (at the bin: say yes to a waiting Sell all, else fill a matching order, else sell; at the fair: on to the Cart) |
| 1–3 (fair) | Choose the prize seed |
| Q W E, twice (fair) | Host a feast |
| Q W E R, twice (Cart) | Build the next stage of a work |
| 1–4 (Cart) | Buy a shelf item; 1–3 chooses from an open pack |
| Shift+1–9 (Cart) | Buy for the farm: a meadow, or something to place |

Touch screens get a joystick, an action button that names what it will do, and a drawer for the side panel, ☰ Satchel, with the Almanac at its head. The README has the details.

## 14. Art direction — Folk Almanac · Built

- Parchment ground, iron-gall ink outlines, woodcut hatching for shadow.
- Palette: parchment `#efe3c8`, ink `#2b2118`, ochre `#c08a2e`, sage `#7d8f5a`, madder `#9c3b2a`, indigo `#34466b`.
- Cards are tarot-proportioned with double rules; seed cards carry their family's colour along the foot.
- Type: EB Garamond for text and numbers, IM Fell English SC for titles.
- Each season repaints the farm: grass, foliage, bramble, flower beds and falling motes.
- The Almanac's pages are the same parchment: pressed specimens, wax seals and gilt frames.
- The farmer can be dressed (skin, hair, hair style, hat, smock, trousers). Looks only, kept across farms.
- **Keep the HUD light.** Show numbers, swatches and glyphs; put the words in hover cards. Natural shapes (leaves, water, irregular ponds and trees) suit the style better than boxy ones.
- Everything is drawn on canvas and in the DOM, with no image assets. Sound and music are synthesised with Web Audio.
