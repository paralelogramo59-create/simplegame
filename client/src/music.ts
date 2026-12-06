/**
 * Background music, synthesized like the sound effects (no files): two short loops of
 * note steps, played through one music bus with a look-ahead scheduler, quieter than the
 * effects. "Som" off silences it too; "Música" off silences only the music.
 */
import { audioContext, isMuted } from './sfx';
import { settings } from './settings';

export type Mood = 'calm' | 'duel' | 'sewer' | 'forge' | 'library';

export interface Voice {
  wave: OscillatorType;
  /** Peak gain of each note; a track's voices together stay below every sound effect. */
  vol: number;
  /** How much of its step a note lasts (0..1]. */
  gate: number;
  /** MIDI note per step, null for a rest; loops. */
  notes: (number | null)[];
}

export interface Track {
  bpm: number;
  stepsPerBeat: number;
  voices: Voice[];
}

const _ = null;

export const TRACKS: Record<Mood, Track> = {
  // Menu and floor: an unhurried A minor walk (Am F C G).
  calm: {
    bpm: 92,
    stepsPerBeat: 2,
    voices: [
      {
        wave: 'triangle', vol: 0.02, gate: 0.9,
        notes: [45, _, _, _, 52, _, _, _, 41, _, _, _, 48, _, _, _, 48, _, _, _, 55, _, _, _, 43, _, _, _, 50, _, _, _],
      },
      {
        wave: 'square', vol: 0.022, gate: 0.5,
        notes: [69, _, 72, 76, _, 72, 69, _, 65, _, 69, 72, _, 69, 65, _, 67, _, 72, 76, _, 72, 67, _, 67, _, 71, 74, _, 71, 67, _],
      },
    ],
  },
  // Esgoto: slow and dripping, D minor with wide rests.
  sewer: {
    bpm: 76,
    stepsPerBeat: 2,
    voices: [
      {
        wave: 'triangle', vol: 0.02, gate: 0.95,
        notes: [50, _, _, _, _, _, 57, _, 58, _, _, _, _, _, 53, _, 48, _, _, _, _, _, 55, _, 57, _, _, _, _, _, 52, _],
      },
      {
        wave: 'square', vol: 0.02, gate: 0.4,
        notes: [_, _, 74, _, _, _, _, _, _, _, 70, _, _, 69, _, _, _, _, 72, _, _, _, _, _, _, _, 69, _, _, 65, _, _],
      },
    ],
  },
  // Fornalha: heavy and pressing, C minor, a stomping bass under a rising line.
  forge: {
    bpm: 112,
    stepsPerBeat: 2,
    voices: [
      {
        wave: 'sawtooth', vol: 0.02, gate: 0.4,
        notes: [48, _, 48, _, 60, _, 48, _, 58, _, 58, _, 58, _, 58, _, 56, _, 56, _, 56, _, 56, _, 55, _, 55, _, 55, _, 50, _],
      },
      {
        wave: 'square', vol: 0.022, gate: 0.35,
        notes: [60, _, _, 63, _, 67, _, _, 58, _, _, 62, _, 65, _, _, 56, _, _, 60, _, 63, _, _, 55, _, 59, _, 62, _, 67, _],
      },
    ],
  },
  // Biblioteca: a hushed, creeping B minor, a low pulse under a thin music-box line.
  library: {
    bpm: 84,
    stepsPerBeat: 2,
    voices: [
      {
        wave: 'square', vol: 0.02, gate: 0.6,
        notes: [47, _, _, _, 54, _, _, _, 43, _, _, _, 50, _, _, _, 45, _, _, _, 52, _, _, _, 42, _, _, _, 49, _, _, _],
      },
      {
        wave: 'square', vol: 0.018, gate: 0.3,
        notes: [71, _, _, 74, _, 78, _, _, 67, _, _, 71, _, 74, _, _, 69, _, _, 73, _, 76, _, _, 66, _, 69, _, 73, _, _, _],
      },
    ],
  },
  // Duel: a driving E minor (Em C G D), pulsing bass and a short motif.
  duel: {
    bpm: 140,
    stepsPerBeat: 2,
    voices: [
      {
        wave: 'square', vol: 0.025, gate: 0.5,
        notes: [40, 40, 52, 40, 40, 40, 52, 40, 36, 36, 48, 36, 36, 36, 48, 36, 43, 43, 55, 43, 43, 43, 55, 43, 38, 38, 50, 38, 38, 38, 50, 38],
      },
      {
        wave: 'square', vol: 0.018, gate: 0.35,
        notes: [76, _, 79, 76, _, 83, 81, _, 72, _, 76, 72, _, 79, 76, _, 79, _, 83, 79, _, 86, 83, _, 74, _, 78, 74, _, 81, 78, _],
      },
    ],
  },
};

