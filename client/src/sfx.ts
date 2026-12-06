import { settings } from './settings';
/**
 * Small synthesized sound effects (Web Audio, no files). Each sound is one or more
 * tones: a waveform (or noise) sliding from one frequency to another with a quick
 * attack and an exponential fade.
 */

export type SoundName =
  | 'shoot' | 'enemyShoot' | 'hit' | 'enemyDie' | 'hurt' | 'pickup' | 'heart'
  | 'door' | 'bossBurst' | 'dash' | 'beep' | 'go' | 'win' | 'lose' | 'click'
  | 'enrage' | 'shield' | 'slam' | 'splat' | 'crack' | 'zap' | 'boom' | 'flame' | 'charged' | 'clang';

export interface Tone {
  wave: OscillatorType | 'noise';
  /** Start and end frequency, Hz (for noise: the low-pass cutoff). */
  from: number;
  to: number;
  /** Seconds. */
  dur: number;
  /** Peak gain, 0..1. */
  vol: number;
  /** Seconds after the sound starts. */
  delay?: number;
}

export const SOUNDS: Record<SoundName, Tone[]> = {
  shoot: [{ wave: 'square', from: 880, to: 440, dur: 0.07, vol: 0.06 }],
  enemyShoot: [{ wave: 'triangle', from: 420, to: 260, dur: 0.09, vol: 0.07 }],
  hit: [{ wave: 'noise', from: 2400, to: 600, dur: 0.07, vol: 0.18 }],
  enemyDie: [
    { wave: 'square', from: 520, to: 90, dur: 0.18, vol: 0.09 },
    { wave: 'noise', from: 1800, to: 200, dur: 0.16, vol: 0.12 },
  ],
  hurt: [
    { wave: 'sawtooth', from: 220, to: 70, dur: 0.22, vol: 0.13 },
    { wave: 'noise', from: 900, to: 150, dur: 0.18, vol: 0.12 },
  ],
  pickup: [
    { wave: 'triangle', from: 660, to: 660, dur: 0.08, vol: 0.16 },
    { wave: 'triangle', from: 880, to: 880, dur: 0.08, vol: 0.16, delay: 0.08 },
    { wave: 'triangle', from: 1320, to: 1320, dur: 0.16, vol: 0.16, delay: 0.16 },
  ],
  heart: [
    { wave: 'sine', from: 520, to: 780, dur: 0.12, vol: 0.18 },
    { wave: 'sine', from: 780, to: 1040, dur: 0.14, vol: 0.14, delay: 0.1 },
  ],
  door: [
    { wave: 'square', from: 140, to: 110, dur: 0.08, vol: 0.08 },
    { wave: 'square', from: 220, to: 330, dur: 0.12, vol: 0.06, delay: 0.08 },
  ],
  bossBurst: [{ wave: 'sawtooth', from: 160, to: 520, dur: 0.25, vol: 0.08 }],
  dash: [{ wave: 'noise', from: 400, to: 3000, dur: 0.2, vol: 0.08 }],
  beep: [{ wave: 'square', from: 660, to: 660, dur: 0.1, vol: 0.08 }],
  go: [{ wave: 'square', from: 990, to: 990, dur: 0.25, vol: 0.09 }],
  win: [
    { wave: 'triangle', from: 523, to: 523, dur: 0.14, vol: 0.18 },
    { wave: 'triangle', from: 659, to: 659, dur: 0.14, vol: 0.18, delay: 0.14 },
    { wave: 'triangle', from: 784, to: 784, dur: 0.14, vol: 0.18, delay: 0.28 },
    { wave: 'triangle', from: 1047, to: 1047, dur: 0.4, vol: 0.18, delay: 0.42 },
  ],
  lose: [
    { wave: 'triangle', from: 392, to: 392, dur: 0.18, vol: 0.16 },
    { wave: 'triangle', from: 330, to: 330, dur: 0.18, vol: 0.16, delay: 0.18 },
    { wave: 'triangle', from: 262, to: 240, dur: 0.5, vol: 0.16, delay: 0.36 },
  ],
  click: [{ wave: 'square', from: 1200, to: 900, dur: 0.03, vol: 0.05 }],
  enrage: [
    { wave: 'sawtooth', from: 90, to: 200, dur: 0.5, vol: 0.12 },
    { wave: 'noise', from: 400, to: 1800, dur: 0.4, vol: 0.08 },
  ],
  shield: [{ wave: 'triangle', from: 1300, to: 420, dur: 0.18, vol: 0.13 }],
  slam: [
    { wave: 'noise', from: 1200, to: 80, dur: 0.3, vol: 0.2 },
    { wave: 'sine', from: 120, to: 40, dur: 0.3, vol: 0.18 },
  ],
  splat: [{ wave: 'noise', from: 900, to: 200, dur: 0.15, vol: 0.1 }],
  /** Laser or bolt: a quick electric zap. */
  zap: [
    { wave: 'sawtooth', from: 1800, to: 600, dur: 0.08, vol: 0.06 },
    { wave: 'noise', from: 4000, to: 2000, dur: 0.05, vol: 0.05 },
  ],
  /** A firecracker going off. */
  boom: [
    { wave: 'noise', from: 1500, to: 120, dur: 0.18, vol: 0.16 },
    { wave: 'sine', from: 160, to: 60, dur: 0.15, vol: 0.12 },
  ],
  /** The gas beam: a roaring whoosh. */
  flame: [{ wave: 'noise', from: 500, to: 2500, dur: 0.4, vol: 0.12 }],
  /** The gas charge is full. */
  charged: [{ wave: 'triangle', from: 700, to: 1400, dur: 0.12, vol: 0.08 }],
  clang: [
    { wave: 'square', from: 1500, to: 1100, dur: 0.05, vol: 0.08 },
    { wave: 'noise', from: 3200, to: 1200, dur: 0.05, vol: 0.1 },
  ],
  /** A crate breaking: a dry crack and a short wooden knock. */
  crack: [
    { wave: 'noise', from: 1600, to: 300, dur: 0.12, vol: 0.16 },
    { wave: 'square', from: 220, to: 140, dur: 0.08, vol: 0.06, delay: 0.02 },
  ],
};

