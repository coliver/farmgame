// Synthesised sound effects (Web Audio). No audio files; every sound is a short list of voices.
import type { Cue } from './game';

/** Cues raised by the rules, plus sounds that belong to the interface and the forecasts' weather. */
export type Sound = Cue | 'close' | 'heatwave' | 'lightning' | 'twinMoon' | 'hardFrost' | 'longDay';

export interface Voice {
  wave: OscillatorType | 'noise';
  freq: number;      // pitch in Hz; for noise, the band-pass centre
  to?: number;       // glide target for freq
  at: number;        // start delay, seconds
  dur: number;
  gain: number;
  q?: number;        // noise only: band-pass sharpness (default 1)
  attack?: number;   // seconds to full gain (default 8 ms)
}

const tone = (wave: OscillatorType, freq: number, dur: number, gain: number, at = 0, to?: number): Voice =>
  ({ wave, freq, to, at, dur, gain });
const noise = (freq: number, dur: number, gain: number, at = 0, to?: number, q?: number): Voice =>
  ({ wave: 'noise', freq, to, at, dur, gain, q });
/** Little bubbles rising through water: quick upward sine blips. */
const bubbles = (n: number, at: number, span: number, gain: number) =>
  Array.from({ length: n }, (_, i) => tone('sine', 520 + ((i * 337) % 400), 0.045, gain, at + (span * ((i * 0.618) % 1)), 1300 + ((i * 211) % 500)));
const run = (freqs: number[], gap: number, dur: number, gain: number, at = 0, wave: OscillatorType = 'triangle') =>
  freqs.map((f, i) => tone(wave, f, dur, gain, at + i * gap));
/** A door latch lifting: a short metal click. */
const latch = (at: number) => [tone('square', 1900, 0.025, 0.06, at), noise(3000, 0.03, 0.3, at, undefined, 3)];
/** A wooden door: a light knock as it swings, then a heavier one as it shuts. Duh-dunk. */
const door = (): Voice[] => [
  // duh: the door swings, a hollow wooden knock
  tone('triangle', 330, 0.09, 0.14, 0, 260), noise(1400, 0.03, 0.3, 0, undefined, 3),
  // dunk: it shuts in its frame, heavier and lower, with a rattle of the panel
  tone('triangle', 220, 0.16, 0.2, 0.13, 170), tone('sine', 82, 0.22, 0.2, 0.13, 55), noise(1000, 0.05, 0.35, 0.13, undefined, 2.5),
];

