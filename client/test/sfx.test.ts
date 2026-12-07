import { describe, it, expect } from 'vitest';
import { SOUNDS, MIN_GAP_MS, PITCH_JITTER, pitchFor, renderSound, shouldPlay, type SoundName } from '../src/sfx';

describe('SOUNDS', () => {
  it('every sound has audible, short, gentle tones with sane shaping', () => {
    for (const name of Object.keys(SOUNDS) as SoundName[]) {
      const tones = SOUNDS[name];
      expect(tones.length, name).toBeGreaterThan(0);
      for (const t of tones) {
        expect(t.dur).toBeGreaterThan(0);
        expect(t.dur).toBeLessThanOrEqual(1.2);
        expect(t.vol).toBeGreaterThan(0);
        expect(t.vol).toBeLessThanOrEqual(0.5);
        expect(t.from).toBeGreaterThan(0);
        expect(t.to).toBeGreaterThan(0);
        expect(t.delay ?? 0).toBeGreaterThanOrEqual(0);
        expect(t.attack ?? 0).toBeLessThan(t.dur);
        expect(t.rev ?? 0).toBeLessThanOrEqual(1);
        for (const c of t.cut ?? []) expect(c).toBeGreaterThan(0);
      }
    }
  });
  it('loops its noise, so a long noise layer (a boss falling) never runs out early', () => {
    const sources: any[] = [];
    const param = () => ({ value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
    const node = (extra: object = {}): any => ({ gain: param(), frequency: param(), Q: param(), detune: param(), pan: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect(t: any) { return t; }, disconnect() {}, stop() {}, start() {}, ...extra });
    const ctx: any = {
      sampleRate: 1000, destination: node(),
      createGain: () => node(), createBiquadFilter: () => node(), createWaveShaper: () => node(), createStereoPanner: () => node(),
      createConvolver: () => node(), createDynamicsCompressor: () => node(),
      createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
      createBufferSource: () => { const s = node(); sources.push(s); return s; },
      createOscillator: () => node(),
    };
    renderSound(ctx, ctx.destination, 'bossDie', 0);
    expect(SOUNDS.bossDie.some((t) => t.wave === 'noise' && t.dur > 1)).toBe(true);
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.every((s) => s.loop === true)).toBe(true);
  });
});

describe('pitchFor', () => {
  it('keeps tunes and signals in tune', () => {
    for (const name of ['win', 'lose', 'pickup', 'coin', 'beep', 'go'] as const) {
      expect(pitchFor(name, 0)).toBe(1);
      expect(pitchFor(name, 1)).toBe(1);
    }
  });
  it('moves other sounds a little, either way', () => {
    expect(pitchFor('hit', 0)).toBeCloseTo(1 - PITCH_JITTER, 9);
    expect(pitchFor('hit', 1)).toBeCloseTo(1 + PITCH_JITTER, 9);
    expect(pitchFor('hit', 0.5)).toBeCloseTo(1, 9);
  });
});

describe('renderSound', () => {
  it('starts one source per tone (two for a thickened tone), each at its delay', () => {
    const starts: number[] = [];
    const param = () => ({ value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
    const node = (extra: object = {}): any => ({ gain: param(), frequency: param(), Q: param(), detune: param(), pan: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect(t: any) { return t; }, disconnect() {}, stop() {}, ...extra });
    const ctx: any = {
      sampleRate: 1000, destination: node(),
      createGain: () => node(), createBiquadFilter: () => node(), createWaveShaper: () => node(), createStereoPanner: () => node(),
      createConvolver: () => node(), createDynamicsCompressor: () => node(),
      createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
      createBufferSource: () => node({ start: (t: number) => starts.push(t) }),
      createOscillator: () => node({ start: (t: number) => starts.push(t) }),
    };
    renderSound(ctx, ctx.destination, 'win', 10);
    const win = SOUNDS.win;
    const expected = win.flatMap((t) => [...Array((t.spread ? 2 : 1) + (t.vib ? (t.spread ? 2 : 1) : 0))].map(() => 10 + (t.delay ?? 0)));
    expect(starts.sort()).toEqual(expected.sort());
  });
});

describe('shouldPlay', () => {
  it('plays a sound the first time', () => {
    expect(shouldPlay('shoot', 1000, undefined)).toBe(true);
  });
  it('skips a repeat inside the minimum gap, so a triple shot is one sound', () => {
    expect(shouldPlay('shoot', 1000 + MIN_GAP_MS.shoot! - 1, 1000)).toBe(false);
    expect(shouldPlay('shoot', 1000 + MIN_GAP_MS.shoot!, 1000)).toBe(true);
  });
  it('uses a small default gap for sounds without their own', () => {
    expect(shouldPlay('win', 1000, 990)).toBe(false);
    expect(shouldPlay('win', 1100, 990)).toBe(true);
  });
});