export function midiToHz(n: number): number {
  return 440 * 2 ** ((n - 69) / 12);
}

/**
 * Step start times inside [now, now + lookahead), from nextTime, and the time after them.
 * After a long gap (phone locked, tab hidden) the loop picks up at now instead of
 * playing the missed steps all at once.
 */
export function dueSteps(nextTime: number, now: number, lookahead: number, stepDur: number): { times: number[]; next: number } {
  let t = nextTime < now - lookahead ? now : nextTime;
  const times: number[] = [];
  while (t < now + lookahead) {
    times.push(t);
    t += stepDur;
  }
  return { times, next: t };
}

export function musicAudible(muted: boolean, musicOn: boolean): boolean {
  return !muted && musicOn;
}

const MUSIC_KEY = 'simplegame.music';
const LOOKAHEAD_S = 0.25;
const TICK_MS = 100;
const FADE_S = 0.3;

let mood: Mood | null = null;
let musicOn = readMusicOn();
let bus: GainNode | null = null;
let step = 0;
let nextTime = 0;

function readMusicOn(): boolean {
  try { return localStorage.getItem(MUSIC_KEY) !== '0'; } catch { return true; }
}

export function isMusicOn(): boolean {
  return musicOn;
}

export function setMusicOn(on: boolean): void {
  musicOn = on;
  try { localStorage.setItem(MUSIC_KEY, on ? '1' : '0'); } catch { /* not persisted */ }
}

/** Which loop plays (null: none). The same mood again keeps the loop going without a restart. */
export function setMood(next: Mood | null): void {
  if (next === mood) return;
  mood = next;
  step = 0;
  fadeOut();
}

/** Fades out and drops the bus, so notes already scheduled on it die away. */
function fadeOut() {
  const old = bus;
  bus = null;
  if (!old) return;
  const ctx = old.context;
  const now = ctx?.currentTime ?? 0;
  old.gain.cancelScheduledValues(now);
  old.gain.setValueAtTime(old.gain.value, now);
  old.gain.linearRampToValueAtTime(0, now + FADE_S);
  setTimeout(() => old.disconnect(), (FADE_S + LOOKAHEAD_S) * 1000 + 100);
}

/** Schedules the notes due in the next look-ahead window on the given audio context. */
export function scheduleMusic(ctx: AudioContext): void {
  if (!mood || !musicAudible(isMuted(), musicOn) || settings().music <= 0 || ctx.state !== 'running') {
    fadeOut();
    return;
  }
  if (!bus) {
    bus = ctx.createGain();
    bus.connect(ctx.destination);
    nextTime = ctx.currentTime + 0.05;
  }
  const track = TRACKS[mood];
  const stepDur = 60 / track.bpm / track.stepsPerBeat;
  const { times, next } = dueSteps(nextTime, ctx.currentTime, LOOKAHEAD_S, stepDur);
  for (const t of times) {
    for (const v of track.voices) {
      const n = v.notes[step % v.notes.length];
      if (n !== null) playNote(ctx, bus, v, midiToHz(n), t, stepDur * v.gate);
    }
    step++;
  }
  nextTime = next;
}

function playNote(ctx: AudioContext, out: GainNode, v: Voice, hz: number, at: number, dur: number) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, v.vol * settings().music), at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  gain.connect(out);
  const osc = ctx.createOscillator();
  osc.type = v.wave;
  osc.frequency.setValueAtTime(hz, at);
  osc.connect(gain);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

let started = false;

/** Starts the scheduler once (from boot). Music waits for the audio unlock on the first tap. */
export function startMusic(): void {
  if (started) return;
  started = true;
  setInterval(() => {
    const ctx = audioContext();
    if (!ctx) return;
    // A hidden page (locked phone, other tab) gets no new notes; the loop resumes on return.
    if (document.hidden) return fadeOut();
    scheduleMusic(ctx);
  }, TICK_MS);
}
