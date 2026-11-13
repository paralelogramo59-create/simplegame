import { describe, it, expect } from 'vitest';
import { createStepper } from '../src/index';

describe('stepper', () => {
  it('runs one tick per 33.34 ms', () => {
    const s = createStepper();
    expect(s(33.34)).toBe(1);
  });
  it('carries the remainder to the next frame', () => {
    const s = createStepper();
    expect(s(16.7)).toBe(0);
    expect(s(16.7)).toBe(1);
  });
  it('runs several ticks for a slow frame', () => {
    const s = createStepper();
    expect(s(100.1)).toBe(3);
  });
  it('caps a huge delta at 5 ticks and drops the backlog', () => {
    const s = createStepper();
    expect(s(60000)).toBe(5);
    expect(s(1)).toBe(0);
  });
  it('ignores negative and NaN deltas', () => {
    const s = createStepper();
    expect(s(-50)).toBe(0);
    expect(s(NaN)).toBe(0);
    expect(s(33.34)).toBe(1);
  });
});
