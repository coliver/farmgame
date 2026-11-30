# Yield

A walkable farming roguelike: Stardew-style days in the field, Balatro-style scoring at the shipping bin. Drawn in a folk-almanac style, entirely on canvas and DOM with no image assets.

**[Play it in your browser](https://coliver.github.io/farmgame/)**

![The farm in week two of spring: a field of strawberries, corn, carrots and squash, some ripe, with the farmer among the rows; the week's quota, the clock and the charms around it, and a hand of seed cards below.](docs/screenshot.webp)

Full design: [GDD.md](GDD.md). This repository holds the playable prototype.

## Quick start

Needs Node.js 18 or newer (developed on Node 24).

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

The fonts ship with the game (from the `@fontsource` packages), so it needs no network: EB Garamond for all text and numbers, and IM Fell English SC for titles.

Every push to `main` runs the tests, builds the game and publishes it to GitHub Pages ([.github/workflows/pages.yml](.github/workflows/pages.yml)). A failing test or build leaves the published version as it was.

## How to play

1. **Seeds are cards.** Each morning you draw up to 6 from your Seed Pouch. Walk to the field, till a plot, plant a seed and water it every day it is growing.
2. **Daylight is limited.** Walking and farm actions move the clock. At sunset the day ends. You can also sleep early at the farmhouse door. A tag at the tile you face says what `E` will do there and how many minutes it costs.
3. **Ship in patterns.** Harvested produce goes into your Basket. At the Shipping Bin choose up to 5: Pair, Trio, Three Sisters, Rainbow, Bumper Crop and so on. Score = **Yield × Quality**. Sort the cards by harvest order, crop, family, quality or yield; scoring still follows the order you pick them.
4. **Meet the Quota.** Each week gives you 5 days and 4 shipments. Miss the quota by the last night, or spend the last shipment short of it, and the run ends.
5. **Visit the Traveling Cart.** Between weeks, buy Charms, Fixtures, Seed Packets, Almanac Packs and Forecast Packs.
6. **Survive the Omen.** The third week of each season adds a hazard, announced at the start of the season.

**Compost** unwanted seeds or produce (4 charges a week) for fertiliser. Fertilised soil grows Silver, then Gold, produce.

Clearing the first season's Omen Week wins. Play then continues endlessly with rising quotas.

### Saving

The run saves automatically after every action, so you can close or reload the page and pick up where you left off. One run is kept, in the browser's local storage. It belongs to that browser and address: another browser, or the dev server on a different port, starts its own. **New run** in the left panel abandons it.

### Controls

| Key | Action |
|---|---|
| `WASD` / arrows | Tap a new direction to turn; press again or hold to walk |
| `E` / `Space` | Till, plant, water, harvest, or use what you face (door, bin, compost, well, pond) |
| `F` | Fertilise the plot you face |
| `R` | Place the next Fixture on the plot you face |
| `U` | Turn the empty tilled plot you face back to grass |
| `1`–`9`, `Tab` / `Shift+Tab` | Select a seed (or click it) |
| `Z` / `X` | Use Forecast slot 1 / 2 (or click it). Hard Frost asks for a second press before it removes a seed |
| `P` | Seed Pouch and pattern levels |
| `C` | Dress your farmer: skin, hair, hair style, hat, smock, trousers (looks only, remembered between runs) |
| `H` | Help |
| `M` | Sound on / off (remembered between visits) |
| `Enter` (main or numpad) | Confirm: begin, ship, sleep, continue, leave the Cart, start a new run after a loss |
| `Esc` | Close a panel, or skip a pack |

At the Traveling Cart:

| Key | Action |
|---|---|
| `1`–`5` | Buy that shelf item (or choose from an open pack: `1`–`3`) |
| `Shift`+`1`–`5` | Sell that charm. Press twice: the first press asks, the second sells |
| `R` | Reroll the charms |
| `Enter` | Leave for the next week |

#### On a phone or tablet

Touch screens (detected with the CSS `pointer: coarse` media query) get a landscape layout; held upright, the game asks you to turn the device. The field fills the height of the screen, and:

- **Drag anywhere on the left** to bring up a joystick ([nipplejs](https://github.com/yoannmoinet/nipplejs)). A small push turns you to face a tile; a full push walks.
- **The big button on the right** does what `E` does, and names it ("Water Kale, 10 min").
- **Fertilise, Place and Un-till** buttons appear above it when there is something for them to do.
- **Seed cards** in the top left: tap to select.
- **☰ Almanac** opens a drawer with the quota, omen, charms, forecasts (tap to use), fixtures, basket, pouch and help.

On any panel, `Tab` moves between its buttons and cards, and `Enter` or `Space` presses the one in focus. On the farm, `Tab` cycles the seed hand instead.

## Prototype contents

10 crops · 10 shipping patterns · 19 Charms · 6 Forecasts · 4 seed editions · 2 Fixtures (Sprinkler, Scarecrow) · 5 Omens · pattern levelling · the Cart · synthesised sound effects · autosave.

**Not built yet:** music, season-specific crop lists, Greenhouse and other later fixtures, Starting Farms, difficulty levels and the Codex. Balance is untuned.

## Code map

| File | Contents |
|---|---|
| [src/data.ts](src/data.ts) | All content and tuning numbers (`TUNING`, `QUOTAS`) |
| [src/scoring.ts](src/scoring.ts) | Pattern detection and Yield × Quality. Pure functions |
| [src/game.ts](src/game.ts) | Run state and rules. No DOM |
| [src/render.ts](src/render.ts) | Canvas drawing |
| [src/ui.ts](src/ui.ts) | DOM panels, overlays and the score animation |
| [src/audio.ts](src/audio.ts) | Sound effects, synthesised with Web Audio (no audio files) |
| [src/save.ts](src/save.ts) | Autosave to local storage |
| [src/sort.ts](src/sort.ts) | Sort orders for produce at the Shipping Bin |
| [src/main.ts](src/main.ts) | Input handling and the frame loop |
| [src/style.css](src/style.css) | Styling |

Runs are driven by a seeded random generator (`newRun(seed)`), so tests are reproducible. In the browser console, `__yield.game()` returns the live state.

## Tests

Tests use Vitest. Browser-facing files run under jsdom with a stubbed canvas, so they check behaviour and that drawing code runs, not how it looks.

| File | Covers |
|---|---|
| [tests/scoring.test.ts](tests/scoring.test.ts) | Patterns, quality tiers, Charm effects, quota scaling |
| [tests/game.test.ts](tests/game.test.ts) | Core farming, week and Omen flow |
| [tests/game-rules.test.ts](tests/game-rules.test.ts) | Edge cases for every rule, Forecasts and the Cart |
| [tests/render.test.ts](tests/render.test.ts) | Canvas renderer |
| [tests/audio.test.ts](tests/audio.test.ts) | Synth, mute preference and sound cues |
| [tests/ui.test.ts](tests/ui.test.ts) | Panels, modals and screens |
| [tests/main.test.ts](tests/main.test.ts) | Keyboard, mouse, joystick, touch buttons and frame loop through the real entry point |
| [tests/touch.test.ts](tests/touch.test.ts) | Reading the joystick as a direction, turn or walk |
| [tests/touch-main.test.ts](tests/touch-main.test.ts) | Starting on a touch screen: the touch layout and the joystick |
| [tests/save.test.ts](tests/save.test.ts) | Saving, restoring and rejecting bad saves |
| [tests/resume.test.ts](tests/resume.test.ts) | Starting the game with a saved run |
| [tests/sort.test.ts](tests/sort.test.ts) | Sort orders and the remembered choice |

## License

Copyright (c) 2026 coliver. Released under the [PolyForm Noncommercial License 1.0.0](LICENSE.md): you may use, change and share this game for any noncommercial purpose. You may not sell it or make money from it. For commercial use, ask the copyright holder.
