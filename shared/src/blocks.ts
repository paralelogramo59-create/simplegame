import { ROOM_COLS, ROOM_ROWS, TILE } from './constants';
import type { Block, BlockKind, Obstacle } from './types';

/** Rocks, crates and pits stop anyone walking. */
export function blocksWalk(kind: BlockKind): boolean {
  return kind === 'rock' || kind === 'crate' || kind === 'pit';
}

/** Rocks and crates stop shots; shots fly over pits. */
export function blocksShots(kind: BlockKind): boolean {
  return kind === 'rock' || kind === 'crate';
}

/** The tile a block stands on, in world px. */
export function tileRect(b: Block): Obstacle {
  return { x: b.col * TILE, y: b.row * TILE, w: TILE, h: TILE };
}

/** Rectangles that stop walking bodies (the player and ground enemies). */
export function walkObstacles(blocks: Block[]): Obstacle[] {
  return blocks.filter((b) => blocksWalk(b.kind)).map(tileRect);
}

/** True when the point stands on a spikes tile. */
export function onSpikes(blocks: Block[], x: number, y: number): boolean {
  const col = Math.floor(x / TILE), row = Math.floor(y / TILE);
  return blocks.some((b) => b.kind === 'spikes' && b.col === col && b.row === row);
}

/**
 * The centre of the inside tile nearest to (x, y) with no block at all (ties: lower row,
 * then lower column). Where a reward drops when the room centre is taken.
 */
export function freeSpot(blocks: Block[], x: number, y: number): { x: number; y: number } {
  let best: { x: number; y: number } | undefined;
  let bestDist = Infinity;
  for (let row = 1; row < ROOM_ROWS - 1; row++) {
    for (let col = 1; col < ROOM_COLS - 1; col++) {
      if (blocks.some((b) => b.col === col && b.row === row)) continue;
      const cx = col * TILE + TILE / 2, cy = row * TILE + TILE / 2;
      const d = Math.hypot(cx - x, cy - y);
      if (d < bestDist) {
        bestDist = d;
        best = { x: cx, y: cy };
      }
    }
  }
  return best ?? { x, y };
}

/** A shot's damage on a block: a crate loses it and breaks into debris at 0; nothing else changes. */
export function hitBlock(b: Block, damage: number): void {
  if (b.kind !== 'crate') return;
  b.hp = (b.hp ?? 0) - damage;
  if (b.hp > 0) return;
  b.kind = 'debris';
  delete b.hp;
}
