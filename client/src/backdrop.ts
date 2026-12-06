import Phaser from 'phaser';
import { TEX } from './scenes/BootScene';
import { artScale } from './art';
import { backdropTiles } from './view';
import { themed } from './phase';
import type { Phase } from '@simplegame/shared';

const DECOR: [frame: string, chance: number][] = [
  ['wall_hole_1', 0.04],
  ['wall_hole_2', 0.04],
  ['wall_banner_red', 0.015],
  ['wall_banner_green', 0.015],
];

/**
 * Dimmed dungeon wall all around the room, so the parts of a wide (or tall) screen
 * outside the room read as dungeon instead of empty bars.
 */
export function drawBackdrop(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, phase: Phase = 1): Phaser.GameObjects.Image[] {
  const drawn: Phaser.GameObjects.Image[] = [];
  const rng = new Phaser.Math.RandomDataGenerator(['backdrop']);
  for (const t of backdropTiles()) {
    const roll = rng.frac();
    let acc = 0;
    let frame = 'wall_mid';
    for (const [decor, chance] of DECOR) {
      acc += chance;
      if (roll < acc) { frame = decor; break; }
    }
    const img = scene.add.image(t.x, t.y, TEX.atlas, themed(frame, phase)).setOrigin(0).setScale(artScale()).setDepth(-1).setTint(0x7a6a78);
    layer.add(img);
    drawn.push(img);
  }
  return drawn;
}
