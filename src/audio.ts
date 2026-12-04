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
let vinyl: { gain: GainNode; level: number } | null = null;

/**
 * The tune's own channel, made when it first plays: a soft saturation for warmth, a short delay
 * whose time sways so the pitch wobbles like worn tape (slow wow, quick flutter), then a low-pass
 * that leaves it dull and warm. Sound effects skip all this and stay crisp.
 */
function musicBus(ctx: AudioContext) {
  if (music) return music;
  music = ctx.createGain();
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

// A slow lofi tune: a jazz chord on an electric piano each bar, a bass note under it, and above
// them a short plucked phrase that comes back, a little different each time, until a new one takes
// its place. Sparse by day, sparser at dusk, silent off the farm.
const BAR = 3; // four beats at 80 a minute
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const SCALE = [62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81]; // D dorian, D4 to A5, for the tune
/** A low root for the bass, and the keys spread above it: 3rds, 7ths and 9ths, no root doubled. */
const CHORDS: { bass: number; keys: number[] }[] = [
  { bass: 38, keys: [53, 60, 64, 69] }, // Dm9
  { bass: 43, keys: [53, 59, 64, 69] }, // G13
  { bass: 36, keys: [52, 59, 62, 67] }, // Cmaj9
  { bass: 45, keys: [55, 60, 64, 71] }, // Am9
  { bass: 41, keys: [52, 57, 60, 67] }, // Fmaj9
  { bass: 40, keys: [55, 59, 62, 69] }, // Em7add11
];
const PROGRESSION = [0, 1, 2, 3, 4, 5, 0, 1]; // ii V I vi, IV iii ii V, and round again
let nextBar = 0, bar = 0;

/** One note of the phrase: which swung eighth of its bar, and which step of the scale. */
interface Note { slot: number; step: number }
const PHRASE_BARS = 4, PHRASE_PLAYS = 4; // a four-bar phrase, heard four times
/** Rhythms a bar of the phrase can take, as eighths: a few notes, room left between them. */
const RHYTHMS = [[0, 3, 4], [0, 2, 3, 6], [1, 3, 6], [0, 5], [2, 4, 7], [0, 3, 6], [0, 1, 4], [0, 6, 7]];
let phrase: Note[][] = [];

const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const clampStep = (s: number) => Math.max(4, Math.min(SCALE.length - 1, s));
/** The scale steps of the tune's range that belong to a chord. */
const chordSteps = (c: (typeof CHORDS)[number]) => {
  const sounding = new Set([c.bass, ...c.keys].map(m => m % 12));
  return SCALE.flatMap((m, i) => (i >= 4 && sounding.has(m % 12) ? [i] : []));
};
const nearest = (steps: number[], s: number) => steps.reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a));
/** A note a semitone above one of the chord's own grinds against it; slide it to the chord. */
function fit(s: number, c: (typeof CHORDS)[number]) {
  const sounding = new Set([c.bass, ...c.keys].map(m => m % 12)), pc = SCALE[s] % 12;
  return !sounding.has(pc) && sounding.has((pc + 11) % 12) ? nearest(chordSteps(c), s) : s;
}

/**
 * Make up a phrase over the progression's first four chords, shaped A B A C: the third bar answers
 * the first with the same rhythm and the same notes, fitted to its own chord. Each bar's first note
 * lands on the chord, and the phrase ends on it.
 */
function compose(): Note[][] {
  let step = 4 + Math.floor(Math.random() * 6);
  const bars: Note[][] = [];
  for (let i = 0; i < PHRASE_BARS; i++) {
    const chord = CHORDS[PROGRESSION[i]];
    if (i === 2) { bars.push(bars[0].map(n => ({ ...n, step: fit(n.step, chord) }))); continue; }
    bars.push(pick(RHYTHMS).map((slot, j) => {
      step = clampStep(step + Math.round((Math.random() - 0.5) * 4));
      if (j === 0 || Math.random() < 0.4) step = nearest(chordSteps(chord), step);
      return { slot, step: fit(step, chord) };
    }));
  }
  const last = bars[PHRASE_BARS - 1];
  last[last.length - 1].step = nearest(chordSteps(CHORDS[PROGRESSION[PHRASE_BARS - 1]]), last[last.length - 1].step);
  return bars;
}

/** The phrase's notes for one bar, as it is played this time round. */
function melody(i: number, at: number, dusk: boolean, chord: (typeof CHORDS)[number]): Voice[] {
  const inPhrase = i % (PHRASE_BARS * PHRASE_PLAYS), pass = Math.floor(inPhrase / PHRASE_BARS);
  if (inPhrase === 0 || !phrase.length) phrase = compose();
  const notes = phrase[inPhrase % PHRASE_BARS], out: Voice[] = [];
  notes.forEach((n, j) => {
    if (dusk && n.slot % 4) return;   // at dusk only the notes on the first and third beats
    if (pass === PHRASE_PLAYS - 1 && j) return; // the last time round it thins out, a breath before the next
    // played back a little differently each time, never on the first hearing
    const s = fit(pass && Math.random() < 0.12 ? clampStep(n.step + (Math.random() < 0.5 ? -1 : 1)) : n.step, chord);
    const end = j === notes.length - 1 && inPhrase % PHRASE_BARS === PHRASE_BARS - 1; // the phrase's last note rings on
    const t = at + Math.floor(n.slot / 2) * BEAT + (n.slot % 2 ? SWING * BEAT : 0) + (Math.random() - 0.5) * 0.03, f = hz(SCALE[s]);
    const g = n.slot % 4 ? 0.032 : 0.04; // the beat's notes a touch stronger
    out.push(tone('triangle', f, end ? 1.5 : 0.7, g, t), tone('sine', f * 2, 0.35, g / 5, t));
  });
  return out;
}


