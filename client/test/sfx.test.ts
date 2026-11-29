import { describe, it, expect } from 'vitest';
import { SOUNDS, MIN_GAP_MS, shouldPlay, type SoundName } from '../src/sfx';

describe('SOUNDS', () => {
  it('every sound has at least one audible, short, gentle tone', () => {
    for (const name of Object.keys(SOUNDS) as SoundName[]) {
      const tones = SOUNDS[name];
      expect(tones.length).toBeGreaterThan(0);
      for (const t of tones) {
        expect(t.dur).toBeGreaterThan(0);
        expect(t.dur).toBeLessThanOrEqual(1.2);
        expect(t.vol).toBeGreaterThan(0);
        expect(t.vol).toBeLessThanOrEqual(0.5);
        expect(t.from).toBeGreaterThan(0);
        expect(t.to).toBeGreaterThan(0);
        expect(t.delay ?? 0).toBeGreaterThanOrEqual(0);
      }
    }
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

describe('sounds for the new bosses and abilities', () => {
  it('has a boss enraging, a shield breaking, a slam and a splat', () => {
    for (const name of ['enrage', 'shield', 'slam', 'splat'] as const) {
      expect(SOUNDS[name].length).toBeGreaterThan(0);
    }
  });
});
