// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newRun, plotAt, interact, sleep, toggleShip, buy, type Game } from '../src/game';

/** Just enough of Web Audio to record what the synth schedules. */
function fakeAudio() {
  const log = { contexts: 0, resumes: 0, tapes: 0, starts: [] as number[], freqs: [] as number[], gains: [] as { value: number }[] };
  const param = (onSet?: (v: number) => void) => ({
    value: 0,
    setValueAtTime: (v: number) => onSet?.(v),
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: () => {},
  });
  const node = () => ({ connect: (n: unknown) => n });
  const source = () => ({ ...node(), start: (t: number) => log.starts.push(t), stop: () => {} });
  class Ctx {
    state = 'suspended';
    currentTime = 1;
    sampleRate = 100;
    destination = node();
    constructor() { log.contexts++; }
    resume() { log.resumes++; this.state = 'running'; return Promise.resolve(); }
    createGain() { const g = { ...node(), gain: param() }; log.gains.push(g.gain); return g; }
    createOscillator() { return { ...source(), type: 'sine', frequency: param(v => log.freqs.push(v)) }; }
    createBufferSource() { return { ...source(), buffer: null }; }
    createBiquadFilter() { return { ...node(), type: '', Q: param(), frequency: param(v => log.freqs.push(v)) }; }
    createDynamicsCompressor() { return { ...node(), threshold: param(), ratio: param() }; }
    createConvolver() { return { ...node(), buffer: null }; }
    createWaveShaper() { return { ...node(), curve: null }; }
    createDelay() { log.tapes++; return { ...node(), delayTime: param() }; }
    createBuffer(_: number, length: number, sampleRate: number) {
      const data = new Float32Array(length);
      return { sampleRate, getChannelData: () => data };
    }
  }
  vi.stubGlobal('AudioContext', Ctx);
  return log;
}

