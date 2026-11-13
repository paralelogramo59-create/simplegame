import { describe, it, expect } from 'vitest';
import { facesLeft, isMoving } from '../src/facing';

const input = (moveX = 0, moveY = 0, aimX = 0, aimY = 0) => ({ moveX, moveY, aimX, aimY });

describe('facesLeft', () => {
  it('follows the aim when aiming sideways', () => {
    expect(facesLeft(input(1, 0, -1, 0), false)).toBe(true);
    expect(facesLeft(input(-1, 0, 1, 0), true)).toBe(false);
  });
  it('follows the movement when not aiming sideways', () => {
    expect(facesLeft(input(-1, 0), false)).toBe(true);
    expect(facesLeft(input(1, 0, 0, -1), true)).toBe(false);
  });
  it('keeps the previous facing when neither says otherwise', () => {
    expect(facesLeft(input(0, 1), true)).toBe(true);
    expect(facesLeft(input(0.05, 0), false)).toBe(false);
  });
});

describe('isMoving', () => {
  it('is false at rest and inside a tiny push', () => {
    expect(isMoving(input())).toBe(false);
    expect(isMoving(input(0.05, 0.05))).toBe(false);
  });
  it('is true for a real push', () => {
    expect(isMoving(input(0, -0.5))).toBe(true);
  });
});
