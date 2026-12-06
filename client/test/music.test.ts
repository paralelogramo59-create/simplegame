import { describe, it, expect } from 'vitest';
import { dueSteps, midiToHz, musicAudible, scheduleMusic, setMood, setMusicOn, TRACKS } from '../src/music';
import { SOUNDS } from '../src/sfx';

describe('music data', () => {
  it('converts MIDI notes to pitch', () => {
    expect(midiToHz(69)).toBeCloseTo(440, 6);
    expect(midiToHz(57)).toBeCloseTo(220, 6);
  });
  it('is quieter than every sound effect', () => {
    const quietestEffect = Math.min(...Object.values(SOUNDS).flat().map((t) => t.vol));
    for (const track of Object.values(TRACKS)) {
      for (const v of track.voices) expect(v.vol).toBeLessThan(quietestEffect);
    }
  });
  it('has playable notes and voices that loop together', () => {
    for (const track of Object.values(TRACKS)) {
      const len = track.voices[0].notes.length;
      for (const v of track.voices) {
        expect(v.notes).toHaveLength(len);
        for (const n of v.notes) if (n !== null) expect(n >= 36 && n <= 96).toBe(true);
        expect(v.gate > 0 && v.gate <= 1).toBe(true);
      }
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

/** Unit test with a stub audio context: records each note's pitch, start time and output bus. */
function stubAudio() {
  const notes: { hz: number; at: number; bus: any }[] = [];
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime(v: number) { (this as any).rampedTo = v; }, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const ctx: any = {
    state: 'running', currentTime: 0, destination: { name: 'out' },
    createGain() {
      const g: any = { gain: param(), connect(n: any) { g.to = n; return n; }, disconnect() { g.disconnected = true; } };
      return g;
    },
    createOscillator() {
      const o: any = { type: '', frequency: { ...param(), setValueAtTime(v: number) { o.hz = v; } }, connect(n: any) { o.to = n; return n; }, start(t: number) { notes.push({ hz: o.hz, at: t, bus: o.to?.to }); }, stop() {} };
      return o;
    },
  };
  return { ctx, notes };
}

describe('scheduleMusic', () => {
  it('plays the mood\'s first step, voice by voice', () => {
    const { ctx, notes } = stubAudio();
    setMood('duel');
    scheduleMusic(ctx);
    const first = TRACKS.duel.voices.map((v) => v.notes[0]).filter((n): n is number => n !== null).map(midiToHz);
    expect(notes.length).toBeGreaterThan(0);
    const t0 = notes[0].at;
    expect(notes.filter((n) => n.at === t0).map((n) => n.hz)).toEqual(first);
    setMood(null);
  });
  it('a new mood replaces the old one: one track at a time, the old one fades out', () => {
    const { ctx, notes } = stubAudio();
    setMood('duel');
    scheduleMusic(ctx);
    const oldBus = notes[0].bus;
    setMood('calm');
    ctx.currentTime = 0.1;
    scheduleMusic(ctx);
    const after = notes.filter((n) => n.at >= 0.1 && n.bus !== oldBus);
    expect(after.length).toBeGreaterThan(0);
    expect(new Set(after.map((n) => n.bus)).size).toBe(1);
    expect(oldBus.gain.rampedTo).toBe(0);
    const newNotes = notes.length;
    scheduleMusic(ctx);
    expect(notes.slice(newNotes).every((n) => n.bus !== oldBus)).toBe(true);
    setMood(null);
  });
  it('stays silent with Música off', () => {
    const { ctx, notes } = stubAudio();
    setMusicOn(false);
    setMood('calm');
    scheduleMusic(ctx);
    expect(notes).toHaveLength(0);
    setMusicOn(true);
    setMood(null);
  });
});

describe('music mix', () => {
  it('all voices of a track together stay quieter than the quietest sound effect', () => {
    const quietestEffect = Math.min(...Object.values(SOUNDS).flat().map((t) => t.vol));
    for (const track of Object.values(TRACKS)) {
      expect(track.voices.reduce((sum, v) => sum + v.vol, 0)).toBeLessThan(quietestEffect);
    }
  });
});

describe('music on a phone speaker', () => {
  it('every track has a bright voice (square or saw) in the range a phone speaker plays, loud enough to be heard next to the effects', () => {
    for (const [name, track] of Object.entries(TRACKS)) {
      const bright = track.voices.filter((v) => (v.wave === 'square' || v.wave === 'sawtooth') && v.vol >= 0.018 && v.notes.every((n) => n === null || n >= 55));
      expect(bright.length, name).toBeGreaterThan(0);
    }
  });
});
