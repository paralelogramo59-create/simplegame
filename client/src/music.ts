/**
 * Background music, synthesized like the sound effects (no files): one looping track per mood,
 * eight bars of sixteenth-note steps, played by a look-ahead scheduler through the shared synth
 * (drums, bass, pads, arpeggios and a lead). "Som" off silences it too; "Música" off silences
 * only the music.
 */
import { audioGraph, renderTone, type Tone } from './audio';
import { audioContext, isMuted } from './sfx';
import { settings } from './settings';

/** Menu, the four phases' floors, a boss fight, a duel. */
export type Mood = 'calm' | 'cellar' | 'sewer' | 'forge' | 'library' | 'boss' | 'duel';

export type Drum = 'kick' | 'snare' | 'hat' | 'open' | 'metal' | 'tick';

export interface Voice {
  /** A waveform, or a drum. */
  wave: OscillatorType | Drum;
  /** Peak gain of each note (a drum's hits are scaled by it). */
  vol: number;
  /** How much of its length a note sounds (0..1]. */
  gate: number;
  /** MIDI note per step, null for a rest; loops. A drum hit is 60, an accented one 64. */
  notes: (number | null)[];
  /** Steps each note lasts (1 when unset). */
  lens?: number[];
  /** A low-pass on the voice: a fixed cutoff, or [start, end] across each note. */
  cut?: number | [number, number];
  attack?: number;
  /** Share of each note held at full level (unset: a pluck that fades at once). */
  hold?: number;
  spread?: number;
  vib?: number;
  rev?: number;
  pan?: number;
  /** Each note slides to this multiple of its pitch (a drip, a swoop). */
  glide?: number;
}

export interface Track {
  bpm: number;
  stepsPerBeat: number;
  /** Level of the whole track, so every mood sounds about as loud on a phone speaker (default 1). */
  gain?: number;
  voices: Voice[];
}

/** Synthesized drum hits (gains relative to the voice's level). */
export const DRUMS: Record<Drum, Tone[]> = {
  // A thump, plus a higher knock so a phone speaker (no low end) still hears the beat.
  kick: [
    { wave: 'sine', from: 150, to: 45, dur: 0.16, vol: 1 },
    { wave: 'triangle', from: 240, to: 110, dur: 0.05, vol: 0.35 },
    { wave: 'noise', from: 3000, to: 1500, dur: 0.012, vol: 0.2, filter: 'highpass' },
  ],
  snare: [
    { wave: 'noise', from: 1400, to: 1000, dur: 0.13, vol: 0.6, filter: 'highpass' },
    { wave: 'noise', from: 3500, to: 2500, dur: 0.1, vol: 0.3, filter: 'bandpass' },
    { wave: 'triangle', from: 230, to: 170, dur: 0.07, vol: 0.4 },
  ],
  hat: [{ wave: 'noise', from: 8000, to: 7000, dur: 0.035, vol: 0.35, filter: 'highpass' }],
  open: [{ wave: 'noise', from: 7000, to: 6000, dur: 0.18, vol: 0.3, filter: 'highpass' }],
  // An anvil: a ringing strike for the Fornalha.
  metal: [
    { wave: 'square', from: 2200, to: 2150, dur: 0.12, vol: 0.2, filter: 'lowpass', cut: [6000, 3000] },
    { wave: 'triangle', from: 3300, to: 3300, dur: 0.3, vol: 0.2, rev: 0.4 },
    { wave: 'noise', from: 5000, to: 4000, dur: 0.03, vol: 0.2, filter: 'highpass' },
  ],
  // A clock in the Biblioteca.
  tick: [
    { wave: 'noise', from: 9000, to: 8000, dur: 0.012, vol: 0.4, filter: 'highpass' },
    { wave: 'sine', from: 2400, to: 2400, dur: 0.02, vol: 0.15 },
  ],
};

const isDrum = (w: Voice['wave']): w is Drum => w in DRUMS;

// ---- Writing music: notes, chords and bars of sixteen steps -------------------------------