/** An electric-piano key: a round sine that fades, an octave shimmer, and the brief bell of the tine. */
const key = (f: number, at: number, g: number): Voice[] => [
  { ...tone('sine', f, BAR * 0.95, g, at), attack: 0.012 },
  tone('sine', f * 2, BAR * 0.5, g * 0.25, at),
  tone('sine', f * 7, 0.09, g * 0.12, at),
];

/** One bar of the tune. Exported so the tests can hear the phrase come back. */
export function musicBar(at: number, dusk: boolean): Voice[] {
  const i = bar++, chord = CHORDS[PROGRESSION[i % PROGRESSION.length]];
  const out: Voice[] = [{ ...tone('sine', hz(chord.bass), BAR * 0.95, 0.07, at), attack: 0.08 }];
  // the keys rolled lightly upward, as a hand plays them, none quite as hard as the last
  chord.keys.forEach((m, k) => out.push(...key(hz(m), at + 0.02 + k * 0.022 + Math.random() * 0.008, 0.016 * (0.85 + Math.random() * 0.3))));
  out.push(...melody(i, at, dusk, chord));
  // the drums sit out the last two bars of each phrase, and come back in with the next
  const rest = i % (PHRASE_BARS * PHRASE_PLAYS) >= PHRASE_BARS * PHRASE_PLAYS - 2;
  return rest ? out : out.concat(beatBar(at, dusk));
}

// A lofi beat under the tune: four lazy beats a bar, a soft dull kick, a muffled snare on two and
// four that drags a little behind, swung hats, and the odd pop of an old record. At dusk the hats
// drop out and it all plays quieter.
const BEAT = BAR / 4;
const SWING = 0.62; // the off-beat hat lands late, past the half
const DRAG = 0.022; // the snare sits this far behind the beat, every time: laid back, not sloppy
/** A little human slop on every hit, much smaller than the drag. */
const slop = () => (Math.random() - 0.5) * 0.01;
const kick = (at: number, g: number) => [tone('sine', 105, 0.32, 0.28 * g, at, 42), noise(180, 0.05, 0.12 * g, at)];
const snare = (at: number, g: number) => [noise(1500, 0.16, 0.2 * g, at, 900, 0.7), tone('triangle', 185, 0.07, 0.05 * g, at, 150)];
const hat = (at: number, g: number) => noise(4200, 0.035, 0.1 * g, at, undefined, 1.5);

function beatBar(at: number, dusk: boolean): Voice[] {
  const g = (dusk ? 0.55 : 1) * 0.55; // under the tune, not over it
  const b = (n: number) => at + n * BEAT + slop();
  const out: Voice[] = [...kick(b(0), g), ...snare(b(1) + DRAG, g), ...kick(b(2), g), ...snare(b(3) + DRAG, g)];
  // now and then a late ghost kick, just before the third beat, or a soft one after it
  if (Math.random() < 0.4) out.push(...kick(b(1 + SWING), g * 0.6));
  else if (Math.random() < 0.3) out.push(...kick(b(2 + SWING), g * 0.45));
  // a ghost snare, barely touched, on the swung eighth before the bar turns
  if (Math.random() < 0.3) out.push(...snare(b(3 + SWING) + DRAG, g * 0.3));
  // hats a shade late too, the off-beats softer, no two quite alike
  if (!dusk) for (let n = 0; n < 4; n++) out.push(hat(b(n) + 0.008, 0.8 * (0.85 + Math.random() * 0.3)), hat(b(n + SWING) + 0.008, 0.5 * (0.85 + Math.random() * 0.3)));
  // vinyl: a few faint pops
  for (let i = 0, k = 2 + Math.floor(Math.random() * 4); i < k; i++) out.push(noise(3500, 0.008, 0.04, at + Math.random() * BAR, undefined, 0.5));
  return out;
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
    for (const v of musicBar(at, s.day > 0.78)) schedule(ac, musicBus(ac), v, 0);
    nextBar = at + BAR;
  } else if (!s.active || !musicOn) nextBar = 0;
  // the record turns while the tune plays, a little quieter at dusk
  const hiss = s.active && musicOn ? (s.day > 0.78 ? 0.035 : 0.05) : 0;
  if (vinyl && hiss !== vinyl.level) { vinyl.gain.gain.setTargetAtTime(hiss, now, 0.8); vinyl.level = hiss; }
  if (!s.active || s.season === 3 || now < nextCall) return;
  const dusk = s.day > 0.78;
  const voices = dusk ? cricket() : birdCall();
  for (const v of voices) schedule(ac, master!, v, now);
  nextCall = now + (dusk ? 0.9 + Math.random() * 1.4 : 2 + Math.random() * 6);
}
