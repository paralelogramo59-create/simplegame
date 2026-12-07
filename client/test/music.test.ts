import { describe, it, expect } from 'vitest';
import {
  chord, dueSteps, hits, melody, midi, midiToHz, musicAudible, overChords, scheduleMusic, setMood, setMusicOn,
  STEPS_PER_BAR, TRACKS, DRUMS, type Mood,
} from '../src/music';
import { SFX_LEVEL, SOUNDS } from '../src/sfx';
import { audioGraph } from '../src/audio';

const isDrum = (w: string) => w in DRUMS;

describe('writing music', () => {
  it('names notes the usual way', () => {
    expect(midiToHz(69)).toBeCloseTo(440, 6);
    expect(midiToHz(57)).toBeCloseTo(220, 6);
    expect([midi('C4'), midi('F#3'), midi('Bb4'), midi('A4')]).toEqual([60, 54, 70, 69]);
  });
  it('builds chords from their names', () => {
    expect(chord('Am', 3)).toEqual([57, 60, 64]);
    expect(chord('F#', 3)).toEqual([54, 58, 61]);
    expect(chord('F#7', 3)).toEqual([54, 58, 61, 64]);
  });
  it('reads a melody bar: a note lasts over the holds after it, a rest is silent', () => {
    const m = melody(['E5 _ _ _ D5 _ . . C5 _ _ _ _ _ _ _']);
    expect(m.notes.slice(0, 8)).toEqual([76, null, null, null, 74, null, null, null]);
    expect([m.lens[0], m.lens[4], m.lens[8]]).toEqual([4, 2, 8]);
  });
  it('refuses a bar that is not sixteen steps', () => {
    expect(() => melody(['E5 _ _'])).toThrow();
    expect(() => hits('x.x', 1)).toThrow();
  });
  it('plays patterns over chords: root, fifth, octave and chord tones', () => {
    const b = overChords(['Am'], 2, 'R...F...O...2...');
    expect([b.notes[0], b.notes[4], b.notes[8], b.notes[12]]).toEqual([45, 52, 57, 52]);
  });
  it('marks drum hits and accents', () => {
    const h = hits('x...X...........', 1);
    expect([h.notes[0], h.notes[4], h.notes[1]]).toEqual([60, 64, null]);
  });
});

describe('the tracks', () => {
  const moods = Object.keys(TRACKS) as Mood[];
  it('cover the menu, every phase, bosses and duels', () => {
    expect(moods.sort()).toEqual(['boss', 'calm', 'cellar', 'duel', 'forge', 'library', 'sewer']);
  });
  it('are eight bars, every voice looping together, notes in range, and no note running past the loop', () => {
    for (const mood of moods) {
      for (const v of TRACKS[mood].voices) {
        expect(v.notes, `${mood} ${v.wave}`).toHaveLength(8 * STEPS_PER_BAR);
        expect(v.gate > 0 && v.gate <= 1).toBe(true);
        v.notes.forEach((n, i) => {
          if (n === null) return;
          expect(n >= 36 && n <= 96, `${mood} note ${n}`).toBe(true);
          expect(i + (v.lens?.[i] ?? 1)).toBeLessThanOrEqual(v.notes.length);
        });
      }
    }
  });
  it('each has a beat, a bass line and a lead', () => {
    for (const mood of moods) {
      const vs = TRACKS[mood].voices;
      expect(vs.some((v) => isDrum(v.wave)), mood).toBe(true);
      expect(vs.some((v) => !isDrum(v.wave) && v.notes.some((n) => n !== null && n < 48)), mood).toBe(true);
      expect(vs.some((v) => v.wave === 'square' && (v.hold ?? 0) > 0), mood).toBe(true);
    }
  });
  it('each has a bright voice (square or saw) in the range a phone speaker plays, loud enough to be heard', () => {
    for (const [name, track] of Object.entries(TRACKS)) {
      const bright = track.voices.filter((v) => (v.wave === 'square' || v.wave === 'sawtooth') && v.vol >= 0.018 && v.notes.every((n) => n === null || n >= 55));
      expect(bright.length, name).toBeGreaterThan(0);
    }
  });
  it('sit under the effects: every effect peaks above the loudest music voice', () => {
    const loudestVoice = Math.max(...Object.values(TRACKS).flatMap((t) => t.voices.filter((v) => !isDrum(v.wave)).map((v) => v.vol * (t.gain ?? 1))));
    for (const [name, tones] of Object.entries(SOUNDS)) {
      expect(Math.max(...tones.map((t) => t.vol)) * SFX_LEVEL, name).toBeGreaterThan(loudestVoice);
    }
  });
});