export const SOUNDS: Record<Sound, Voice[]> = {
  // farm
  step: [noise(420, 0.05, 0.4, 0, 260, 0.8), tone('sine', 95, 0.05, 0.18, 0, 70)],
  till: [noise(700, 0.05, 0.35, 0, 400, 2), noise(500, 0.16, 0.6, 0.03, 180), tone('sine', 120, 0.12, 0.35, 0.02, 55)],
  untill: [noise(250, 0.18, 0.55, 0, 700), tone('sine', 70, 0.14, 0.25, 0, 120)],
  plant: [noise(700, 0.06, 0.25, 0, 300), tone('sine', 300, 0.09, 0.3, 0.04, 180), tone('triangle', 880, 0.05, 0.06, 0.09)],
  water: [noise(1400, 0.4, 0.4, 0.04, 900, 0.7), ...bubbles(6, 0.08, 0.32, 0.11)],
  refill: [tone('sine', 260, 0.4, 0.16, 0, 760), noise(500, 0.4, 0.22, 0, 1500, 1.5), ...bubbles(4, 0.15, 0.25, 0.05)],
  harvest: [noise(900, 0.04, 0.3, 0, 300), tone('sine', 280, 0.06, 0.3, 0, 720), ...run([659, 988], 0.06, 0.22, 0.2, 0.05), tone('sine', 1976, 0.25, 0.05, 0.11)],
  fertilise: [noise(300, 0.2, 0.4, 0, 900), tone('triangle', 220, 0.2, 0.18, 0, 330)],
  place: [tone('square', 160, 0.1, 0.18, 0, 90), noise(1200, 0.04, 0.3)],
  lift: [noise(900, 0.06, 0.25, 0, 1600), tone('square', 110, 0.08, 0.14, 0, 180)],
  compost: [noise(250, 0.25, 0.55, 0, 120), tone('sine', 90, 0.2, 0.3, 0, 60)],
  forecast: run([659, 880, 1175, 1319], 0.05, 0.2, 0.15, 0, 'sine'),
  rain: [noise(3000, 1.8, 0.45, 0, 1800, 0.5), noise(700, 1.6, 0.18, 0.1, 500, 0.6), ...[0.2, 0.45, 0.6, 0.9, 1.1, 1.35].map((at, i) => tone('sine', 1500 - i * 90, 0.04, 0.06, at, 700))],
  // each forecast's weather, layered over the forecast chime
  heatwave: [{ ...tone('sawtooth', 55, 1.4, 0.05, 0.05, 70), attack: 0.5 }, { ...noise(300, 1.4, 0.35, 0.05, 500, 0.7), attack: 0.5 }],
  lightning: [noise(2500, 0.12, 0.6, 0, 600), noise(120, 1.6, 0.9, 0.18, 50, 0.8), tone('sine', 48, 1.2, 0.3, 0.2, 35)],
  twinMoon: [261.6, 392, 523.3, 784].map((f, i) => ({ ...tone('sine', f, 1.5, 0.06, i * 0.12), attack: 0.3 })),
  hardFrost: [2637, 3136, 2349, 3520, 2794].map((f, i) => tone('sine', f, 0.35, 0.1, 0.08 + i * 0.09)),
  longDay: [...run([392, 494, 587, 784, 988], 0.09, 0.6, 0.1, 0.05, 'sine'), { ...tone('triangle', 196, 1.3, 0.06), attack: 0.4 }],
  // interface
  select: [tone('triangle', 660, 0.05, 0.18)],
  deselect: [tone('triangle', 440, 0.05, 0.15)],
  open: run([392, 523], 0.05, 0.08, 0.18),
  close: run([523, 392], 0.05, 0.08, 0.14),
  deny: [tone('square', 170, 0.09, 0.14), tone('square', 130, 0.14, 0.14, 0.09)],
  // days and weeks
  newDay: [...run([392, 523, 659, 784], 0.1, 0.5, 0.14, 0.15, 'sine'), tone('triangle', 1568, 0.6, 0.04, 0.5)],
  cart: run([523, 659, 523, 784], 0.12, 0.25, 0.18),
  // the harvest fair: a village band's flourish, a drum under it
  fair: [...run([392, 523, 659, 784, 659, 784, 1047], 0.11, 0.3, 0.17), tone('sine', 98, 0.25, 0.3, 0, 60), tone('sine', 98, 0.25, 0.3, 0.44, 60), tone('triangle', 1568, 0.9, 0.05, 0.77)],
  // the cart and the seed hand
  coin: [tone('square', 988, 0.07, 0.12), tone('square', 1319, 0.22, 0.12, 0.07), tone('sine', 2637, 0.2, 0.05, 0.07)],
  pack: [noise(3000, 0.15, 0.35, 0, 800), ...run([587, 784, 988], 0.06, 0.2, 0.16, 0.1)],
  choose: run([523, 784, 1047], 0.06, 0.22, 0.2),
  redraw: [0, 0.07, 0.14].map(at => noise(2200, 0.05, 0.35, at, 1200)),
  // a meadow cleared: brush swished away, then a rising call
  clear: [0, 0.12, 0.24].map(at => noise(1800, 0.14, 0.4, at, 500)).concat(run([392, 523, 659, 784], 0.09, 0.3, 0.15, 0.35)),
  // a work built: three mallet blows, then a warm chord
  build: [0, 0.14, 0.28].flatMap(at => [tone('square', 180, 0.07, 0.16, at, 90), noise(1000, 0.04, 0.3, at)]).concat(run([392, 494, 587, 784], 0.07, 0.7, 0.13, 0.45, 'sine')),
  // a feast laid: the fair's drum again, a rising reel, and sparks
  feast: [tone('sine', 98, 0.25, 0.3, 0, 60), ...run([523, 659, 784, 659, 880, 1047, 1319], 0.1, 0.35, 0.15, 0.1), ...[0.85, 1.05, 1.2].map(at => noise(3500, 0.35, 0.2, at, 900))],
  // the Almanac: a rubber stamp comes down, a beat after whatever earned it; a keepsake chimes after
  stamp: [tone('sine', 150, 0.12, 0.45, 0.3, 60), noise(800, 0.05, 0.4, 0.3, 300), tone('sine', 1568, 0.35, 0.07, 0.4)],
  keepsake: run([523, 659, 784, 1047, 1319], 0.09, 0.4, 0.15, 0.55, 'sine'),
  // the shipping bin: produce thuds into the bin and coins ring; a filled order gets a fanfare
  sell: [tone('sine', 130, 0.18, 0.45, 0, 70), noise(500, 0.08, 0.35), tone('square', 988, 0.07, 0.1, 0.12), tone('square', 1319, 0.2, 0.1, 0.19)],
  order: [tone('sine', 130, 0.18, 0.4, 0, 70), ...run([523, 659, 784, 1047], 0.11, 0.4, 0.22, 0.15)],
  // the farmhouse door, the same both ways
  doorIn: door(),
  doorOut: door(),
  // the store door: its latch, and the little bell above it
  shopBell: [...latch(0), ...[0, 0.09, 0.2, 0.33].map((at, i) => tone('sine', i % 2 ? 2637 : 2093, 0.55 - at, 0.07 - i * 0.012, 0.05 + at)), tone('sine', 4186, 0.25, 0.02, 0.05)],
  // the clock strikes midnight: two soft chimes, a warning that bed is near
  midnight: [0, 0.9].flatMap(at => [tone('sine', 392, 1.1, 0.13, at), tone('sine', 784, 0.7, 0.04, at), tone('sine', 1175, 0.4, 0.02, at)]),
};

