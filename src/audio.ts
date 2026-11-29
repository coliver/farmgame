// Synthesised sound effects (Web Audio). No audio files; every sound is a short list of voices.
import type { Cue } from './game';

/** Cues raised by the rules, plus sounds that belong to the interface and the score count. */
export type Sound = Cue | 'close' | 'chip' | 'mult' | 'total' | 'quotaMet';

export interface Voice {
  wave: OscillatorType | 'noise';
  freq: number;      // pitch in Hz; for noise, the band-pass centre
  to?: number;       // glide target for freq
  at: number;        // start delay, seconds
  dur: number;
  gain: number;
}

const tone = (wave: OscillatorType, freq: number, dur: number, gain: number, at = 0, to?: number): Voice =>
  ({ wave, freq, to, at, dur, gain });
const noise = (freq: number, dur: number, gain: number, at = 0, to?: number): Voice =>
  ({ wave: 'noise', freq, to, at, dur, gain });
const run = (freqs: number[], gap: number, dur: number, gain: number, at = 0, wave: OscillatorType = 'triangle') =>
  freqs.map((f, i) => tone(wave, f, dur, gain, at + i * gap));

export const SOUNDS: Record<Sound, Voice[]> = {
  // farm
  step: [noise(380, 0.06, 0.5)],
  till: [noise(600, 0.14, 0.6, 0, 200), tone('sine', 110, 0.12, 0.3, 0, 60)],
  untill: [noise(250, 0.18, 0.55, 0, 700), tone('sine', 70, 0.14, 0.25, 0, 120)],
  plant: [tone('sine', 330, 0.1, 0.3, 0, 220), noise(900, 0.05, 0.15)],
  water: [noise(1800, 0.28, 0.3, 0, 700), tone('sine', 900, 0.07, 0.12, 0.05, 500), tone('sine', 1100, 0.07, 0.1, 0.14, 650)],
  refill: [tone('sine', 300, 0.35, 0.2, 0, 700), noise(600, 0.35, 0.25, 0, 1400)],
  harvest: [noise(1400, 0.05, 0.25), ...run([523, 784], 0.06, 0.14, 0.28)],
  fertilise: [noise(300, 0.2, 0.4, 0, 900), tone('triangle', 220, 0.2, 0.18, 0, 330)],
  place: [tone('square', 160, 0.1, 0.18, 0, 90), noise(1200, 0.04, 0.3)],
  compost: [noise(250, 0.25, 0.55, 0, 120), tone('sine', 90, 0.2, 0.3, 0, 60)],
  forecast: run([659, 880, 1175, 1319], 0.05, 0.2, 0.15, 0, 'sine'),
  rain: [noise(2500, 0.8, 0.3, 0, 1500), tone('sine', 1300, 0.06, 0.08, 0.15, 800), tone('sine', 1000, 0.06, 0.08, 0.4, 600)],
  // interface
  select: [tone('triangle', 660, 0.05, 0.18)],
  deselect: [tone('triangle', 440, 0.05, 0.15)],
  open: run([392, 523], 0.05, 0.08, 0.18),
  close: run([523, 392], 0.05, 0.08, 0.14),
  deny: [tone('square', 170, 0.09, 0.14), tone('square', 130, 0.14, 0.14, 0.09)],
  // days and weeks
  newDay: run([392, 523, 659, 784], 0.1, 0.35, 0.18, 0.15),
  crows: [tone('sawtooth', 700, 0.16, 0.12, 0.7, 420), tone('sawtooth', 660, 0.2, 0.12, 0.92, 380)],
  cart: run([523, 659, 523, 784], 0.12, 0.25, 0.18),
  victory: run([392, 523, 659, 784, 659, 1047], 0.15, 0.5, 0.22),
  gameOver: run([392, 330, 262, 196], 0.22, 0.5, 0.25, 0, 'sine'),
  // the cart
  coin: [tone('square', 988, 0.07, 0.1), tone('square', 1319, 0.18, 0.1, 0.07)],
  pack: [noise(3000, 0.15, 0.35, 0, 800), ...run([587, 784, 988], 0.06, 0.2, 0.16, 0.1)],
  choose: run([523, 784, 1047], 0.06, 0.22, 0.2),
  reroll: [0, 0.07, 0.14].map(at => noise(2200, 0.05, 0.35, at, 1200)),
  // the shipping bin
  ship: [tone('sine', 130, 0.18, 0.45, 0, 70), noise(500, 0.08, 0.35)],
  chip: [tone('triangle', 392, 0.09, 0.25)],
  mult: [tone('square', 523, 0.08, 0.1), tone('triangle', 784, 0.12, 0.18)],
  total: [262, 392, 523].map(f => tone('triangle', f, 0.45, 0.18)),
  quotaMet: run([523, 659, 784, 1047], 0.11, 0.4, 0.22, 0.35),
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
export function schedule(ctx: BaseAudioContext, out: AudioNode, v: Voice, t0: number, pitch = 1) {
  const start = t0 + v.at, end = start + v.dur;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(v.gain, start + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  env.connect(out);

  let source: AudioScheduledSourceNode;
  let freq: AudioParam;
  if (v.wave === 'noise') {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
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
  if (muted || typeof AudioContext === 'undefined') return;
  if (!ac) {
    ac = new AudioContext();
    master = ac.createGain();
    master.gain.value = VOLUME;
    master.connect(ac.destination);
  }
  if (ac.state === 'suspended') void ac.resume();
  for (const v of SOUNDS[sound]) schedule(ac, master!, v, ac.currentTime, pitch);
}
