// Autosave to this browser: one run at a time, under a single key.
import { newRun, type Game, type Seed } from './game';

const KEY = 'yield.save';
const VERSION = 3; // bump when saved runs can no longer be read correctly (2: orders replaced quotas; 3: seasons)

export function saveGame(g: Game) {
  try { localStorage.setItem(KEY, JSON.stringify({ version: VERSION, game: g })); }
  catch { /* storage blocked or full: the run lasts until the page closes */ }
}

/** The saved run, or null if there is none or it cannot be used. */
export function loadGame(): Game | null {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (data?.version !== VERSION && data?.version !== 2) return null;
    const g = data.game as Game;
    if (data.version === 2) fromVersion2(g);
    if (!Object.keys(newRun(0)).every(key => key in g)) return null; // saved before a field existed
    relinkSeeds(g);
    // Nothing mid-flight survives a reload: panels, picks, messages and sounds.
    g.modal = null; g.shipSel = []; g.log = []; g.cues = [];
    return g;
  } catch {
    return null;
  }
}

/**
 * A farm saved before seasons and weather keeps going: its week starts fair and its year's tally
 * starts now. Crops of other seasons already in the ground simply sleep until theirs.
 */
function fromVersion2(g: Game) {
  const fresh = newRun(0);
  g.weather ??= 'fair';
  g.year ??= fresh.year;
  g.fair ??= null;
}

/** A seed in the pile, hand or ground is the same object as its Pouch entry. JSON loses that. */
function relinkSeeds(g: Game) {
  const pouch = new Map(g.pouch.map(s => [s.uid, s]));
  const own = (s: Seed) => pouch.get(s.uid) ?? s;
  g.drawPile = g.drawPile.map(own);
  g.hand = g.hand.map(own);
  for (const p of g.plots) if (p.crop) p.crop.seed = own(p.crop.seed);
}
