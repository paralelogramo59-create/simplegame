import { describe, it, expect } from 'vitest';
import { beamStyle, boltPoints } from '../src/beams';

describe('boltPoints', () => {
  it('starts and ends at the ends, zigzags and repeats for a seed', () => {
    const pts = boltPoints(10, 20, 70, 20, 7);
    expect(pts.slice(0, 2)).toEqual([10, 20]);
    expect(pts.slice(-2)).toEqual([70, 20]);
    const bends = pts.length / 2 - 2;
    expect(bends).toBeGreaterThanOrEqual(4);
    expect(bends).toBeLessThanOrEqual(6);
    expect(pts.filter((_, i) => i % 2 === 1).some((y) => y !== 20)).toBe(true);
    expect(boltPoints(10, 20, 70, 20, 7)).toEqual(pts);
    expect(boltPoints(10, 20, 70, 20, 8)).not.toEqual(pts);
  });
});

describe('beamStyle', () => {
  it('beamStyle covers every beam kind', () => {
    for (const kind of ['laser', 'raio', 'botijao', 'blast'] as const) {
      const s = beamStyle(kind);
      expect(s.core).toBeGreaterThanOrEqual(0);
      expect(s.glow).toBeGreaterThanOrEqual(0);
    }
    expect(beamStyle('botijao').width).toBeGreaterThan(beamStyle('laser').width);
  });
});
