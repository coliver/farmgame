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
  it('composes a phrase that comes back: A B A C, heard again, thinning before the next', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { musicBar } = await import('../src/audio');
    // the tune's plucked notes, apart from the chords, bass and drums
    const tune = (vs: ReturnType<typeof musicBar>) => vs.filter(v => v.wave === 'triangle' && v.freq >= 400).map(v => [v.at, v.freq]);
    const bars = Array.from({ length: 16 }, () => tune(musicBar(0, false)));
    expect(bars[0].length).toBeGreaterThan(0);
    expect(bars[2].map(([at]) => at)).toEqual(bars[0].map(([at]) => at)); // the third bar answers the first
    expect(bars[8]).toEqual(bars[0]); // same chord, two phrases later: the same notes
    expect(bars[12].length).toBeLessThanOrEqual(1); // the last time round, a breath
  });

  it('drops the drums for the last two bars of each phrase, and drags the snare behind the beat', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { musicBar } = await import('../src/audio');
    const bars = Array.from({ length: 17 }, () => musicBar(0, false));
    const kicks = (vs: ReturnType<typeof musicBar>) => vs.filter(v => v.wave === 'sine' && v.freq === 105);
    expect(kicks(bars[13]).length).toBeGreaterThan(0);
    expect(kicks(bars[14])).toEqual([]);
    expect(kicks(bars[15])).toEqual([]);
    expect(kicks(bars[16]).length).toBeGreaterThan(0); // back in with the next phrase
    const snareAt = bars[0].find(v => v.wave === 'triangle' && v.freq === 185)!.at;
    expect(snareAt).toBeGreaterThan(3 / 4); // beat two, and a little after it
  });

  it('plays through its own tape channel, made once and only when the tune first plays', async () => {
    const log = fakeAudio();
    const audio = await import('../src/audio');
    audio.play('select');
    expect(log.tapes).toBe(0);
    audio.ambience({ active: true, day: 0.5, season: 0 });
    audio.ambience({ active: true, day: 0.5, season: 0 });
    expect(log.tapes).toBe(1);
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
