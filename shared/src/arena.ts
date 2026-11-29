import { TILE } from './constants';
import type { Obstacle } from './types';

const block = (col: number, row: number, cols = 1, rows = 1): Obstacle =>
  ({ x: col * TILE, y: row * TILE, w: cols * TILE, h: rows * TILE });

/**
 * Duel arenas (15×9 tiles). Each is mirror-symmetric left to right so neither spawn is
 * favoured, and keeps both spawns clear.
 */
export const ARENAS: Obstacle[][] = [
  [],
  [block(4, 2), block(10, 2), block(4, 6), block(10, 6)],
  [block(5, 3, 1, 2), block(9, 3, 1, 2), block(7, 4)],
];

/** The arena a round is fought on, from that round's seed (the same on both phones and the server). */
export function arenaFor(seed: number): Obstacle[] {
  return ARENAS[(seed >>> 0) % ARENAS.length];
}
