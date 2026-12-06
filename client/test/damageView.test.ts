import { describe, it, expect } from 'vitest';
import { bossBarFill, damageLabel } from '../src/damageView';

describe('damage numbers and the boss bar', () => {
  it('shows whole damage plain and fractions with a decimal comma', () => {
    expect(damageLabel(1)).toBe('1');
    expect(damageLabel(3.0000001)).toBe('3');
    expect(damageLabel(0.5)).toBe('0,5');
    expect(damageLabel(1.3)).toBe('1,3');
  });
  it('the bar fills by health over max, never outside 0 to 1', () => {
    expect(bossBarFill(50, 100)).toBe(0.5);
    expect(bossBarFill(-3, 100)).toBe(0);
    expect(bossBarFill(150, 100)).toBe(1);
    expect(bossBarFill(10, 0)).toBe(0);
    expect(bossBarFill(NaN, 100)).toBe(0);
  });
});