export const STEPS_PER_BAR = 16;
const PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** MIDI number of a note name: 'C4' is 60, 'F#3' 54, 'Bb4' 70. */
export function midi(name: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return PITCH[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (Number(m[3]) + 1);
}

const QUALITY: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10] };

/** A chord's notes from its name ('Am', 'F#', 'Bb', 'F#7'), rooted in the given octave. */
export function chord(name: string, octave: number): number[] {
  const m = /^([A-G][#b]?)(m7|m|dim|7)?$/.exec(name);
  if (!m) throw new Error(`bad chord ${name}`);
  const root = midi(`${m[1]}${octave}`);
  return QUALITY[m[2] ?? ''].map((i) => root + i);
}

interface Line { notes: (number | null)[]; lens: number[] }

function bar(tokens: string): string[] {
  const t = tokens.trim().split(/\s+/);
  if (t.length !== STEPS_PER_BAR) throw new Error(`a bar needs ${STEPS_PER_BAR} steps, got ${t.length}: ${tokens}`);
  return t;
}

/** Steps to notes: a note starts where `start` returns one and lasts over the '_' after it. */
function line(tokens: string[], start: (tok: string, step: number) => number | null): Line {
  const notes: (number | null)[] = [];
  const lens: number[] = [];
  let last = -1;
  tokens.forEach((tok, i) => {
    if (tok === '_' && last >= 0) {
      notes.push(null);
      lens.push(1);
      lens[last]++;
      return;
    }
    const n = tok === '.' || tok === '_' ? null : start(tok, i);
    notes.push(n);
    lens.push(1);
    last = n === null ? -1 : i;
  });
  return { notes, lens };
}

/** A melody: one bar per string, each step a note name, '_' to hold, '.' to rest. */
export function melody(bars: string[]): Line {
  return line(bars.flatMap(bar), (tok) => midi(tok));
}

/** A pattern over a chord per bar: digits pick chord notes (4 and up go an octave higher), R/F/O/T are root, fifth, octave and third. */
export function overChords(chords: string[], octave: number, pattern: string): Line {
  const steps = chords.flatMap((name, b) => bar(pattern.replace(/(.)/g, '$1 ')).map((tok) => ({ tok, notes: chord(name, octave), b })));
  return line(steps.map((s) => s.tok), (tok, i) => {
    const notes = steps[i].notes;
    const idx = 'RTFO'.includes(tok) ? { R: 0, T: 1, F: 2, O: 4 }[tok as 'R'] : Number(tok);
    if (Number.isNaN(idx)) throw new Error(`bad step ${tok}`);
    const k = idx % 4 >= notes.length ? 0 : idx % 4;
    return notes[k] + (idx >= 4 ? 12 : 0);
  });
}

/** A held chord note per bar: chord tone `index` for all sixteen steps. */
export function pad(chords: string[], octave: number, index: number): Line {
  return overChords(chords, octave, `${index}${'-'.repeat(STEPS_PER_BAR - 1)}`.replace(/-/g, '_'));
}

/** Drum hits: 'x' a hit, 'X' an accent, '.' nothing; the pattern repeats to fill `bars`. */
export function hits(pattern: string, bars = 8): Line {
  const one = pattern.replace(/\s/g, '');
  if ((STEPS_PER_BAR * bars) % one.length !== 0) throw new Error(`pattern ${pattern} does not fit ${bars} bars`);
  const all = one.repeat((STEPS_PER_BAR * bars) / one.length);
  return { notes: [...all].map((c) => (c === 'X' ? 64 : c === 'x' ? 60 : null)), lens: [...all].map(() => 1) };
}

const voice = (l: Line, v: Omit<Voice, 'notes' | 'lens'>): Voice => ({ ...v, notes: l.notes, lens: l.lens });

// ---- The tracks ---------------------------------------------------------------------------

/** Menu: an inviting A minor tune over soft pads (Am F C G Am F G E). */
const CALM_CHORDS = ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'E'];
/** Porão: a bouncy, slightly spooky D minor crawl. */
const CELLAR_CHORDS = ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Gm', 'A'];
/** Esgoto: slow E minor with drips echoing in the dark. */
const SEWER_CHORDS = ['Em', 'Em', 'C', 'C', 'Am', 'Am', 'B', 'B'];
/** Fornalha: heavy C minor with anvils on the beat. */
const FORGE_CHORDS = ['Cm', 'Cm', 'Ab', 'Bb', 'Cm', 'Cm', 'Fm', 'G'];
/** Biblioteca: a hushed B minor music box with a ticking clock. */
const LIBRARY_CHORDS = ['Bm', 'G', 'Em', 'F#', 'Bm', 'G', 'Em', 'F#7'];
/** Boss: driving D minor with a menacing half-step (Dm Eb). */
const BOSS_CHORDS = ['Dm', 'Eb', 'Dm', 'Eb', 'Bb', 'C', 'A', 'A'];
/** Duel: fast E minor, ready to fight. */
const DUEL_CHORDS = ['Em', 'C', 'G', 'D', 'Em', 'C', 'D', 'B'];

const LEAD = { wave: 'square' as const, gate: 0.95, hold: 0.55, attack: 0.01 };
const PAD = { wave: 'sawtooth' as const, gate: 0.98, hold: 0.7, attack: 0.25, spread: 14 };

export const TRACKS: Record<Mood, Track> = {
  calm: {
    bpm: 92,
    stepsPerBeat: 4,
    voices: [
      voice(melody([
        'E5 _ _ _ D5 _ C5 _ B4 _ C5 _ A4 _ _ _',
        'A4 _ _ _ C5 _ F5 _ E5 _ _ _ C5 _ _ _',
        'G4 _ _ _ C5 _ E5 _ G5 _ _ _ E5 _ D5 _',
        'D5 _ _ _ _ _ B4 _ G4 _ _ _ . . . .',
        'E5 _ _ _ D5 _ C5 _ B4 _ C5 _ E5 _ _ _',
        'F5 _ _ _ E5 _ D5 _ C5 _ _ _ A4 _ _ _',
        'B4 _ _ _ D5 _ G5 _ F5 _ E5 _ D5 _ _ _',
        'G#4 _ _ _ B4 _ D5 _ E5 _ _ _ . . . .',
      ]), { ...LEAD, vol: 0.03, cut: 2600, vib: 12, rev: 0.35 }),
      voice(overChords(CALM_CHORDS, 4, '0.1.2.4.0.1.2.4.'), { wave: 'triangle', vol: 0.022, gate: 0.8, rev: 0.3, pan: 0.3 }),
      voice(pad(CALM_CHORDS, 3, 0), { ...PAD, vol: 0.014, cut: 1100, rev: 0.4, pan: -0.3 }),
      voice(pad(CALM_CHORDS, 3, 1), { ...PAD, vol: 0.014, cut: 1100, rev: 0.4 }),
      voice(pad(CALM_CHORDS, 3, 2), { ...PAD, vol: 0.014, cut: 1100, rev: 0.4, pan: 0.3 }),
      voice(overChords(CALM_CHORDS, 2, 'R_____R.R___F___'), { wave: 'triangle', vol: 0.045, gate: 0.9, hold: 0.6 }),
      voice(overChords(CALM_CHORDS, 2, 'R_____R.R___F___'), { wave: 'square', vol: 0.016, gate: 0.9, hold: 0.5, cut: [900, 400] }),
      voice(hits('x.......x.....x.'), { wave: 'kick', vol: 0.09, gate: 1 }),
      voice(hits('..x...x...x...x.'), { wave: 'hat', vol: 0.05, gate: 1, pan: 0.2 }),
    ],
  },
  cellar: {
    bpm: 104,
    stepsPerBeat: 4,
    gain: 1.15,
    voices: [
      voice(melody([
        'D5 _ . A4 . D5 . F5 _ _ E5 _ D5 _ . .',
        'C5 _ D5 _ A4 _ _ _ . . F4 _ A4 _ . .',
        'Bb4 _ . D5 . F5 . Bb5 _ _ A5 _ F5 _ . .',
        'G5 _ F5 _ E5 _ C5 _ E5 _ _ _ . . . .',
        'D5 _ . A4 . D5 . F5 _ _ E5 _ D5 _ . .',
        'F5 _ E5 _ D5 _ C5 _ D5 _ _ _ A4 _ . .',
        'G4 _ Bb4 _ D5 _ G5 _ F5 _ E5 _ D5 _ Bb4 _',
        'A4 _ C#5 _ E5 _ _ _ A5 _ _ _ . . . .',
      ]), { ...LEAD, vol: 0.03, cut: 2200, rev: 0.3 }),
      voice(overChords(CELLAR_CHORDS, 5, '0...2...4...2...'), { wave: 'triangle', vol: 0.018, gate: 0.6, rev: 0.55, pan: 0.4 }),
      voice(pad(CELLAR_CHORDS, 3, 0), { ...PAD, vol: 0.011, cut: 800, rev: 0.4, pan: -0.3 }),
      voice(pad(CELLAR_CHORDS, 3, 2), { ...PAD, vol: 0.011, cut: 800, rev: 0.4, pan: 0.3 }),
      voice(overChords(CELLAR_CHORDS, 2, 'R.R.O.R.R.R.O.F.'), { wave: 'square', vol: 0.045, gate: 0.7, cut: [1300, 300] }),
      voice(overChords(CELLAR_CHORDS, 2, 'R...............'), { wave: 'triangle', vol: 0.05, gate: 0.9, hold: 0.4 }),
      voice(hits('x.....x.x.......'), { wave: 'kick', vol: 0.09, gate: 1 }),
      voice(hits('....x.......x...'), { wave: 'snare', vol: 0.045, gate: 1, rev: 0.3 }),
      voice(hits('x.x.x.x.x.x.x.x.'), { wave: 'hat', vol: 0.03, gate: 1, pan: 0.25 }),
    ],
  },
  sewer: {
    bpm: 76,
    stepsPerBeat: 4,
    gain: 1.25,
    voices: [
      voice(melody([
        'B4 _ _ _ _ _ _ _ G4 _ _ _ A4 _ B4 _',
        'E4 _ _ _ _ _ _ _ . . . . . . . .',
        'C5 _ _ _ B4 _ _ _ G4 _ _ _ E4 _ _ _',
        'G4 _ _ _ _ _ _ _ . . . . . . . .',
        'A4 _ _ _ C5 _ _ _ E5 _ _ _ D5 _ C5 _',
        'B4 _ _ _ _ _ _ _ . . . . . . . .',
        'D#5 _ _ _ C5 _ _ _ B4 _ _ _ A4 _ _ _',
        'F#4 _ _ _ _ _ _ _ . . . . . . . .',
      ]), { ...LEAD, vol: 0.026, cut: 1400, vib: 20, hold: 0.7, rev: 0.55 }),
      // Drips: short sines that rise, far away in the tunnel.
      voice(overChords(SEWER_CHORDS, 5, '....2.........0.'), { wave: 'sine', vol: 0.03, gate: 0.25, glide: 1.6, rev: 0.75, pan: -0.5 }),
      voice(overChords(SEWER_CHORDS, 5, '..........1.....'), { wave: 'sine', vol: 0.025, gate: 0.25, glide: 1.6, rev: 0.75, pan: 0.5 }),
      voice(pad(SEWER_CHORDS, 3, 0), { ...PAD, vol: 0.016, cut: 600, attack: 0.8, rev: 0.5, pan: -0.25 }),
      voice(pad(SEWER_CHORDS, 3, 2), { ...PAD, vol: 0.016, cut: 600, attack: 0.8, rev: 0.5, pan: 0.25 }),
      voice(overChords(SEWER_CHORDS, 2, 'R_______......F_'), { wave: 'triangle', vol: 0.045, gate: 0.95, hold: 0.6 }),
      voice(overChords(SEWER_CHORDS, 2, 'R_______......F_'), { wave: 'square', vol: 0.014, gate: 0.95, hold: 0.5, cut: 500 }),
      voice(hits('x.........x.....'), { wave: 'kick', vol: 0.08, gate: 1 }),
      voice(hits('........x.......'), { wave: 'snare', vol: 0.03, gate: 1, rev: 0.6 }),
    ],
  },
  forge: {
    bpm: 120,
    stepsPerBeat: 4,
    voices: [
      voice(melody([
        'C5 _ _ _ G4 _ C5 _ D5 _ Eb5 _ D5 _ C5 _',
        'G5 _ _ _ _ _ F5 _ Eb5 _ D5 _ C5 _ _ _',
        'Ab4 _ C5 _ Eb5 _ Ab5 _ G5 _ F5 _ Eb5 _ C5 _',
        'D5 _ _ _ Bb4 _ _ _ F5 _ _ _ D5 _ _ _',
        'C5 _ _ _ G4 _ C5 _ D5 _ Eb5 _ D5 _ C5 _',
        'Eb5 _ _ _ F5 _ G5 _ Bb5 _ _ _ G5 _ _ _',
        'Ab5 _ G5 _ F5 _ Eb5 _ C5 _ _ _ F5 _ _ _',
        'B4 _ _ _ D5 _ _ _ G5 _ _ _ . . . .',
      ]), { ...LEAD, vol: 0.03, cut: 3000, rev: 0.25 }),
      voice(pad(FORGE_CHORDS, 3, 0), { ...PAD, vol: 0.013, cut: 1600, spread: 20, rev: 0.3, pan: -0.3 }),
      voice(pad(FORGE_CHORDS, 3, 2), { ...PAD, vol: 0.013, cut: 1600, spread: 20, rev: 0.3, pan: 0.3 }),
      voice(overChords(FORGE_CHORDS, 2, 'RR.RR.RR.RR.R.O.'), { wave: 'sawtooth', vol: 0.04, gate: 0.8, cut: [1500, 400] }),
      voice(hits('x...x...x...x...'), { wave: 'kick', vol: 0.1, gate: 1 }),
      voice(hits('....x.......x...'), { wave: 'snare', vol: 0.06, gate: 1, rev: 0.2 }),
      voice(hits('..x...........x.'), { wave: 'metal', vol: 0.06, gate: 1, pan: 0.35 }),
      voice(hits('..x...x...x...x.'), { wave: 'hat', vol: 0.035, gate: 1, pan: -0.2 }),
    ],
  },
  library: {
    bpm: 84,
    stepsPerBeat: 4,
    gain: 1.2,
    voices: [
      voice(melody([
        'F#5 _ _ _ _ _ D5 _ C#5 _ B4 _ _ _ . .',
        'D5 _ _ _ B4 _ _ _ G4 _ _ _ . . . .',
        'E5 _ _ _ G5 _ F#5 _ E5 _ _ _ B4 _ . .',
        'A#4 _ _ _ C#5 _ _ _ F#5 _ _ _ . . . .',
        'B5 _ _ _ A5 _ F#5 _ D5 _ _ _ F#5 _ . .',
        'G5 _ _ _ F#5 _ D5 _ B4 _ _ _ . . . .',
        'G5 _ F#5 _ E5 _ D5 _ C#5 _ _ _ B4 _ . .',
        'A#4 _ _ _ _ _ _ _ C#5 _ _ _ E5 _ . .',
      ]), { ...LEAD, vol: 0.024, cut: 2000, vib: 10, hold: 0.6, rev: 0.45 }),
      // The music box.
      voice(overChords(LIBRARY_CHORDS, 5, '0.1.2.1.4.2.1.2.'), { wave: 'triangle', vol: 0.02, gate: 0.7, rev: 0.5, pan: 0.35 }),
      voice(pad(LIBRARY_CHORDS, 4, 1), { wave: 'triangle', vol: 0.014, gate: 0.98, hold: 0.7, attack: 0.5, rev: 0.4, pan: -0.3 }),
      voice(pad(LIBRARY_CHORDS, 4, 2), { wave: 'triangle', vol: 0.014, gate: 0.98, hold: 0.7, attack: 0.5, rev: 0.4, pan: 0.2 }),
      voice(overChords(LIBRARY_CHORDS, 2, 'R.....R...F.....'), { wave: 'triangle', vol: 0.065, gate: 0.5 }),
      voice(overChords(LIBRARY_CHORDS, 2, 'R.....R...F.....'), { wave: 'square', vol: 0.014, gate: 0.5, cut: 600 }),
      voice(hits('x...x...x...x...'), { wave: 'tick', vol: 0.05, gate: 1, pan: -0.4 }),
      voice(hits('x...............'), { wave: 'kick', vol: 0.06, gate: 1 }),
    ],
  },
  boss: {
    bpm: 152,
    stepsPerBeat: 4,
    voices: [
      voice(melody([
        'D5 _ _ _ _ _ _ _ Eb5 _ _ _ D5 _ _ _',
        'G5 _ _ _ F5 _ _ _ Eb5 _ _ _ D5 _ _ _',
        'A5 _ _ _ _ _ _ _ Bb5 _ _ _ A5 _ _ _',
        'G5 _ _ _ Bb5 _ _ _ Eb6 _ _ _ D6 _ _ _',
        'D6 _ _ _ _ _ _ _ C6 _ _ _ Bb5 _ _ _',
        'C6 _ _ _ Bb5 _ _ _ A5 _ _ _ G5 _ _ _',
        'A5 _ _ _ C#6 _ _ _ E6 _ _ _ C#6 _ _ _',
        'A5 _ _ _ _ _ _ _ _ _ _ _ . . . .',
      ]), { ...LEAD, vol: 0.03, cut: 3000, vib: 20, hold: 0.7, rev: 0.3 }),
      voice(overChords(BOSS_CHORDS, 4, '0.....0.....0...'), { wave: 'sawtooth', vol: 0.016, gate: 0.5, cut: [2600, 900], spread: 25, rev: 0.2, pan: -0.3 }),
      voice(overChords(BOSS_CHORDS, 4, '1.....1.....1...'), { wave: 'sawtooth', vol: 0.016, gate: 0.5, cut: [2600, 900], spread: 25, rev: 0.2, pan: 0.3 }),
      voice(overChords(BOSS_CHORDS, 2, 'R.RR.RR.R.RR.RO.'), { wave: 'sawtooth', vol: 0.042, gate: 0.8, cut: [1800, 450] }),
      voice(hits('x..x..x...x..x..'), { wave: 'kick', vol: 0.1, gate: 1 }),
      voice(hits('....x.......x...'), { wave: 'snare', vol: 0.06, gate: 1, rev: 0.2 }),
      voice(hits('x.x.x.x.x.x.x.x.'), { wave: 'hat', vol: 0.035, gate: 1, pan: 0.2 }),
      voice(hits('...............X'), { wave: 'open', vol: 0.04, gate: 1, pan: -0.2 }),
    ],
  },
  duel: {
    bpm: 140,
    stepsPerBeat: 4,
    voices: [
      voice(melody([
        'E5 _ _ _ B4 _ E5 _ G5 _ F#5 _ E5 _ D5 _',
        'E5 _ _ _ C5 _ _ _ G4 _ _ _ C5 _ D5 _',
        'D5 _ _ _ B4 _ D5 _ G5 _ A5 _ B5 _ _ _',
        'A5 _ _ _ F#5 _ _ _ D5 _ _ _ . . . .',
        'B5 _ _ _ A5 _ G5 _ F#5 _ G5 _ E5 _ _ _',
        'G5 _ _ _ E5 _ C5 _ E5 _ G5 _ C6 _ _ _',
        'A5 _ _ _ F#5 _ D5 _ F#5 _ A5 _ D6 _ _ _',
        'D#6 _ _ _ B5 _ _ _ F#5 _ _ _ D#5 _ _ _',
      ]), { ...LEAD, vol: 0.03, cut: 3500, rev: 0.25 }),
      voice(overChords(DUEL_CHORDS, 4, '0.2.4.2.0.2.4.2.'), { wave: 'sawtooth', vol: 0.013, gate: 0.6, cut: [2500, 1200], pan: 0.35 }),
      voice(pad(DUEL_CHORDS, 3, 0), { ...PAD, vol: 0.011, cut: 1200, rev: 0.3, pan: -0.3 }),
      voice(pad(DUEL_CHORDS, 3, 1), { ...PAD, vol: 0.011, cut: 1200, rev: 0.3, pan: 0.1 }),
      voice(overChords(DUEL_CHORDS, 2, 'R.O.R.O.R.O.R.O.'), { wave: 'square', vol: 0.04, gate: 0.7, cut: [1600, 400] }),
      voice(hits('x...x...x...x...'), { wave: 'kick', vol: 0.1, gate: 1 }),
      voice(hits('....x.......x...'), { wave: 'snare', vol: 0.06, gate: 1, rev: 0.2 }),
      voice(hits('x.x.x.x.x.x.x.xX'), { wave: 'hat', vol: 0.035, gate: 1, pan: 0.2 }),
    ],
  },
};

// ---- Playing ------------------------------------------------------------------------------

export function midiToHz(n: number): number {
  return 440 * 2 ** ((n - 69) / 12);
}

/** Seconds per step of a track. */
export const stepSeconds = (track: Track) => 60 / track.bpm / track.stepsPerBeat;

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

/**
 * Schedules one step of a track at `at` into `out`: every voice with a note starting on that
 * step. `gain` is the music volume. Exported to render the music offline too.
 */
export function playStep(ctx: BaseAudioContext, out: AudioNode, track: Track, step: number, at: number, gain: number, send?: AudioNode): void {
  const stepDur = stepSeconds(track);
  gain *= track.gain ?? 1;
  for (const v of track.voices) {
    const i = step % v.notes.length;
    const n = v.notes[i];
    if (n === null) continue;
    if (isDrum(v.wave)) {
      const accent = n > 60 ? 1.35 : 1;
      for (const t of DRUMS[v.wave]) renderTone(ctx, out, t, at, { gain: gain * v.vol * accent, pan: v.pan, send });
      continue;
    }
    const hz = midiToHz(n);
    const dur = stepDur * (v.lens?.[i] ?? 1) * v.gate;
    const cut = v.cut === undefined ? undefined : typeof v.cut === 'number' ? [v.cut, v.cut] as [number, number] : v.cut;
    renderTone(ctx, out, {
      wave: v.wave, from: hz, to: hz * (v.glide ?? 1), dur, vol: v.vol, attack: v.attack, hold: v.hold,
      filter: cut ? 'lowpass' : undefined, cut, spread: v.spread, vib: v.vib, rev: v.rev,
    }, at, { gain, pan: v.pan, send });
  }
}

const MUSIC_KEY = 'simplegame.music';
const LOOKAHEAD_S = 0.25;
const TICK_MS = 100;
const FADE_S = 0.6;

let mood: Mood | null = null;
let musicOn = readMusicOn();
let bus: GainNode | null = null;
/** The playing track's reverb send: faded and dropped with its bus, so no echo outlives a fade. */
let busRev: GainNode | null = null;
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
  const olds = [bus, busRev].filter((n): n is GainNode => n !== null);
  bus = null;
  busRev = null;
  for (const old of olds) {
    const now = old.context?.currentTime ?? 0;
    old.gain.cancelScheduledValues(now);
    old.gain.setValueAtTime(old.gain.value, now);
    old.gain.linearRampToValueAtTime(0, now + FADE_S);
    setTimeout(() => old.disconnect(), (FADE_S + LOOKAHEAD_S) * 1000 + 1500);
  }
}

/** Schedules the steps due in the next look-ahead window on the given audio context. */
export function scheduleMusic(ctx: AudioContext): void {
  if (!mood || !musicAudible(isMuted(), musicOn) || settings().music <= 0 || ctx.state !== 'running') {
    fadeOut();
    return;
  }
  if (!bus) {
    bus = ctx.createGain();
    // A short fade in, so a new track never starts with a jolt.
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.4);
    bus.connect(audioGraph(ctx).master);
    busRev = ctx.createGain();
    busRev.connect(audioGraph(ctx).reverb);
    nextTime = ctx.currentTime + 0.05;
  }
  const track = TRACKS[mood];
  const { times, next } = dueSteps(nextTime, ctx.currentTime, LOOKAHEAD_S, stepSeconds(track));
  for (const t of times) {
    playStep(ctx, bus, track, step, t, settings().music, busRev!);
    step++;
  }
  nextTime = next;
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
