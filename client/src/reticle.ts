import Phaser from 'phaser';
import { aimEnd, blocksShots, tileRect, type Block, type Obstacle, type Stats } from '@simplegame/shared';

/** The sights: a faint line from the player and a ring where the shot will stop (reach, rock or wall). */
export interface Reticle {
  g: Phaser.GameObjects.Graphics;
}

export function makeReticle(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer): Reticle {
  const g = scene.add.graphics().setDepth(400).setVisible(false);
  layer.add(g);
  return { g };
}

/** What stops a shot in a floor room: its rocks and crates. */
export function shotBlockers(blocks: Block[]): Obstacle[] {
  return blocks.filter((b) => blocksShots(b.kind)).map(tileRect);
}

const DOT = 5;

/**
 * Draws the sights for this tick (offsetX is the room's left edge in world px), or hides
 * them when there is no aim or no one to aim.
 */
export function placeReticle(
  r: Reticle, from: { x: number; y: number } | null, aimX: number, aimY: number,
  stats: Pick<Stats, 'range' | 'shot'>, blockers: Obstacle[], offsetX: number,
): void {
  const end = from ? aimEnd(from, aimX, aimY, stats, blockers) : null;
  if (!from || !end) {
    r.g.setVisible(false);
    return;
  }
  const g = r.g.clear().setVisible(true);
  const x1 = offsetX + from.x, x2 = offsetX + end.x;
  const dx = x2 - x1, dy = end.y - from.y, len = Math.hypot(dx, dy);
  g.fillStyle(0xffffff, 0.35);
  for (let d = 8; d < len - 3; d += DOT) g.fillRect(x1 + (dx / len) * d - 0.5, from.y + (dy / len) * d - 0.5, 1, 1);
  g.lineStyle(1, 0xffffff, 0.8).strokeCircle(x2, end.y, 2.5);
  g.lineStyle(1, 0xffffff, 0.8).lineBetween(x2 - 4, end.y, x2 - 1.5, end.y).lineBetween(x2 + 1.5, end.y, x2 + 4, end.y);
  g.lineBetween(x2, end.y - 4, x2, end.y - 1.5).lineBetween(x2, end.y + 1.5, x2, end.y + 4);
}