// ---------------------------------------------------------------- mute preference

const MUTE_KEY = 'yield.muted';
function readMuted() {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}
let muted = readMuted();
export const isMuted = () => muted;
export function toggleMuted() {
  muted = !muted;
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* the choice lasts until reload */ }
  if (master) master.gain.value = muted ? 0 : VOLUME; // also silences anything already ringing
  return muted;
}

const MUSIC_KEY = 'yield.music';
let musicOn = (() => { try { return localStorage.getItem(MUSIC_KEY) !== '0'; } catch { return true; } })();
export const isMusicOn = () => musicOn;
/** The tune can be switched off on its own; the farm's birds and wind carry on. */
export function toggleMusic() {
  musicOn = !musicOn;
  try { localStorage.setItem(MUSIC_KEY, musicOn ? '1' : '0'); } catch { /* lasts until reload */ }
  return musicOn;
}

// ---------------------------------------------------------------- synthesis

const VOLUME = 0.6;
let ac: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

function noiseBuffer(ctx: BaseAudioContext) {
  if (noiseBuf?.sampleRate !== ctx.sampleRate) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

/** Schedule one voice on any audio context, starting `t0` seconds on its clock. */
function schedule(ctx: BaseAudioContext, out: AudioNode, v: Voice, t0: number, pitch = 1) {
  const start = t0 + v.at, end = start + v.dur;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(v.gain, start + (v.attack ?? 0.008));
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  env.connect(out);

  let source: AudioScheduledSourceNode;
  let freq: AudioParam;
  if (v.wave === 'noise') {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    src.loop = true; // long noise voices outlast the one-second buffer
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    if (v.q) band.Q.value = v.q;
    src.connect(band);
    band.connect(env);
    source = src; freq = band.frequency;
  } else {
    const osc = ctx.createOscillator();
    osc.type = v.wave;
    osc.connect(env);
    source = osc; freq = osc.frequency;
  }
  freq.setValueAtTime(v.freq * pitch, start);
  if (v.to) freq.exponentialRampToValueAtTime(v.to * pitch, end);
  source.start(start);
  source.stop(end + 0.02);
}

/**
 * Play a sound now. The context is created on first use, which follows a key press or click as
 * browsers require. Does nothing when muted or where Web Audio is unavailable.
 */
export function play(sound: Sound, pitch = 1) {
  const ctx = context();
  if (!ctx) return;
  // Repeated handwork never sounds exactly the same twice.
  if (VARY.has(sound)) pitch *= 1 + (Math.random() - 0.5) * 0.09;
  for (const v of SOUNDS[sound]) schedule(ctx, master!, v, ctx.currentTime, pitch);
}

const VARY: ReadonlySet<Sound> = new Set(['step', 'till', 'untill', 'plant', 'water', 'harvest', 'compost', 'fertilise', 'place', 'lift', 'refill']);

/** A small room: a decaying noise impulse, so the synth sits somewhere rather than in a void. */
function room(ctx: AudioContext) {
  const len = Math.floor(ctx.sampleRate * 1.1);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  }
  const verb = ctx.createConvolver();
  verb.buffer = ir;
  return verb;
}

/** The shared context, made on first use: master → soft low-pass → glue compressor, with a reverb send. */
function context(): AudioContext | null {
  if (muted || typeof AudioContext === 'undefined') return null;
  if (!ac) {
    ac = new AudioContext();
    master = ac.createGain();
    master.gain.value = VOLUME;
    const tone = ac.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 7000;
    const glue = ac.createDynamicsCompressor();
    glue.threshold.value = -16; glue.ratio.value = 3;
    const wet = ac.createGain();
    wet.gain.value = 0.16;
    master.connect(tone); tone.connect(glue); glue.connect(ac.destination);
    tone.connect(wet); wet.connect(room(ac)).connect(glue);
  }
  if (ac.state === 'suspended') void ac.resume();
  return ac;
}

