import type Phaser from 'phaser';
import { artScale } from './art';
import { TILE, type Obstacle, type Phase } from '@simplegame/shared';
import { themed } from './phase';
import { TEX } from './scenes/BootScene';

/**
 * Draws an arena's pillars as brick blocks: wall tiles, capped by the wall's top edge so
 * they read as raised. `offsetX` is the room's left edge in world px. Returns what it drew.
 */
export function drawPillars(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, obstacles: Obstacle[], offsetX: number, phase: Phase = 1): Phaser.GameObjects.GameObject[] {
  const drawn: Phaser.GameObjects.GameObject[] = [];
  for (const o of obstacles) {
    for (let y = o.y; y < o.y + o.h; y += TILE) {
      for (let x = o.x; x < o.x + o.w; x += TILE) {
        drawn.push(scene.add.image(offsetX + x, y, TEX.atlas, themed('wall_mid', phase)).setOrigin(0).setScale(artScale()).setDepth(100 + y + TILE));
        if (y === o.y) drawn.push(scene.add.image(offsetX + x, y - TILE / 2, TEX.atlas, themed('wall_top_mid', phase)).setOrigin(0).setScale(artScale()).setDepth(100 + y + TILE));
      }
    }
  }
  layer.add(drawn);
  return drawn;
}
