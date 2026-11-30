import Phaser from 'phaser';
import { ENEMY_ANIMS, FRAME, HERO_ANIMS, ITEM_FRAME, SHOT_FRAME } from '../frames';

export { FRAME, ITEM_FRAME, SHOT_FRAME };

/** Texture keys. 'atlas' holds every sprite, at 4 texels per world pixel (see art.ts). */
export const TEX = {
  atlas: 'atlas',
} as const;

/** Animation keys, built from the atlas frame names. */
export const ANIM = {
  playerIdle: 'player-idle',
  playerRun: 'player-run',
  rivalIdle: 'rival-idle',
  rivalRun: 'rival-run',
} as const;

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    this.load.atlas(TEX.atlas, 'assets/art/atlas.png', 'assets/art/atlas.json');
  }

  create() {
    this.makeAnim(ANIM.playerIdle, HERO_ANIMS.playerIdle, 8);
    this.makeAnim(ANIM.playerRun, HERO_ANIMS.playerRun, 12);
    this.makeAnim(ANIM.rivalIdle, HERO_ANIMS.rivalIdle, 8);
    this.makeAnim(ANIM.rivalRun, HERO_ANIMS.rivalRun, 12);
    for (const [kind, [prefix, rate]] of Object.entries(ENEMY_ANIMS)) this.makeAnim(kind, prefix, rate);
    this.scene.start('MenuScene');
  }

  private makeAnim(key: string, prefix: string, frameRate: number) {
    this.anims.create({
      key,
      frames: this.anims.generateFrameNames(TEX.atlas, { prefix, start: 0, end: 3 }),
      frameRate,
      repeat: -1,
    });
  }
}
