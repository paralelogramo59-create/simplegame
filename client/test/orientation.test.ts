import { describe, it, expect } from 'vitest';
import { isPortrait } from '../src/orientation';

describe('isPortrait', () => {
  it('is true for a tall screen', () => { expect(isPortrait(390, 844)).toBe(true); });
  it('is false for a wide screen', () => { expect(isPortrait(844, 390)).toBe(false); });
  it('is false for a square screen', () => { expect(isPortrait(500, 500)).toBe(false); });
});