// ---------------------------------------------------------------- the farm's own sound

/** What the ambience needs to know each frame: whether the farm is on screen, the hour, the season. */
export interface Scene { active: boolean; day: number; season: number }

let bed: { gain: GainNode; level: number } | null = null;
let nextCall = 0;
let music: GainNode | null = null;
/** The keys, bass and lead go through this before the music channel, so the kick can duck them. */
let pump: GainNode | null = null;
let vinyl: { gain: GainNode; level: number } | null = null;

/**
 * The tune's own channel, made when it first plays: a soft saturation for warmth, a short delay
 * whose time sways so the pitch wobbles like worn tape (slow wow, quick flutter), then a low-pass
 * that leaves it dull and warm. Sound effects skip all this and stay crisp.
 */
function musicBus(ctx: AudioContext) {
  if (music) return music;
  music = ctx.createGain();
  music.gain.value = 0.75; // the drums sit up front now; this keeps the whole as quiet as before
  const warm = ctx.createWaveShaper();
  const curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / 512) - 1) * 3) / 3; // unity when quiet, rounds the peaks
  warm.curve = curve;
  const tape = ctx.createDelay(0.05);
  tape.delayTime.value = 0.012;
  for (const [rate, depth] of [[0.5, 0.0011], [6.5, 0.00006]]) { // about 6 and 4 cents
    const lfo = ctx.createOscillator(), amount = ctx.createGain();
    lfo.frequency.value = rate; amount.gain.value = depth;
    lfo.connect(amount); amount.connect(tape.delayTime);
    lfo.start();
  }
  const dull = ctx.createBiquadFilter();
  dull.type = 'lowpass'; dull.frequency.value = 3200; dull.Q.value = 0.5;
  music.connect(warm); warm.connect(tape); tape.connect(dull); dull.connect(master!);
  vinyl = { gain: record(ctx), level: -1 };
  pump = ctx.createGain();
  pump.connect(music);
  return music;
}

