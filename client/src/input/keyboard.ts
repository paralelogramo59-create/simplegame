import type { Input } from '@simplegame/shared';

export type KeyState = Record<'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT', { isDown: boolean }>;

const axis = (neg: { isDown: boolean }, pos: { isDown: boolean }) => (pos.isDown ? 1 : 0) - (neg.isDown ? 1 : 0);

/** WASD moves, arrow keys aim. Each axis is -1, 0 or 1. */
export function readKeyboard(k: KeyState): Input {
  return {
    moveX: axis(k.A, k.D),
    moveY: axis(k.W, k.S),
    aimX: axis(k.LEFT, k.RIGHT),
    aimY: axis(k.UP, k.DOWN),
  };
}
