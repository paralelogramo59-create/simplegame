import { settings } from './settings';
import { audioGraph, renderTone, type Tone } from './audio';
/**
 * Synthesized sound effects (Web Audio, no files). Each sound is a few layered tones (a body,
 * an attack, a tail), shaped by filters, a little grit and a stone-room reverb; most get a
 * small random change of pitch each time, so a burst of shots or hits never sounds stamped.
 */

export type { Tone };

export type SoundName =
  | 'shoot' | 'enemyShoot' | 'hit' | 'enemyDie' | 'hurt' | 'pickup' | 'heart'
  | 'door' | 'bossBurst' | 'dash' | 'beep' | 'go' | 'win' | 'lose' | 'click'
  | 'enrage' | 'shield' | 'slam' | 'splat' | 'crack' | 'zap' | 'boom' | 'flame' | 'charged' | 'clang'
  | 'coin' | 'buy' | 'clear' | 'bossDie' | 'stage' | 'warn' | 'react' | 'fizzle' | 'warp' | 'wave';

const C5 = 523.25, E5 = 659.26, G5 = 783.99, C6 = 1046.5, E6 = 1318.5, G6 = 1568, C7 = 2093;

export const SOUNDS: Record<SoundName, Tone[]> = {
  /** The player's shot: a soft, short "pew" with a breath of air. */
  shoot: [
    { wave: 'square', from: 1250, to: 560, dur: 0.07, vol: 0.05, filter: 'lowpass', cut: [4200, 1400] },
    { wave: 'noise', from: 6500, to: 2500, dur: 0.03, vol: 0.03, filter: 'highpass' },
  ],
  enemyShoot: [
    { wave: 'triangle', from: 540, to: 250, dur: 0.1, vol: 0.07 },
    { wave: 'noise', from: 1500, to: 700, dur: 0.05, vol: 0.04, filter: 'bandpass', q: 2 },
  ],
  /** A shot landing on a monster: a dull thud with a slap on top. */
  hit: [
    { wave: 'noise', from: 2600, to: 700, dur: 0.07, vol: 0.15, filter: 'bandpass', q: 1.2 },
    { wave: 'sine', from: 240, to: 110, dur: 0.08, vol: 0.12 },
  ],
  /** A monster pops: a falling buzz, a puff, and a tiny sparkle. */
  enemyDie: [
    { wave: 'square', from: 620, to: 90, dur: 0.2, vol: 0.07, filter: 'lowpass', cut: [3200, 400] },
    { wave: 'noise', from: 2200, to: 180, dur: 0.2, vol: 0.12 },
    { wave: 'triangle', from: 1400, to: 2000, dur: 0.07, vol: 0.04, delay: 0.03, rev: 0.3 },
  ],
  /** The player is hurt: a gritty growl and a punch in the gut. */
  hurt: [
    { wave: 'sawtooth', from: 290, to: 70, dur: 0.26, vol: 0.11, drive: 3, filter: 'lowpass', cut: [2600, 500] },
    { wave: 'noise', from: 1300, to: 150, dur: 0.2, vol: 0.1 },
    { wave: 'sine', from: 160, to: 50, dur: 0.2, vol: 0.15 },
  ],
  /** An item: a bright rising fanfare with a shimmer. */
  pickup: [
    { wave: 'triangle', from: C6, to: C6, dur: 0.1, vol: 0.13, rev: 0.3 },
    { wave: 'triangle', from: E6, to: E6, dur: 0.1, vol: 0.13, delay: 0.08, rev: 0.3 },
    { wave: 'triangle', from: G6, to: G6, dur: 0.1, vol: 0.13, delay: 0.16, rev: 0.3 },
    { wave: 'triangle', from: C7, to: C7, dur: 0.4, vol: 0.12, delay: 0.24, rev: 0.45, vib: 18 },
    { wave: 'square', from: C6, to: C6, dur: 0.4, vol: 0.03, delay: 0.24, filter: 'lowpass', cut: [3000, 1500], rev: 0.4 },
  ],
  /** A heart: a warm upward slide and a little bell. */
  heart: [
    { wave: 'sine', from: 520, to: 780, dur: 0.14, vol: 0.15, rev: 0.3 },
    { wave: 'sine', from: 780, to: 1040, dur: 0.2, vol: 0.12, delay: 0.1, rev: 0.4 },
    { wave: 'triangle', from: G6, to: G6, dur: 0.3, vol: 0.05, delay: 0.18, rev: 0.5 },
  ],
  /** A stone door or a trap switch: a grinding scrape and a low thump. */
  door: [
    { wave: 'noise', from: 500, to: 1100, dur: 0.28, vol: 0.12, filter: 'bandpass', q: 3, attack: 0.03 },
    { wave: 'square', from: 180, to: 110, dur: 0.12, vol: 0.05, filter: 'lowpass', cut: [1400, 500] },
    { wave: 'triangle', from: 330, to: 220, dur: 0.1, vol: 0.08, delay: 0.2 },
    { wave: 'sine', from: 95, to: 45, dur: 0.2, vol: 0.12, delay: 0.2 },
  ],
  /** A room cleared: the doors unlock under a three-note chime. */
  clear: [
    { wave: 'noise', from: 300, to: 520, dur: 0.18, vol: 0.07, filter: 'bandpass', q: 2.5, attack: 0.02 },
    { wave: 'triangle', from: G5, to: G5, dur: 0.12, vol: 0.1, rev: 0.4 },
    { wave: 'triangle', from: 987.77, to: 987.77, dur: 0.12, vol: 0.1, delay: 0.09, rev: 0.4 },
    { wave: 'triangle', from: 1174.66, to: 1174.66, dur: 0.35, vol: 0.1, delay: 0.18, rev: 0.5 },
  ],
  bossBurst: [
    { wave: 'sawtooth', from: 160, to: 560, dur: 0.25, vol: 0.07, drive: 2, filter: 'lowpass', cut: [800, 3000] },
    { wave: 'noise', from: 800, to: 3000, dur: 0.2, vol: 0.05, filter: 'bandpass', q: 1 },
  ],
  /** A charger winding up: a rising whoosh. */
  dash: [{ wave: 'noise', from: 500, to: 3200, dur: 0.22, vol: 0.2, filter: 'bandpass', q: 1.2, attack: 0.05 }],
  /** Countdown ticks and the start. */
  beep: [{ wave: 'square', from: 660, to: 660, dur: 0.1, vol: 0.07, filter: 'lowpass', cut: [3000, 2000], rev: 0.2 }],
  go: [
    { wave: 'square', from: 990, to: 990, dur: 0.3, vol: 0.07, filter: 'lowpass', cut: [4000, 2500], rev: 0.3 },
    { wave: 'square', from: 1320, to: 1320, dur: 0.3, vol: 0.05, filter: 'lowpass', cut: [4000, 2500], rev: 0.3 },
    { wave: 'noise', from: 5000, to: 3000, dur: 0.15, vol: 0.03, filter: 'highpass' },
  ],
  /** A floor or duel won: a short brass-like fanfare ending on a chord. */
  win: [
    { wave: 'square', from: C5, to: C5, dur: 0.12, vol: 0.07, filter: 'lowpass', cut: [3500, 2000], rev: 0.3 },
    { wave: 'triangle', from: C5, to: C5, dur: 0.12, vol: 0.1 },
    { wave: 'square', from: E5, to: E5, dur: 0.12, vol: 0.07, delay: 0.12, filter: 'lowpass', cut: [3500, 2000], rev: 0.3 },
    { wave: 'triangle', from: E5, to: E5, dur: 0.12, vol: 0.1, delay: 0.12 },
    { wave: 'square', from: G5, to: G5, dur: 0.12, vol: 0.07, delay: 0.24, filter: 'lowpass', cut: [3500, 2000], rev: 0.3 },
    { wave: 'triangle', from: G5, to: G5, dur: 0.12, vol: 0.1, delay: 0.24 },
    { wave: 'square', from: C6, to: C6, dur: 0.8, vol: 0.07, delay: 0.36, filter: 'lowpass', cut: [3500, 1500], vib: 15, rev: 0.4 },
    { wave: 'triangle', from: E5, to: E5, dur: 0.8, vol: 0.07, delay: 0.36, rev: 0.3 },
    { wave: 'triangle', from: G5, to: G5, dur: 0.8, vol: 0.07, delay: 0.36, rev: 0.3 },
    { wave: 'noise', from: 8000, to: 4000, dur: 0.5, vol: 0.03, delay: 0.36, filter: 'highpass', rev: 0.5 },
  ],
  /** Lost: a slow, sagging fall in a minor key. */
  lose: [
    { wave: 'triangle', from: 392, to: 392, dur: 0.2, vol: 0.12, rev: 0.3 },
    { wave: 'square', from: 392, to: 392, dur: 0.2, vol: 0.04, filter: 'lowpass', cut: [1200, 800] },
    { wave: 'triangle', from: 311.13, to: 311.13, dur: 0.2, vol: 0.12, delay: 0.2, rev: 0.3 },
    { wave: 'square', from: 311.13, to: 311.13, dur: 0.2, vol: 0.04, delay: 0.2, filter: 'lowpass', cut: [1200, 800] },
    { wave: 'triangle', from: 261.63, to: 246.94, dur: 0.8, vol: 0.12, delay: 0.4, vib: 25, rev: 0.4 },
    { wave: 'square', from: 130.81, to: 123.47, dur: 0.8, vol: 0.05, delay: 0.4, filter: 'lowpass', cut: [700, 300] },
  ],
  /** A menu button. */
  click: [
    { wave: 'triangle', from: 1800, to: 1200, dur: 0.03, vol: 0.07 },
    { wave: 'noise', from: 7000, to: 5000, dur: 0.015, vol: 0.02, filter: 'highpass' },
  ],
  /** A boss enrages: a gritty rising roar over a low rumble. */
  enrage: [
    { wave: 'sawtooth', from: 85, to: 210, dur: 0.55, vol: 0.1, drive: 4, filter: 'lowpass', cut: [400, 2400], spread: 25 },
    { wave: 'noise', from: 400, to: 1800, dur: 0.45, vol: 0.07, filter: 'bandpass', q: 1 },
    { wave: 'sine', from: 60, to: 90, dur: 0.5, vol: 0.12 },
  ],
  /** A boss starts an attack: two low pulses, so you look at it. */
  warn: [
    { wave: 'triangle', from: 220, to: 160, dur: 0.11, vol: 0.1 },
    { wave: 'triangle', from: 262, to: 190, dur: 0.14, vol: 0.1, delay: 0.13 },
  ],
  /** Two elements react (or a trigger goes off): a bright two-note chime. */
  react: [
    { wave: 'triangle', from: E6, to: E6, dur: 0.07, vol: 0.1, rev: 0.3 },
    { wave: 'triangle', from: G6, to: C7, dur: 0.16, vol: 0.1, delay: 0.06, rev: 0.4 },
  ],
  /** A reaction that works against the build: a sour slide down. */
  fizzle: [
    { wave: 'sawtooth', from: 520, to: 160, dur: 0.22, vol: 0.09, filter: 'lowpass', cut: [2400, 500] },
    { wave: 'noise', from: 2000, to: 400, dur: 0.15, vol: 0.06, filter: 'bandpass', q: 1 },
  ],
  /** A boss's third stage: a two-step siren over a heavy hit. */
  stage: [
    { wave: 'sawtooth', from: 300, to: 900, dur: 0.25, vol: 0.07, drive: 2, filter: 'lowpass', cut: [1200, 4000] },
    { wave: 'sawtooth', from: 300, to: 900, dur: 0.25, vol: 0.07, delay: 0.28, drive: 2, filter: 'lowpass', cut: [1200, 4000], rev: 0.4 },
    { wave: 'sine', from: 70, to: 38, dur: 0.5, vol: 0.15 },
    { wave: 'noise', from: 1500, to: 100, dur: 0.4, vol: 0.1 },
  ],
  /** A shield breaking: glass. */
  shield: [
    { wave: 'triangle', from: 1300, to: 420, dur: 0.18, vol: 0.1 },
    { wave: 'sine', from: 2637, to: 2637, dur: 0.3, vol: 0.05, rev: 0.5 },
    { wave: 'sine', from: 3951, to: 3951, dur: 0.25, vol: 0.035, delay: 0.01, rev: 0.5 },
    { wave: 'noise', from: 6000, to: 3000, dur: 0.12, vol: 0.06, filter: 'highpass' },
  ],
  /** A leaper landing: a heavy crash. */
  slam: [
    { wave: 'noise', from: 1400, to: 80, dur: 0.35, vol: 0.17 },
    { wave: 'sine', from: 120, to: 34, dur: 0.35, vol: 0.2 },
    { wave: 'square', from: 90, to: 50, dur: 0.12, vol: 0.05, drive: 3, filter: 'lowpass', cut: [600, 200] },
  ],
  /** Spit or ink landing: wet. */
  splat: [
    { wave: 'noise', from: 1000, to: 250, dur: 0.16, vol: 0.1, filter: 'bandpass', q: 4 },
    { wave: 'sine', from: 320, to: 90, dur: 0.1, vol: 0.08 },
  ],
  /** Laser or bolt: a quick electric zap. */
  zap: [
    { wave: 'sawtooth', from: 2000, to: 500, dur: 0.09, vol: 0.05, filter: 'lowpass', cut: [6000, 2000] },
    { wave: 'noise', from: 5000, to: 3000, dur: 0.05, vol: 0.04, filter: 'highpass' },
    { wave: 'square', from: 3000, to: 1500, dur: 0.04, vol: 0.02 },
  ],
  /** A firecracker going off. */
  boom: [
    { wave: 'noise', from: 2000, to: 100, dur: 0.25, vol: 0.16, rev: 0.2 },
    { wave: 'sine', from: 170, to: 45, dur: 0.22, vol: 0.16 },
    { wave: 'noise', from: 4000, to: 1500, dur: 0.05, vol: 0.05, filter: 'highpass' },
  ],
  /** A boss falls: a long blast with a rumble, then a glimmer. */
  bossDie: [
    { wave: 'noise', from: 2500, to: 60, dur: 1.1, vol: 0.2, rev: 0.5 },
    { wave: 'sine', from: 140, to: 30, dur: 0.9, vol: 0.2 },
    { wave: 'sawtooth', from: 220, to: 55, dur: 0.7, vol: 0.06, drive: 3, filter: 'lowpass', cut: [1500, 200] },
    { wave: 'triangle', from: C6, to: C6, dur: 0.5, vol: 0.05, delay: 0.35, rev: 0.6 },
    { wave: 'triangle', from: G6, to: G6, dur: 0.6, vol: 0.04, delay: 0.45, rev: 0.6 },
  ],
  /** The gas beam: a roaring whoosh. */
  flame: [
    { wave: 'noise', from: 500, to: 2400, dur: 0.4, vol: 0.2, filter: 'bandpass', q: 0.8, attack: 0.04 },
    { wave: 'noise', from: 400, to: 900, dur: 0.4, vol: 0.08 },
  ],
  /** The gas charge is full. */
  charged: [
    { wave: 'triangle', from: 700, to: 1400, dur: 0.12, vol: 0.08 },
    { wave: 'sine', from: 2100, to: 2100, dur: 0.18, vol: 0.04, delay: 0.08, rev: 0.4 },
  ],
  /** A shot glancing off armour. */
  clang: [
    { wave: 'square', from: 1500, to: 1150, dur: 0.06, vol: 0.06, filter: 'lowpass', cut: [5000, 3000] },
    { wave: 'triangle', from: 2350, to: 2350, dur: 0.18, vol: 0.05, rev: 0.3 },
    { wave: 'noise', from: 3500, to: 2000, dur: 0.05, vol: 0.08, filter: 'highpass' },
  ],
  /** A crate breaking: a dry crack and a short wooden knock. */
  crack: [
    { wave: 'noise', from: 1800, to: 350, dur: 0.12, vol: 0.15, filter: 'bandpass', q: 1.5 },
    { wave: 'square', from: 230, to: 140, dur: 0.08, vol: 0.05, delay: 0.015, filter: 'lowpass', cut: [900, 400] },
    { wave: 'noise', from: 900, to: 300, dur: 0.1, vol: 0.06, delay: 0.05 },
  ],
  /** A coin: the classic two-note ding. */
  coin: [
    { wave: 'square', from: 987.77, to: 987.77, dur: 0.07, vol: 0.05, filter: 'lowpass', cut: [4000, 4000] },
    { wave: 'square', from: E6, to: E6, dur: 0.22, vol: 0.05, delay: 0.07, filter: 'lowpass', cut: [4000, 2500], rev: 0.25 },
  ],
  /** Something bought: coins clink and a bright chime. */
  buy: [
    { wave: 'noise', from: 6000, to: 4000, dur: 0.06, vol: 0.05, filter: 'highpass' },
    { wave: 'square', from: E6, to: E6, dur: 0.08, vol: 0.05, filter: 'lowpass', cut: [4000, 3000] },
    { wave: 'square', from: 1760, to: 1760, dur: 0.1, vol: 0.05, delay: 0.08, filter: 'lowpass', cut: [4500, 3000] },
    { wave: 'triangle', from: 2637, to: 2637, dur: 0.3, vol: 0.04, delay: 0.16, rev: 0.4 },
  ],
  /** Teleport rune: a crystalline arcane shimmer. */
  warp: [
    { wave: 'sine', from: 440, to: 1320, dur: 0.18, vol: 0.12, rev: 0.45 },
    { wave: 'triangle', from: 880, to: 1760, dur: 0.22, vol: 0.08, delay: 0.05, rev: 0.5 },
  ],
  /** Reinforcement wave summoning: a deep resonant double pulse. */
  wave: [
    { wave: 'triangle', from: 180, to: 260, dur: 0.16, vol: 0.12, rev: 0.35 },
    { wave: 'triangle', from: 240, to: 360, dur: 0.2, vol: 0.11, delay: 0.14, rev: 0.4 },
  ],
};