/** An old record turning under the tune: a faint hiss and scattered crackle, looped. Starts silent. */
function record(ctx: AudioContext) {
  const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    d[i] += (Math.random() * 2 - 1) * 0.04;
    if (Math.random() < 30 / ctx.sampleRate) { // some thirty crackles a second, now and then a louder pop
      const a = (Math.random() < 0.1 ? 0.9 : 0.3) * (Math.random() < 0.5 ? 1 : -1);
      for (let k = 0; k < 24 && i + k < len; k++) d[i + k] += a * Math.random() * (1 - k / 24) ** 2;
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const thin = ctx.createBiquadFilter();
  thin.type = 'highpass'; thin.frequency.value = 800;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  src.connect(thin); thin.connect(gain); gain.connect(master!);
  src.start();
  return gain;
}

// The tune is a box of tapes. Each is a lofi loop of four bars that goes round like a sampled
// record for a couple of minutes, then a breath, and the next tape: another loop, key, tempo and
// groove. The first is always the loop written for the farm. The rest are chosen from loops that
// suit the style, and their lead is composed the way a person would: one short idea on the notes
// of the chord, repeated as the chords move under it, answered, then left alone.
// Muffled keys and a sub bass breathe under the kick, the drums sit up front. Quieter at dusk,
// silent off the farm.
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
interface Chord { bass: number; keys: number[] }
/**
 * Phrases written for a loop, one note per entry: [bar, beat, midi note, length in beats].
 * Half beats land on the swung eighth.
 */
type Phrase = [number, number, number, number][];
interface Tape {
  chords: Chord[];
  phrases?: Phrase[];   // written lines; without them the lead is composed
  bpm: number;
  kick: number[];       // beats of the bar the kick falls on
  hats: 8 | 4;          // eighths, or quarters
  rim: boolean;         // a rimshot click for the backbeat, instead of the snare
  comp: 'hold' | 'push' | 'twice'; // keys held a bar, or the next chord pushed early, or struck twice
  bounce: boolean;      // the bass plays the root twice a bar instead of holding
  lead: 'flute' | 'keys';
}

/** The farm's own loop: four chords stepping down, one a bar. */
const FIRST: Tape = {
  chords: [
    { bass: 41, keys: [57, 60, 64, 67] }, // Fmaj9
    { bass: 40, keys: [55, 59, 62, 64] }, // Em7
    { bass: 38, keys: [53, 57, 60, 64] }, // Dm9
    { bass: 36, keys: [52, 55, 59, 62] }, // Cmaj9
  ],
  phrases: [
    // a rising third each bar, the whole of it stepping down with the bass
    [[0, 1.5, 72, 0.5], [0, 2, 76, 2], [1, 1.5, 71, 0.5], [1, 2, 74, 2], [2, 1.5, 69, 0.5], [2, 2, 72, 2],
      [3, 1.5, 67, 0.5], [3, 2, 69, 0.5], [3, 2.5, 67, 1.5]],
    // a call, room for an answer, the call again lower
    [[0, 0.5, 76, 0.5], [0, 1, 76, 0.5], [0, 1.5, 74, 0.5], [0, 2, 72, 2], [1, 3.5, 72, 0.5],
      [2, 0.5, 76, 0.5], [2, 1, 76, 0.5], [2, 1.5, 74, 0.5], [2, 2, 69, 2], [3, 2.5, 67, 0.5], [3, 3, 69, 1]],
    // long held notes, high and slow
    [[0, 0, 79, 3], [0, 3, 76, 1], [1, 0.5, 74, 3], [2, 0, 77, 3], [2, 3, 76, 1], [3, 0.5, 72, 3]],
  ],
  bpm: 80, kick: [0, 2], hats: 8, rim: false, comp: 'hold', bounce: false, lead: 'flute',
};

/**
 * The other loops, all of the style: soft major sevenths and minor ninths, the minor four, a
 * chord held for two bars. No ii–V–I. Written in C and moved to another key when they play.
 */
export const LOOPS = [
  'Fmaj9 Fm9 Em7 Am9',
  'Dm9 Em7 Fmaj9 Em7',
  'Am9 Fmaj9 Cmaj9 Em7',
  'Fmaj9 E7 Am9 Am7',
  'Cmaj9 Em7 Fmaj9 Fm9',
  'Am9 Am9 Fmaj9 Fmaj9',
  'Dm9 Cmaj9 Dm9 Cmaj9',
];
const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** What the keys play above the bass's root, as steps from it. */
const QUALITY: Record<string, number[]> = { maj9: [4, 7, 11, 14], m9: [3, 7, 10, 14], m7: [3, 7, 10, 12], 7: [4, 7, 10, 12] };
const mod12 = (n: number) => ((n % 12) + 12) % 12;
/**
 * Voice a loop in a key: the keys close together within an octave, each chord moving as little as
 * it can from the one before, kept near middle C and clear of semitone rubs; the bass a low root.
 */
export function voice(loop: string, shift: number): Chord[] {
  let prev = [55, 59, 62, 65];
  return loop.split(' ').map(sym => {
    const [, name, q] = /^([A-G])(.*)$/.exec(sym)!;
    const root = NOTE[name] + shift;
    let best: number[] = [], cost = Infinity;
    for (let lo = 50; lo <= 60; lo++) {
      const keys = QUALITY[q].map(x => lo + mod12(root + x - lo)).sort((a, b) => a - b);
      const rub = keys.slice(1).filter((m, k) => m - keys[k] === 1).length; // a semitone rub this low turns to mud: never
      const c = keys.reduce((s, m, k) => s + Math.abs(m - prev[k]), 0) + Math.abs(keys[0] + keys[3] - 122) / 2 + rub * 30;
      if (c < cost) { cost = c; best = keys; }
    }
    prev = best;
    return { bass: 35 + mod12(root - 35), keys: best };
  });
}

const pick = <T>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
const KICKS = [[0, 2], [0, 2.5], [0, 1.5, 2], [0, 2, 2.5]];
function tapeFrom(n: number): Tape {
  if (n === 0) return FIRST;
  return {
    chords: voice(LOOPS[n - 1], pick([-3, -2, 0, 2, 3])),
    bpm: 72 + Math.floor(Math.random() * 14),
    kick: pick(KICKS),
    hats: Math.random() < 0.7 ? 8 : 4,
    rim: Math.random() < 0.35,
    comp: pick(['hold', 'push', 'push', 'twice'] as const),
    bounce: Math.random() < 0.4,
    lead: Math.random() < 0.6 ? 'flute' : 'keys',
  };
}

/**
 * Rhythms for a one-bar idea, [beat, length in beats]: few notes, room around them, the pickups
 * on the swung eighth.
 */
const CELLS: [number, number][][] = [
  [[1.5, 0.5], [2, 2]],
  [[0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 2]],
  [[0, 3], [3, 1]],
  [[0.5, 3]],
  [[0, 1.5], [1.5, 0.5], [2, 2]],
  [[2.5, 0.5], [3, 1]],
  [[0, 1], [1, 1], [2, 2]],
];
/** How the four bars use the idea: A the idea, B its answer (the same rhythm, turned upside down), E an ending, - nothing. */
const FORMS = ['AAAE', 'A-AE', 'ABAE', 'A-B-', 'AABE'];
/**
 * Compose a lead for a loop. The idea is a rhythm and a shape, the notes counted up the chord's
 * own tones, so as the chords change under it the same idea lands on new notes that still belong.
 */
export function compose(chords: Chord[]): Phrase {
  const cell = pick(CELLS), form = pick(FORMS), start = 1 + Math.floor(Math.random() * 3);
  const steps = cell.slice(1).map(() => {
    const r = Math.random();
    return r < 0.35 ? -1 : r < 0.7 ? 1 : r < 0.85 ? 0 : r < 0.925 ? -2 : 2;
  });
  const shape = (dir: number) => {
    let x = start;
    return cell.map(([beat, len], n): [number, number, number] => {
      if (n) x = Math.max(0, Math.min(5, x + dir * steps[n - 1]));
      return [beat, x, len];
    });
  };
  const ending: [number, number, number][] = Math.random() < 0.5
    ? [[0, start, 3]]
    : [[1.5, Math.min(5, start + 1), 0.5], [2, start, 2]];
  const out: Phrase = [];
  [...form].forEach((part, b) => {
    // the chord's tones an octave and two up: the lead's notes, low to high
    const ladder = [...chords[b].keys.map(m => m + 12), ...chords[b].keys.map(m => m + 24)];
    const notes = part === 'A' ? shape(1) : part === 'B' ? shape(-1) : part === 'E' ? ending : [];
    for (const [beat, x, len] of notes) out.push([b, beat, ladder[x], len]);
  });
  return out;
}

const CYCLE = 16; // four times round the loop: keys and drums, the phrase twice, then a breath
const TAPE = 3 * CYCLE; // a tape plays three cycles, a couple of minutes, before the next
let tapeNo = 0, tape = FIRST, nextBar = 0, bar = 0, written = Math.floor(Math.random() * FIRST.phrases!.length);
let line: Phrase = [], pushed = false;
/** The bar's length and the beat's, set by the tape playing. */
let BAR = 240 / FIRST.bpm, BEAT = BAR / 4;
function nextTape() {
  tapeNo = (tapeNo + 1 + Math.floor(Math.random() * LOOPS.length)) % (LOOPS.length + 1);
  tape = tapeFrom(tapeNo);
  BAR = 240 / tape.bpm; BEAT = BAR / 4;
  bar = 0;
}

/** A muffled electric-piano key: a round sine that fades, and a soft octave above it. */
const key = (f: number, at: number, g: number, len = BAR * 0.95): Voice[] => [
  { ...tone('sine', f, len, g, at), attack: 0.02 },
  tone('sine', f * 2, Math.min(len, BAR * 0.4), g * 0.2, at),
];
/** The keys rolled lightly upward, as a hand plays them. */
const roll = (c: Chord, at: number, g: number, len?: number) =>
  c.keys.flatMap((m, k) => key(hz(m), at + 0.015 + k * 0.018 + Math.random() * 0.006, g * (0.9 + Math.random() * 0.2), len));
const bassNote = (c: Chord, at: number, len: number, g = 0.09): Voice => ({ ...tone('sine', hz(c.bass), len, g, at), attack: 0.03 });
/** The lead: a breathy sine with a little body, like a soft flute through old tape. */
const flute = (f: number, at: number, len: number, g: number): Voice[] => [
  { ...tone('sine', f, len, g, at), attack: 0.04 },
  { ...tone('triangle', f, len * 0.7, g * 0.2, at), attack: 0.04 },
];
/** Or a high key that rings and fades, picked out with one finger. */
const keyLead = (f: number, at: number, len: number, g: number): Voice[] => [
  { ...tone('sine', f, Math.max(len, BEAT * 1.5), g * 1.1, at), attack: 0.01 },
  tone('sine', f * 2, BEAT * 0.5, g * 0.15, at),
];
/** Where a beat of the bar falls, the half beats swung late. */
const beatAt = (at: number, beat: number) => at + Math.floor(beat) * BEAT + (beat % 1 ? SWING * BEAT : 0);

/**
 * One bar of the tune: the keys, bass and any lead (which duck under the kick), the drums, and the
 * kick times to duck on. Exported so the tests can hear the loop come round.
 */
export function musicBar(at: number, dusk: boolean): { tune: Voice[]; drums: Voice[]; kicks: number[] } {
  if (bar >= TAPE) nextTape();
  const i = bar++, n = i % 4, chord = tape.chords[n], inCycle = i % CYCLE, round = Math.floor(inCycle / 4);
  if (inCycle === 0) {
    // a new line for each cycle: the next written one, or a new idea; now and then none at all
    line = tape.phrases ? tape.phrases[written++ % tape.phrases.length] : Math.random() < 0.8 ? compose(tape.chords) : [];
  }
  const tune: Voice[] = [];
  // a chord pushed early in the bar before has already sounded, and rings on
  if (!pushed) {
    if (tape.bounce) tune.push(bassNote(chord, at, BEAT * 1.8), bassNote(chord, beatAt(at, 2.5), BEAT * 1.3, 0.07));
    else tune.push(bassNote(chord, at, BAR * 0.95));
    roll(chord, at, 0.015, tape.comp === 'twice' ? BEAT * 2.4 : undefined).forEach(v => tune.push(v));
    if (tape.comp === 'twice') tune.push(...roll(chord, beatAt(at, 2.5), 0.01, BEAT * 1.4));
  }
  // every other bar, the next chord comes in on the last swung eighth, ahead of the beat
  pushed = tape.comp === 'push' && n % 2 === 1 && inCycle < CYCLE - 1;
  if (pushed) {
    const next = tape.chords[(n + 1) % 4], t = beatAt(at, 3.5), len = at + BAR - t + BAR * 0.9;
    tune.push(bassNote(next, t, len), ...roll(next, t, 0.015, len));
  }
  if (round === 1 || round === 2) {
    const play = tape.lead === 'flute' ? flute : keyLead;
    for (const [b, beat, m, len] of line) {
      if (b !== n) continue;
      tune.push(...play(hz(m), beatAt(at, beat) + (Math.random() - 0.5) * 0.02, len * BEAT, (dusk ? 0.7 : 1) * (beat % 1 ? 0.034 : 0.04)));
    }
  }
  // the drums sit out the last two bars of the cycle, and come back in with the next
  if (inCycle >= CYCLE - 2) return { tune, drums: [], kicks: [] };
  return { tune, ...beatBar(at, dusk, n === 3) };
}

// The beat, up front: four lazy beats a bar, a round kick, a crunchy snare on two and four that
// drags a little behind, lightly swung hats, and the odd pop of an old record. Each tape has its
// own kick pattern and hats. At dusk the hats drop out and it all plays quieter.
const SWING = 0.57; // the off-beat lands a little late: a lean, not a jazz shuffle
const DRAG = 0.022; // the snare sits this far behind the beat, every time: laid back, not sloppy
/** A little human slop on every hit, much smaller than the drag. */
const slop = () => (Math.random() - 0.5) * 0.01;
const kick = (at: number, g: number) => [tone('sine', 110, 0.38, 0.34 * g, at, 44), noise(200, 0.05, 0.14 * g, at)];
const snare = (at: number, g: number) => [noise(1700, 0.18, 0.24 * g, at, 1000, 0.8), noise(4000, 0.08, 0.06 * g, at, undefined, 1), tone('triangle', 190, 0.08, 0.06 * g, at, 150)];
/** A rimshot: the stick across the rim, a short wooden click. */
const rim = (at: number, g: number) => [noise(1900, 0.05, 0.3 * g, at, undefined, 5), tone('triangle', 420, 0.04, 0.1 * g, at, 380)];
const hat = (at: number, g: number) => noise(4200, 0.035, 0.1 * g, at, undefined, 1.5);

function beatBar(at: number, dusk: boolean, turn: boolean): { drums: Voice[]; kicks: number[] } {
  const g = dusk ? 0.6 : 1, back = tape.rim ? rim : snare;
  const b = (n: number) => beatAt(at, n) + slop();
  const kicks = tape.kick.map(b);
  const drums: Voice[] = [...kicks.flatMap(t => kick(t, g)), ...back(b(1) + DRAG, g), ...back(b(3) + DRAG, g)];
  // now and then a ghost kick, just before the third beat or just after it, where none falls already
  const ghost = Math.random() < 0.4 ? 1.5 : Math.random() < 0.3 ? 2.5 : 0;
  if (ghost && !tape.kick.includes(ghost)) { const t = b(ghost); drums.push(...kick(t, g * 0.6)); kicks.push(t); kicks.sort((x, y) => x - y); }
  // a ghost snare, barely touched, on the swung eighth before the bar turns; at the loop's turn, sometimes two
  if (Math.random() < 0.3) drums.push(...snare(b(3.5) + DRAG, g * 0.3));
  if (turn && Math.random() < 0.3) drums.push(...snare(b(2.5) + DRAG, g * 0.25));
  // hats a shade late too, the off-beats softer, no two quite alike; an open hat now and then as the loop turns
  if (!dusk) {
    for (let n = 0; n < 4; n++) {
      drums.push(hat(b(n) + 0.008, 0.8 * (0.85 + Math.random() * 0.3)));
      if (tape.hats === 8 || (n === 3 && Math.random() < 0.5)) drums.push(hat(b(n + 0.5) + 0.008, 0.5 * (0.85 + Math.random() * 0.3)));
    }
    if (turn && Math.random() < 0.25) drums.push(noise(5000, 0.3, 0.07, b(3.5) + 0.008, undefined, 1.2));
  }
  // vinyl: a few faint pops
  for (let i = 0, k = 2 + Math.floor(Math.random() * 4); i < k; i++) drums.push(noise(3500, 0.008, 0.04, at + Math.random() * BAR, undefined, 0.5));
  return { drums, kicks };
}

/** A bird: a few quick whistled sweeps, each one different. */
function birdCall(): Voice[] {
  const base = 2400 + Math.random() * 1400, n = 2 + Math.floor(Math.random() * 4);
  const out: Voice[] = [];
  let at = 0;
  for (let i = 0; i < n; i++) {
    const up = Math.random() < 0.5, d = 0.04 + Math.random() * 0.06;
    const f = base * (0.9 + Math.random() * 0.25);
    out.push(tone('sine', f, d, 0.03 + Math.random() * 0.02, at, f * (up ? 1.35 : 0.72)));
    at += d + 0.02 + Math.random() * 0.06;
  }
  return out;
}

/** A cricket: three trains of tiny pulses. */
const cricket = (): Voice[] =>
  [0, 0.28, 0.56].flatMap(k => [0, 0.03, 0.06, 0.09].map(j => tone('sine', 4300 + Math.random() * 300, 0.02, 0.018, k + j)));

/**
 * Called every frame. Once a sound has opened the audio context, a low wind bed breathes under the
 * farm, birds call by day and crickets at dusk (none in winter). It all falls away off the farm.
 */
export function ambience(s: Scene) {
  if (!ac || muted) return;
  const now = ac.currentTime;
  if (!bed) {
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac); src.loop = true;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420;
    const gain = ac.createGain();
    gain.gain.value = 0;
    // a slow swell, so the wind gusts rather than hisses
    const lfo = ac.createOscillator(), depth = ac.createGain();
    lfo.frequency.value = 0.09; depth.gain.value = 0.02;
    lfo.connect(depth); depth.connect(gain.gain);
    src.connect(lp); lp.connect(gain); gain.connect(master!);
    src.start(); lfo.start();
    bed = { gain, level: -1 };
  }
  const level = !s.active ? 0 : s.season === 3 ? 0.07 : 0.04;
  if (level !== bed.level) { bed.gain.gain.setTargetAtTime(level, now, 0.6); bed.level = level; }
  if (s.active && musicOn && now + 0.15 >= nextBar) {
    const at = Math.max(now + 0.05, nextBar);
    const { tune, drums, kicks } = musicBar(at, s.day > 0.78), bus = musicBus(ac);
    for (const v of tune) schedule(ac, pump!, v, 0);
    for (const v of drums) schedule(ac, bus, v, 0);
    // each kick pushes the rest down for a moment, and it swells back: the loop breathes
    for (const t of kicks) { pump!.gain.setTargetAtTime(0.55, t, 0.01); pump!.gain.setTargetAtTime(1, t + 0.06, 0.16); }
    nextBar = at + BAR;
  } else if (!s.active || !musicOn) { nextBar = 0; pushed = false; }
  // the record turns while the tune plays, a little quieter at dusk
  const hiss = s.active && musicOn ? (s.day > 0.78 ? 0.035 : 0.05) : 0;
  if (vinyl && hiss !== vinyl.level) { vinyl.gain.gain.setTargetAtTime(hiss, now, 0.8); vinyl.level = hiss; }
  if (!s.active || s.season === 3 || now < nextCall) return;
  const dusk = s.day > 0.78;
  const voices = dusk ? cricket() : birdCall();
  for (const v of voices) schedule(ac, master!, v, now);
  nextCall = now + (dusk ? 0.9 + Math.random() * 1.4 : 2 + Math.random() * 6);
}
