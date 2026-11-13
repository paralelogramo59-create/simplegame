import { TICK_RATE } from './constants';

export const MAX_STEPS_PER_FRAME = 5;
const TICK_MS = 1000 / TICK_RATE;

/**
 * Returns a function that takes the frame's elapsed ms and answers how many
 * fixed ticks to run now. A frame that is owed more than MAX_STEPS_PER_FRAME
 * (a hidden tab coming back) runs the cap and forgets the rest.
 */
export function createStepper(): (deltaMs: number) => number {
  let acc = 0;
  return (deltaMs) => {
    if (!(deltaMs > 0)) return 0;
    acc += deltaMs;
    const due = Math.floor(acc / TICK_MS);
    if (due > MAX_STEPS_PER_FRAME) {
      acc = 0;
      return MAX_STEPS_PER_FRAME;
    }
    acc -= due * TICK_MS;
    return due;
  };
}
