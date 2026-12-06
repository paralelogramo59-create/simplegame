import { describe, it, expect } from 'vitest';
import { formatTime, readBest, saveIfBest } from '../src/rush';

const fake = (initial?: string) => {
  const data: Record<string, string> = initial === undefined ? {} : { 'simplegame.rushBest7': initial };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } };
};

describe('formatTime', () => {
  it('shows minutes, seconds and tenths of a run counted in ticks (30 per second)', () => {
    expect(formatTime(0)).toBe('0:00.0');
    expect(formatTime(30 * 187 + 12)).toBe('3:07.4');
    expect(formatTime(30 * 59)).toBe('0:59.0');
  });
});

describe('the best boss rush time', () => {
  it('is none until a run is cleared', () => {
    expect(readBest(fake())).toBeNull();
    expect(readBest(null)).toBeNull();
  });
  it('keeps the lower time and says when a run is a new best', () => {
    const s = fake();
    expect(saveIfBest(s, 9000)).toBe(true);
    expect(readBest(s)).toBe(9000);
    expect(saveIfBest(s, 9500)).toBe(false);
    expect(readBest(s)).toBe(9000);
    expect(saveIfBest(s, 8000)).toBe(true);
    expect(readBest(s)).toBe(8000);
  });
  it('ignores junk and survives broken storage', () => {
    expect(readBest(fake('rápido'))).toBeNull();
    expect(readBest(fake('-5'))).toBeNull();
    const bad = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(readBest(bad)).toBeNull();
    expect(() => saveIfBest(bad, 100)).not.toThrow();
    expect(saveIfBest(bad, 100)).toBe(false);
    expect(saveIfBest(null, 100)).toBe(false);
  });
});

describe('the best time per difficulty', () => {
  it('keeps one record for each level, and Normal keeps the old key', () => {
    const s = fake('8000');
    expect(readBest(s, 0)).toBe(8000);
    expect(readBest(s, 1)).toBeNull();
    expect(saveIfBest(s, 9500, 1)).toBe(true);
    expect(saveIfBest(s, 9000, 2)).toBe(true);
    expect(readBest(s, 0)).toBe(8000);
    expect(readBest(s, 1)).toBe(9500);
    expect(readBest(s, 2)).toBe(9000);
  });
});
