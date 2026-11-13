import { describe, it, expect } from 'vitest';
import { readKeyboard, type KeyState } from '../src/input/keyboard';

const keys = (down: string[]): KeyState => {
  const k = (name: string) => ({ isDown: down.includes(name) });
  return {
    W: k('W'), A: k('A'), S: k('S'), D: k('D'),
    UP: k('UP'), DOWN: k('DOWN'), LEFT: k('LEFT'), RIGHT: k('RIGHT'),
  };
};

describe('readKeyboard', () => {
  it('is all zero with no keys down', () => {
    expect(readKeyboard(keys([]))).toEqual({ moveX: 0, moveY: 0, aimX: 0, aimY: 0 });
  });
  it('maps WASD to movement', () => {
    expect(readKeyboard(keys(['D', 'W']))).toMatchObject({ moveX: 1, moveY: -1 });
    expect(readKeyboard(keys(['A', 'S']))).toMatchObject({ moveX: -1, moveY: 1 });
  });
  it('maps arrows to aim', () => {
    expect(readKeyboard(keys(['LEFT', 'DOWN']))).toMatchObject({ aimX: -1, aimY: 1, moveX: 0, moveY: 0 });
  });
  it('cancels opposite keys', () => {
    expect(readKeyboard(keys(['A', 'D', 'UP', 'DOWN']))).toEqual({ moveX: 0, moveY: 0, aimX: 0, aimY: 0 });
  });
});
