# Yield

A cozy, walkable farming game where your seeds are a deck of cards. Plant, tend and harvest, sell at the bin, fill the week's orders and, over the seasons, fill your Almanac. There is no losing. Drawn in a folk-almanac style, entirely on canvas and DOM with no image assets.

**[Play it in your browser](https://coliver.github.io/farmgame/)**

![The farm at 10:30 am on a summer morning: tomatoes, corn, melons, beans and sunflowers growing in the tilled field, with two Sprinklers, a scarecrow, stepping stones, a fence, two flower beds, a bench, a bee skep and a lantern; every tree, building and placed thing casting its own shape of shadow down and to the left; bramble still covering both meadows; the farmer at the top of the field, tagged "E Tomato: ripe in 1 day"; wooden plaques floating over the field: the clock at the top; the can, purse and the buttons for the Almanac, help, farmer, sound and music at the top right; the week's three orders, Forecasts and the basket under them; and the seed hand at the bottom left](docs/screenshot.webp)

Design, roadmap and the reasons Yield moved from a roguelike to a cozy game: [GDD.md](GDD.md). This repository holds the playable prototype.

## Quick start

Needs Node.js 20, or 22 or newer (developed on Node 24). On a computer the game wants a keyboard and a window at least 900 pixels wide; phones and tablets play it sideways.

```sh
npm install
npm run dev        # play at http://localhost:5173
```

| Command | Does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Typecheck, then production build into `dist/` |
| `npm run build:single` | Typecheck, then build the whole game into one file, `dist-single/yield.html`, that opens from disk with a double-click and plays offline |
| `npm test` | Run all tests |
| `npm run coverage` | Run tests with coverage; fails below 90% for branches, statements, functions or lines. HTML report in `coverage/` |
| `npm run sim` | Play 200 simulated farms for two years and report income, coins, when things are bought and how the Almanac fills |
| `npm run sim -- value` | Measure what each heirloom, meadow and the Sprinklers add to a week's income (about 9 minutes on 12 cores) |
| `npm run perf -- --windows` | Time frames across scenes and window sizes in the Windows Chrome on the real GPU, with the dev server up. `--throttle 4` stands in for a phone; `--out a.json`, then `--compare a.json b.json`; `--profile "farm, all grown"` lists the hot functions |

The fonts ship with the game (from the `@fontsource` packages), so it needs no network: EB Garamond for all text and numbers, and IM Fell English SC for titles.

Every push to `main` runs the tests, builds the game and publishes it to GitHub Pages ([.github/workflows/pages.yml](.github/workflows/pages.yml)). A failing test or build leaves the published version as it was.

## How to play

1. **Seeds are stock.** The tray offers every kind in your Pouch that grows this season, with how many you hold, and planting uses one. Buy more by the packet at the store in town, a walk west along the lane (a packet is 5 seeds, for about half what they would fetch grown; the clock stops while you shop), or save a seed from produce at the compost heap. Walk to the field, till a plot, plant a seed and water it every day it is growing. If you ever have no seeds, nothing growing, nothing to sell and too little for a packet, a neighbour leaves one by the gate.
2. **The clock runs in real time.** A day runs from 6 am to 2 am in 14 real minutes, as in Stardew Valley, and stops whenever a panel is open. The sun sets at 8 pm; at 2 am you head home to sleep, or go in at the farmhouse door and sleep early in your bed. You wake there each morning, and walk out through the doorway. A tag at the tile you face says what `E` will do there.
3. **Sell anything.** Harvested produce goes into your Basket. At the Shipping Bin, pick any produce and sell it, or use **Sell all** to empty the Basket once you confirm. Each crop has a price; Silver sells for 1.5×, Gold 2×, Iridium 3×. Sort the cards by harvest order, crop, family, quality or price.
4. **Fill orders.** Each week posts three orders, such as "3 Carrots", "4 Roots, Silver or better", "Three Sisters" or "4 different crops". Pick exactly what one asks for and fill it at the bin for about four times what the produce would sell for, and sometimes a new seed. Unfilled orders lapse quietly at the end of the week.
5. **Visit the Traveling Cart.** Every week runs 5 days; then the Cart calls with two Heirlooms, two packs (Seed Packets or Forecast Packs), land to clear, and Works.
6. **The world is made of screens.** The farm is four screens (40 × 26 tiles) and the view follows you across it. Its lane leaves by the west edge, and walking off it slides to the next screen: a road, then the town, with its store. Only the farm can be grown on or built on. Out on it, the east screen has a second pond (it fills your can too), the south an orchard, and the far corner a fallen stone shed.
7. **Make the farm your own.** The Cart can clear the bramble meadows for more ground, two beside the field and three large ones out on the east, south and far-corner screens, whose soil starts as Silver, and the store in town sells Sprinklers, stepping stones, fences, flower beds, a bee skep, lanterns, benches and a scarecrow. Place them with `R` on grass or untilled field; `U` lifts one back into your shed whenever you like, for nothing. You walk faster on stepping stones, as on the lane.

**Reza the raccoon** comes by some nights and takes one ripe crop left out unharvested. On a night he will come, you can spot him after 10 pm at the farm's edge, eyes shining, and the morning after his paw prints cross the plot he raided. Ring your crops with fence to keep him out; the rails must join, as he slips through a corner gap.

**Works** are for the coins left over. The Cart builds improvements a stage at a time, $1,000, then $2,500, then $5,000: ducks, a jetty and a willow for the pond; roses, thatch and a dovecote for the farmhouse; cobbles, gates and lamps for the lane; blossom, an owl with nesting birds and an old oak with a swing around the edge. They earn nothing.

**The harvest feast** can be hosted once at each fair: a Supper ($1,000), a Feast ($4,000) or a Grand feast ($10,000). Lanterns, then bunting, then fireworks at dusk deck the farm for the first week of Spring, and a pennant stays on the farmhouse.

**Heirlooms** are kept for good: no slots, no selling. Ten of them, from an earlier start and a bigger watering can to now and then an extra produce and a better price for each family of crop.

**Forecasts** are single-use cards, two at a time (`Z` and `X`): Rain, Heatwave and Long Day change the day; Lightning and Twin Moon give the selected seed an edition; Hard Frost removes it from the Pouch for good.

**Seed editions** make a seed special: Gold pays $2 at each harvest, Twin gives two produce, Iridium always grows Iridium quality, and Perennial regrows.

**Compost** unwanted seeds or produce (4 charges a week) for fertiliser. Fertilised soil grows Silver, then Gold, produce.

**Seasons** last three weeks, and each has its own 6–8 crops. A crop caught out of season doesn't wither: it sleeps in the ground (a moon marks it) and wakes when its season comes round, or you can pull it up for free with `U`. Each new season brings a bundle of its seeds, shown at the last Cart of the season before.

**Weather** changes each week and never does harm: Showers or Snow water the field for you, a Warm spell grows crops two days a night, Long days slow the clock, and a Market week pays $1 more for every produce. The week's glyph sits beside its name in the top bar.

**The Almanac** (`B`) is the long game: a book of every crop at every quality, every kind of order you fill and every heirloom, 89 entries in all. A higher quality fills the lower marks too. Open it with `B` or the book button (on a touch screen, from ☰ Satchel). A new entry stamps a notice and dots the button, and hovering or tapping anything in the book says when you found it or how to. Complete a set and a keepsake, for decoration only, waits in your shed: a sundial, a birdbath, a corn dolly, a weathervane, a market stall or an heirloom chest.

**The harvest fair** closes each year after Winter: the year's coins, harvests, orders, kinds of crop and new Almanac entries as rosettes, best in show, and a prize seed with an edition. Then the farm goes on, for as long as you like.

### Versions

The game uses [semantic versioning](https://semver.org): `MAJOR.MINOR.PATCH`, in `package.json`. Before 1.0 a **minor** bump (0.10.0 to 0.11.0) is a new feature or a change to how the game plays, and a **patch** bump (0.10.0 to 0.10.1) is a fix or a tuning change such as a price or a speed. The number and the commit it was built from show on the title page and in Help (`v0.10.1 · 1a2b3c4`; a `*` means uncommitted changes). The GDD's header carries the same number, and a test keeps the two in step. Bump it in the pull request that changes the game, with `npm version <number> --no-git-tag-version`. The save format has its own number inside the save, and is not this version.

### Saving

The farm saves automatically after every action, so you can close or reload the page and pick up where you left off. One farm is kept, in the browser's local storage. It belongs to that browser and address: another browser, or the dev server on a different port, starts its own. **New farm** (in Help, or the touch menu) starts over, with a blank Almanac. Farms saved before seasons carry on, with crops already in the ground sleeping if they're out of season. Farms saved with Charms keep them as Heirlooms (Seed Maker becomes the Horn of Plenty), and unplaced fixtures wait in the shed. A farm saved before the Almanac gets one begun from its heirlooms, Basket, this year's crops and this week's filled orders. A farm saved before fairs were recorded gets a plain rosette for each fair it has held. Saves from the earlier quota version can't be read and start a new farm.

### Controls

| Key | Action |
|---|---|
| `WASD` / arrows | Walk, in any of eight directions; the farmer faces the way they go |
| `E` / `Space` | Till, plant, water, harvest, or use what you face (door, bed, bin, compost, well, pond) |
| `F` | Fertilise the plot you face |
| `R` | Place the chosen thing from your shed on the grass or untilled field you face |
| `T` / `Shift+T` | Choose what `R` places (or click it in the shed) |
| `U` | Lift what you placed back into the shed; turn an empty tilled plot back to grass; or pull up a sleeping crop |
| `1`–`9`, `Tab` / `Shift+Tab` | Select a seed (or click it) |
| `Z` / `X` | Use Forecast slot 1 / 2 (or click it). Hard Frost asks for a second press before it removes a seed |
| `P` | Seed Pouch |
| `B` | The Almanac. `←` `→`, `A` `D` or `1`–`3` turn its pages; `B`, `Enter` or `Esc` close it |
| `C` | Dress your farmer, from the farm or the title page: skin, hair, hair style, hat, smock, trousers (looks only, remembered between farms) |
| `H` | Help |
| `M` | Sound on / off (remembered between visits) |
| `N` | Music on / off (remembered between visits) |
| `Enter` (main or numpad) | Confirm: begin, sleep, leave the fair or the Cart; at the bin, fill the order the picked produce matches, or sell it, or say yes to Sell all |
| `Esc` | Close a panel, call off Sell all, or skip a pack |

At the harvest fair, `1`–`3` chooses the prize seed, and `Q` `W` `E`, pressed twice, hosts a feast.

At the Traveling Cart:

| Key | Action |
|---|---|
| `1`–`4` | Buy that shelf item (or choose from an open pack: `1`–`3`) |
| `Shift`+`1`–`9` | Buy that item for the farm: a meadow to clear, or something to place |
| `Q` `W` `E` `R`, pressed twice | Build the next stage of a work |
| `Enter` | Leave for the next week |

#### On a phone or tablet

Touch screens (detected with the CSS `pointer: coarse` media query) get a landscape layout; held upright, the game asks you to turn the device. The field fills the height of the screen, and:

- **Drag anywhere on the left** to bring up a joystick ([nipplejs](https://github.com/yoannmoinet/nipplejs)). A small push turns you to face a tile; a full push walks.
- **The big button on the right** does what `E` does, and names it ("Water Kale, 10 min").
- **Fertilise, Place, Lift, Un-till and Pull up** buttons appear above it when there is something for them to do.
- **Seed cards** along the bottom, with how many you hold: tap to select. The round button beside them opens the Pouch.
- **☰ Satchel** opens a drawer with the Almanac at its head (tap anything in the book to read about it), then the heirlooms, Forecasts (tap to use), the shed (tap to choose what to place) and the basket, and buttons for the Pouch, help, sound, music, your farmer and a new farm. The week's orders stay in the top bar as little crop pictures and their pay.

On any panel, `Tab` moves between its buttons and cards, and `Enter` or `Space` presses the one in focus. On the farm, `Tab` cycles the seed hand instead.

## Prototype contents

18 crops across four seasons · 6 kinds of weather · the harvest fair · 4 kinds of order · 10 Heirlooms · 6 Forecasts · 4 seed editions · 5 meadows to clear · 8 things to place · 4 works of 3 stages each · the harvest feast in 3 sizes · the 90-entry Almanac and its 6 keepsakes · the Cart · synthesised sound and music · autosave.

Open questions are in [GDD.md](GDD.md) §12.5. Prices were set with a simulated player; the three large meadows take the coins of years 3 and 4, works the coins after that, and income outgrows the Grand feast around year 8.

## Code map

| File | Contents |
|---|---|
| [src/data.ts](src/data.ts) | All content and tuning numbers: crops and their seasons, heirlooms, Forecasts, the homestead, weather, `TUNING` |
| [src/orders.ts](src/orders.ts) | Sale prices and the weekly order board. Pure functions |
| [src/almanac.ts](src/almanac.ts) | The Almanac's entries, sets and keepsakes. Pure functions |
| [src/game.ts](src/game.ts) | Run state and rules. No DOM |
| [src/render.ts](src/render.ts) | Canvas drawing: paints the static background once, then frames each screen and the camera |
| [src/scenery.ts](src/scenery.ts) | Drawing for the farm's scenery: thickets, bramble, trees, pond, house, bin, compost and well |
| [src/crops.ts](src/crops.ts) | Drawing for crops, soil and plants |
| [src/fixtures.ts](src/fixtures.ts) | Drawing for placed things and keepsakes |
| [src/figure.ts](src/figure.ts) | Drawing for the farmer: action poses, tools, hats, the wardrobe portrait |
| [src/icons.ts](src/icons.ts) | Small card pictures, drawn once from the painters |
| [src/pen.ts](src/pen.ts) | Drawing basics shared by every painter: tile size, palette, hatching, a per-tile hash |
| [src/works.ts](src/works.ts) | Drawing for the works bought at the Cart |
| [src/ambient.ts](src/ambient.ts) | The moving layer: wind, water, smoke, seasonal motes, weather and light |
| [src/farmer.ts](src/farmer.ts) | The farmer's looks and the remembered choice |
| [src/ui.ts](src/ui.ts) | DOM panels and overlays |
| [src/audio.ts](src/audio.ts) | Sound effects, synthesised with Web Audio (no audio files) |
| [src/save.ts](src/save.ts) | Autosave to local storage |
| [src/sort.ts](src/sort.ts) | Sort orders for produce at the Shipping Bin |
| [src/main.ts](src/main.ts) | Input handling and the frame loop |
| [src/touch.ts](src/touch.ts) | The touch joystick |
| [src/style.css](src/style.css) · [src/fonts.css](src/fonts.css) | Styling and the bundled fonts |
| [sim/player.ts](sim/player.ts) | The simulated player |
| [sim/report.ts](sim/report.ts) · [sim/run.ts](sim/run.ts) | Its tables and command line |

Runs are driven by a seeded random generator (`newRun(seed)`), so tests are reproducible. In the browser console, `__yield.game()` returns the live state.

## The simulated player

[sim/](sim/) holds a bot that farms through the real rules, used to set prices and to measure how fast the Almanac fills. It walks, waters, fills orders and shops, so its figures follow any change to the game. It is greedy and simple: it buys as soon as it can and never decorates, so compare one setting with another more than you trust any figure as what a person will do. The same farms are played on every run. To try a price or a rule, change it in [src/data.ts](src/data.ts) and run it again.

`npm run sim -- --help` lists the options, such as `--farms`, `--weeks`, `--order sprinklers` (buy Sprinklers before land), `--idle` (buy nothing), `--no-works` (stop at the lasting purchases) and `--water-cap` (stop planting when too much needs watering). `--weeks 72` plays six years, long enough for most farms to fill the book. The simulated player walks all four screens, so a 96-week run of 200 farms takes about half an hour on 12 cores; `--farms 60` is a quicker check. The work is shared across the processor's cores. `npx tsc -p sim --noEmit` typechecks it.

## Tests

Tests use Vitest. Browser-facing files run under jsdom with a stubbed canvas, so they check behaviour and that drawing code runs, not how it looks.

| File | Covers |
|---|---|
| [tests/orders.test.ts](tests/orders.test.ts) | Sale prices, filling orders, and the weekly board |
| [tests/game.test.ts](tests/game.test.ts) | Core farming, the week and the Cart |
| [tests/game-rules.test.ts](tests/game-rules.test.ts) | Edge cases for every rule: selling, orders, the seed hand, Forecasts and the Cart |
| [tests/seasons.test.ts](tests/seasons.test.ts) | Seasonal crops, dormancy, season bundles, weather and the harvest fair |
| [tests/seasons-ui.test.ts](tests/seasons-ui.test.ts) | How seasons, weather and the fair show on screen |
| [tests/homestead.test.ts](tests/homestead.test.ts) | Heirlooms, clearing the meadows, and placing and lifting things on the farm |
| [tests/almanac.test.ts](tests/almanac.test.ts) | What writes an Almanac entry, keepsakes, and beginning the book of an older farm |
| [tests/almanac-ui.test.ts](tests/almanac-ui.test.ts) | The book on screen: opening it, its pages, new entries and notices |
| [tests/works.test.ts](tests/works.test.ts) · [works-art](tests/works-art.test.ts) · [works-ui](tests/works-ui.test.ts) | Buying and saving works, drawing them, and the Cart's Works row; the harvest feast |
| [tests/render.test.ts](tests/render.test.ts) | Canvas renderer |
| [tests/audio.test.ts](tests/audio.test.ts) | Synth, mute preference and sound cues |
| [tests/farmer.test.ts](tests/farmer.test.ts) | Farmer looks and the remembered choice |
| [tests/ui.test.ts](tests/ui.test.ts) | Panels, modals and screens |
| [tests/main.test.ts](tests/main.test.ts) | Keyboard, mouse, joystick, touch buttons and frame loop through the real entry point |
| [tests/touch.test.ts](tests/touch.test.ts) | Reading the joystick as a direction, turn or walk |
| [tests/touch-main.test.ts](tests/touch-main.test.ts) | Starting on a touch screen: the touch layout and the joystick |
| [tests/save.test.ts](tests/save.test.ts) | Saving, restoring and rejecting bad saves |
| [tests/resume.test.ts](tests/resume.test.ts) | Starting the game with a saved farm |
| [tests/sort.test.ts](tests/sort.test.ts) | Sort orders and the remembered choice |
| [tests/sim.test.ts](tests/sim.test.ts) | The simulated player still plays the rules, and its reports |

## License

Copyright (c) 2026 coliver. Released under the [PolyForm Noncommercial License 1.0.0](LICENSE.md): you may use, change and share this game for any noncommercial purpose. You may not sell it or make money from it. For commercial use, ask the copyright holder.
