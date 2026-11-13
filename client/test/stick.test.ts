import { describe, it, expect } from 'vitest';
import { stickVector } from '../src/input/stick';

describe('stickVector', () => {
  it('is zero at the origin', () => {
    expect(stickVector(50, 50, 50, 50, 24)).toEqual({ x: 0, y: 0 });
  });
  it('is zero inside the dead zone', () => {
    expect(stickVector(50, 50, 53, 50, 24)).toEqual({ x: 0, y: 0 });
  });
  it('is proportional inside the radius', () => {
    const v = stickVector(50, 50, 62, 50, 24);
    expect(v.x).toBeCloseTo(0.5, 5);
    expect(v.y).toBe(0);
  });
  it('is clamped to length 1 outside the radius', () => {
    const v = stickVector(50, 50, 350, 450, 24);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1, 5);
    expect(v.x).toBeCloseTo(0.6, 5);
    expect(v.y).toBeCloseTo(0.8, 5);
  });
});
