import type { Input } from '@simplegame/shared';

const THRESHOLD = 0.1;

/** Aiming sideways decides the facing; otherwise moving sideways; otherwise keep it. */
export function facesLeft(input: Input, previous: boolean): boolean {
  if (input.aimX < -THRESHOLD) return true;
  if (input.aimX > THRESHOLD) return false;
  if (input.moveX < -THRESHOLD) return true;
  if (input.moveX > THRESHOLD) return false;
  return previous;
}

export function isMoving(input: Input): boolean {
  return Math.hypot(input.moveX, input.moveY) > THRESHOLD;
}