beforeEach(() => { vi.resetModules(); localStorage.clear(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('synth', () => {
  it('opens one context on first use and schedules every voice of every sound', async () => {
    const log = fakeAudio();
    const { play, SOUNDS } = await import('../src/audio');
    expect(log.contexts).toBe(0);
    for (const id of Object.keys(SOUNDS) as (keyof typeof SOUNDS)[]) play(id);
    expect(log.contexts).toBe(1);
    expect(log.resumes).toBe(1);
    expect(log.starts).toHaveLength(Object.values(SOUNDS).flat().length);
    expect(log.starts.every(t => t >= 1)).toBe(true);
  });

  it('transposes by the pitch factor', async () => {
    const log = fakeAudio();
    const { play } = await import('../src/audio');
    play('select', 2);
    expect(log.freqs).toEqual([1320]);
  });

  it('mutes, silences ringing sounds, and remembers the choice', async () => {
    const log = fakeAudio();
    const first = await import('../src/audio');
    first.play('select');
    expect(first.toggleMuted()).toBe(true);
    expect(log.gains[0].value).toBe(0);
    first.play('select');
    expect(log.starts).toHaveLength(1);

    vi.resetModules();
    const second = await import('../src/audio');
    expect(second.isMuted()).toBe(true);
    expect(second.toggleMuted()).toBe(false);
    second.play('select');
    expect(log.starts).toHaveLength(2);
    first.toggleMuted();
    expect(log.gains[0].value).toBeGreaterThan(0);
  });

  it('stays quiet without Web Audio, and survives blocked storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    const audio = await import('../src/audio');
    expect(audio.isMuted()).toBe(false);
    expect(() => audio.play('select')).not.toThrow();
    expect(audio.toggleMuted()).toBe(true);
  });
});

describe('cues', () => {
  const farm = (): Game => {
    const g = newRun(5);
    g.phase = 'farm';
    return g;
  };
  const heard = (g: Game, fn: () => void) => { g.cues = []; fn(); return g.cues; };

  it('a new run is silent', () => expect(newRun(5).cues).toEqual([]));

  it('names each farm action, and refusals', () => {
    const g = farm();
    g.player = { x: 5, y: 5, facing: 'down' };
    expect(heard(g, () => interact(g))).toEqual(['till']);
    expect(heard(g, () => interact(g))).toEqual(['plant']);
    expect(heard(g, () => interact(g))).toEqual(['water']);
    g.can = 0;
    plotAt(g, 5, 6)!.watered = false;
    expect(heard(g, () => interact(g))).toEqual(['deny']);
  });

  it('sounds the night: a new day, or the Cart at the end of the week', () => {
    const g = farm();
    expect(heard(g, () => sleep(g))).toEqual(['newDay']);
    g.dayInWeek = 5;
    expect(heard(g, () => sleep(g))).toEqual(['cart']);
  });

  it('picks as much produce as you like at the bin, and refuses an unaffordable purchase', () => {
    const g = farm();
    g.basket = Array.from({ length: 7 }, (_, i) => ({ uid: i + 1, crop: 'radish' as const, quality: 0 as const }));
    for (let u = 1; u <= 7; u++) expect(heard(g, () => toggleShip(g, u))).toEqual(['select']);
    expect(heard(g, () => toggleShip(g, 5))).toEqual(['deselect']);
    expect(heard(g, () => toggleShip(g, 99))).toEqual([]);
    g.money = 0;
    g.shop = [{ kind: 'heirloom', id: 'seedTin', cost: 5, sold: false }];
    expect(heard(g, () => buy(g, 0))).toEqual(['deny']);
  });
});

describe('ambience', () => {
  it('waits for a sound to open the context, then calls by day and falls quiet off the farm', async () => {
    const log = fakeAudio();
    const { ambience, play } = await import('../src/audio');
    ambience({ active: true, day: 0.2, season: 0 });
    expect(log.contexts).toBe(0);
    play('select');
    const before = log.starts.length;
    ambience({ active: true, day: 0.2, season: 0 });
    expect(log.starts.length).toBeGreaterThan(before + 6); // the bed, its swell, a bar of the tune and a bird
    const after = log.starts.length;
    ambience({ active: false, day: 0.2, season: 0 });
    expect(log.starts.length).toBe(after);
  });
});

describe('music', () => {
  it('loops four chords, and plays a written phrase the second and third time round', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { musicBar } = await import('../src/audio');
    const bars = Array.from({ length: 16 }, () => musicBar(0, false));
    const bass = bars.map(b => b.tune[0].freq);
    expect(bass.slice(4, 8)).toEqual(bass.slice(0, 4)); // the same loop, round again
    // the lead is everything in the tune that starts above the keys
    const lead = (b: (typeof bars)[number]) => b.tune.filter(v => v.wave === 'sine' && v.freq > 400 && v.attack === 0.04).map(v => [v.at, v.freq]);
    for (const i of [0, 1, 2, 3, 12, 13, 14, 15]) expect(lead(bars[i])).toEqual([]);
    expect(bars.slice(4, 8).some(b => lead(b).length)).toBe(true);
    for (let i = 4; i < 8; i++) expect(lead(bars[i + 4])).toEqual(lead(bars[i])); // the phrase heard twice
  });

  it('drops the drums for the last two bars of the cycle, and drags the snare behind the beat', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { musicBar } = await import('../src/audio');
    const bars = Array.from({ length: 17 }, () => musicBar(0, false));
    expect(bars[13].kicks.length).toBeGreaterThan(0);
    expect(bars[14].drums).toEqual([]);
    expect(bars[15].kicks).toEqual([]);
    expect(bars[16].kicks.length).toBeGreaterThan(0); // back in with the next cycle
    const snareAt = bars[0].drums.find(v => v.wave === 'triangle')!.at;
    expect(snareAt).toBeGreaterThan(3 / 4); // beat two, and a little after it
  });

  it('moves on to another tape after three cycles, and the farm loop comes round again later', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { musicBar } = await import('../src/audio');
    const bars = Array.from({ length: 48 * 9 }, () => musicBar(0, false));
    const bass = bars.map(b => b.tune[0]?.freq);
    expect(bass[47]).toBe(bass[3]);
    expect(bass.slice(48, 52)).not.toEqual(bass.slice(0, 4));
    // the farm's own loop is among the tapes, so it returns
    expect(bars.slice(48).some((_, i) => i % 48 === 0 && bass.slice(48 + i, 52 + i).join() === bass.slice(0, 4).join())).toBe(true);
  });

  it('voices every loop in every key without a semitone rub, near middle C', async () => {
    const { voice, LOOPS } = await import('../src/audio');
    for (const loop of LOOPS) for (const shift of [-3, -2, 0, 2, 3]) {
      for (const { bass, keys } of voice(loop, shift)) {
        expect(bass).toBeGreaterThanOrEqual(35);
        expect(bass).toBeLessThan(47);
        expect(keys[3] - keys[0]).toBeLessThan(12);
        expect(keys[0]).toBeGreaterThanOrEqual(50);
        for (let k = 1; k < 4; k++) expect(keys[k] - keys[k - 1]).toBeGreaterThan(1);
      }
    }
  });

  it("composes leads from the chord's own notes, the idea repeated as the chords move", async () => {
    const { voice, compose, LOOPS } = await import('../src/audio');
    for (let n = 0; n < 200; n++) {
      const chords = voice(LOOPS[n % LOOPS.length], 0), line = compose(chords);
      for (const [b, , m] of line) expect(chords[b].keys.map(k => k % 12)).toContain(m % 12);
      // the first bar's rhythm comes back in a later bar
      const rhythm = (b: number) => line.filter(x => x[0] === b).map(x => x[1]).join();
      expect([1, 2].some(b => rhythm(b) === rhythm(0))).toBe(true);
    }
  });

  it('can be switched off on its own, and remembers', async () => {
    const log = fakeAudio();
    const audio = await import('../src/audio');
    audio.play('select');
    expect(audio.toggleMusic()).toBe(false);
    const before = log.starts.length;
    audio.ambience({ active: true, day: 0.5, season: 3 }); // winter: no birds, so only music could sound
    expect(log.starts.length - before).toBeLessThanOrEqual(2); // just the wind bed and its swell
    vi.resetModules();
    expect((await import('../src/audio')).isMusicOn()).toBe(false);
  });
});