const DEFAULT_GAP_MS = 60;
/** Minimum time between two plays of the same sound; more frequent requests are dropped. */
export const MIN_GAP_MS: Partial<Record<SoundName, number>> = {
  shoot: 70,
  enemyShoot: 90,
  hit: 50,
  enemyDie: 60,
};

export function shouldPlay(name: SoundName, now: number, last: number | undefined): boolean {
  return last === undefined || now - last >= (MIN_GAP_MS[name] ?? DEFAULT_GAP_MS);
}

const MUTE_KEY = 'simplegame.muted';
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let muted = readMuted();
const lastPlayed = new Map<SoundName, number>();

function readMuted(): boolean {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try { localStorage.setItem(MUTE_KEY, value ? '1' : '0'); } catch { /* not persisted */ }
}

/**
 * Browsers only allow audio after a user gesture. Call from a tap or key press;
 * safe to call any number of times.
 */
export function unlockAudio(): void {
  try {
    if (!ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      ctx = new Ctx();
    }
    // 'suspended' before the first gesture; iOS also reports 'interrupted' after a call or
    // Siri. Anything but running gets a resume on the next tap.
    if (ctx.state !== 'running') void ctx.resume();
  } catch { /* no audio on this device */ }
}

export function play(name: SoundName): void {
  if (muted || settings().sfx <= 0 || !ctx || ctx.state !== 'running') return;
  const now = performance.now();
  if (!shouldPlay(name, now, lastPlayed.get(name))) return;
  lastPlayed.set(name, now);
  for (const tone of SOUNDS[name]) playTone(ctx, tone);
}

function playTone(audio: AudioContext, t: Tone): void {
  const start = audio.currentTime + (t.delay ?? 0);
  const end = start + t.dur;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, t.vol * settings().sfx), start + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  gain.connect(audio.destination);
  if (t.wave === 'noise') {
    const src = audio.createBufferSource();
    src.buffer = noiseBuffer(audio);
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(t.from, start);
    filter.frequency.exponentialRampToValueAtTime(t.to, end);
    src.connect(filter).connect(gain);
    src.start(start);
    src.stop(end + 0.02);
    return;
  }
  const osc = audio.createOscillator();
  osc.type = t.wave;
  osc.frequency.setValueAtTime(t.from, start);
  osc.frequency.exponentialRampToValueAtTime(t.to, end);
  osc.connect(gain);
  osc.start(start);
  osc.stop(end + 0.02);
}

/** One second of white noise, made once and reused. */
function noiseBuffer(audio: AudioContext): AudioBuffer {
  if (noise) return noise;
  noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

/** The shared audio context once unlocked by a tap (the music plays through it too). */
export function audioContext(): AudioContext | null {
  return ctx;
}