describe('dueSteps', () => {
  it('lists the steps that start inside the look-ahead window', () => {
    const { times, next } = dueSteps(0, 0, 0.25, 0.1);
    expect(times).toHaveLength(3);
    expect(times[2]).toBeCloseTo(0.2, 9);
    expect(next).toBeCloseTo(0.3, 9);
  });
  it('picks up where it left off', () => {
    const { times } = dueSteps(0.3, 0.1, 0.25, 0.1);
    expect(times).toHaveLength(1);
    expect(times[0]).toBeCloseTo(0.3, 9);
  });
  it('skips the backlog after the phone slept, instead of playing it all at once', () => {
    const { times, next } = dueSteps(1, 10, 0.25, 0.1);
    expect(times).toHaveLength(3);
    expect(times[0]).toBeCloseTo(10, 9);
    expect(next).toBeCloseTo(10.3, 9);
  });
});

describe('musicAudible', () => {
  it('needs both Som and Música on', () => {
    expect(musicAudible(false, true)).toBe(true);
    expect(musicAudible(true, true)).toBe(false);
    expect(musicAudible(false, false)).toBe(false);
  });
});

/** Unit test with a stub audio context: records each oscillator's pitch, start time and the music bus it ends up in. */
function stubAudio() {
  const started: { hz?: number; at: number; node: any }[] = [];
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime(v: number) { (this as any).rampedTo = v; }, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const all: any[] = [];
  const node = (extra: object = {}): any => {
    const n: any = {
      gain: param(), frequency: param(), Q: param(), detune: param(), pan: param(),
      threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
      // The first connection is the main path (later ones are reverb sends).
      connect(t: any) { n.to ??= t; return t; }, disconnect() { n.disconnected = true; }, stop() {},
      ...extra,
    };
    all.push(n);
    return n;
  };
  const ctx: any = {
    state: 'running', currentTime: 0, sampleRate: 1000, destination: node(),
    createGain: () => node(), createBiquadFilter: () => node(), createWaveShaper: () => node(),
    createStereoPanner: () => node(), createConvolver: () => node(), createDynamicsCompressor: () => node(),
    createBuffer: (_ch: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => { const s = node({ start(t: number) { started.push({ at: t, node: s }); } }); return s; },
    createOscillator: () => {
      const o = node({ start(t: number) { started.push({ hz: o.hz, at: t, node: o }); } });
      o.frequency = { ...param(), setValueAtTime(v: number) { o.hz ??= v; } };
      return o;
    },
  };
  /** The music bus a started source feeds: the node in its chain that connects to the master. */
  const busOf = (n: any) => {
    const master = audioGraph(ctx).master;
    for (let x = n; x; x = x.to) if (x.to === master) return x;
    return undefined;
  };
  return { ctx, started, busOf, all };
}

describe('scheduleMusic', () => {
  it('plays the mood\'s first step: each tonal voice at its note\'s pitch', () => {
    const { ctx, started } = stubAudio();
    setMood('duel');
    scheduleMusic(ctx);
    const on = TRACKS.duel.voices.filter((v) => v.notes[0] !== null);
    // Tonal voices at their notes, plus the pitched layers of any drum hitting on step 0.
    const first = new Set([
      ...on.filter((v) => !isDrum(v.wave)).map((v) => midiToHz(v.notes[0]!).toFixed(3)),
      ...on.filter((v) => isDrum(v.wave)).flatMap((v) => DRUMS[v.wave as keyof typeof DRUMS].filter((t) => t.wave !== 'noise').map((t) => t.from.toFixed(3))),
    ]);
    const t0 = Math.min(...started.map((s) => s.at));
    const heard = new Set(started.filter((s) => s.at === t0 && s.hz !== undefined).map((s) => s.hz!.toFixed(3)));
    expect(heard).toEqual(first);
    setMood(null);
  });
  it('a new mood replaces the old one: one track at a time, the old one fades out', () => {
    const { ctx, started, busOf } = stubAudio();
    setMood('duel');
    scheduleMusic(ctx);
    const oldBus = busOf(started[0].node);
    expect(oldBus).toBeDefined();
    setMood('calm');
    ctx.currentTime = 0.1;
    const before = started.length;
    scheduleMusic(ctx);
    // (A vibrato's wobble oscillator feeds a pitch, not a bus.)
    const after = started.slice(before).map((s) => busOf(s.node)).filter((b) => b !== undefined);
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((b) => b !== oldBus)).toBe(true);
    expect(new Set(after).size).toBe(1);
    expect(oldBus.gain.rampedTo).toBe(0);
    setMood(null);
  });
  it('fades the echo of the old track with it: its reverb send ramps to silence too', () => {
    const { ctx, all } = stubAudio();
    setMood('sewer');
    scheduleMusic(ctx);
    const reverb = audioGraph(ctx).reverb;
    const sends = all.filter((n) => n.to === reverb && n.gain.rampedTo === undefined);
    expect(sends.length).toBeGreaterThan(0);
    setMood('boss');
    expect(sends.some((n) => n.gain.rampedTo === 0)).toBe(true);
    setMood(null);
  });
  it('stays silent with Música off', () => {
    const { ctx, started } = stubAudio();
    setMusicOn(false);
    setMood('calm');
    scheduleMusic(ctx);
    expect(started).toHaveLength(0);
    setMusicOn(true);
    setMood(null);
  });
});
