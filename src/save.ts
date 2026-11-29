// Autosave to this browser: one run at a time, under a single key.
import { newRun, type Game, type Seed } from './game';

const KEY = 'yield.save';
const VERSION = 1; // bump when saved runs can no longer be read correctly

export function saveGame(g: Game) {
  try { localStorage.setItem(KEY, JSON.stringify({ version: VERSION, game: g })); }
  catch { /* storage blocked or full: the run lasts until the page closes */ }
}

/** The saved run, or null if there is none or it cannot be used. */
export function loadGame(): Game | null {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (data?.version !== VERSION) return null;
    const g = data.game as Game;
    if (!Object.keys(newRun(0)).every(key => key in g)) return null; // saved before a field existed
    relinkSeeds(g);
    // Nothing mid-flight survives a reload: panels, picks, the score count, messages and sounds.
    g.modal = null; g.shipSel = []; g.lastResult = null; g.log = []; g.cues = [];
    if (g.doomed) g.phase = 'gameover'; // closed while the losing score was still counting
    return g;
  } catch {
    return null;
  }
}

/** A seed in the pile, hand or ground is the same object as its Pouch entry. JSON loses that. */
function relinkSeeds(g: Game) {
  const pouch = new Map(g.pouch.map(s => [s.uid, s]));
  const own = (s: Seed) => pouch.get(s.uid) ?? s;
  g.drawPile = g.drawPile.map(own);
  g.hand = g.hand.map(own);
  for (const p of g.plots) if (p.crop) p.crop.seed = own(p.crop.seed);
}
