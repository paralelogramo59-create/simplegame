import { describe, it, expect } from 'vitest';
import { askToRotate, isPortrait } from '../src/orientation';

describe('isPortrait', () => {
  it('is true for a tall screen', () => { expect(isPortrait(390, 844)).toBe(true); });
  it('is false for a wide screen', () => { expect(isPortrait(844, 390)).toBe(false); });
  it('is false for a square screen', () => { expect(isPortrait(500, 500)).toBe(false); });
});

describe('askToRotate', () => {
  const phone = { android: true, iOS: false };
  const iphone = { android: false, iOS: true };
  const laptop = { android: false, iOS: false };
  it('asks a phone or tablet held upright to rotate', () => {
    expect(askToRotate(phone, 390, 844)).toBe(true);
    expect(askToRotate(iphone, 390, 844)).toBe(true);
  });
  it('does not ask once the phone is sideways', () => {
    expect(askToRotate(phone, 844, 390)).toBe(false);
  });
  it('never asks a computer, even a touchscreen one in a tall window', () => {
    expect(askToRotate(laptop, 600, 900)).toBe(false);
  });
});