/** Effects sit this much above their tone levels, clearly over the music (the master compressor catches piles). */
export const SFX_LEVEL = 2;

/** Tunes and signals keep their pitch; every other sound varies a little each time. */
const STEADY: ReadonlySet<SoundName> = new Set(['pickup', 'heart', 'clear', 'beep', 'go', 'win', 'lose', 'coin', 'buy', 'charged']);
/** How far a varying sound's pitch may move, either way. */
export const PITCH_JITTER = 0.05;

export function pitchFor(name: SoundName, random: number): number {
  return STEADY.has(name) ? 1 : 1 + (random * 2 - 1) * PITCH_JITTER;
}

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
      ctx = new Ctx({ latencyHint: 'interactive' });
    }
    // 'suspended' before the first gesture; iOS also reports 'interrupted' after a call or
    // Siri. Anything but running gets a resume on the next tap.
    if (ctx.state !== 'running') void ctx.resume();
  } catch { /* no audio on this device */ }
}

/**
 * Plays a sound now, at the effects volume. `pan` (-1 left .. 1 right) places it, for things
 * happening on one side of the room.
 */
export function play(name: SoundName, pan = 0): void {
  if (muted || settings().sfx <= 0 || !ctx || ctx.state !== 'running') return;
  const now = performance.now();
  if (!shouldPlay(name, now, lastPlayed.get(name))) return;
  lastPlayed.set(name, now);
  renderSound(ctx, audioGraph(ctx).master, name, ctx.currentTime, settings().sfx * SFX_LEVEL, pan);
}

/** Schedules every tone of a sound into `out` at `at` (also used to render sounds offline). */
export function renderSound(audio: BaseAudioContext, out: AudioNode, name: SoundName, at: number, gain = 1, pan = 0): void {
  const pitch = pitchFor(name, Math.random());
  for (const tone of SOUNDS[name]) renderTone(audio, out, tone, at, { gain, pitch, pan });
}

/** The shared audio context once unlocked by a tap (the music plays through it too). */
export function audioContext(): AudioContext | null {
  return ctx;
}
