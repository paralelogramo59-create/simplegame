import Phaser from 'phaser';

/** Texture keys. 'atlas' is 0x72 DungeonTileset II; 'bullet' is drawn here (the pack has none). */
export const TEX = {
  atlas: 'atlas',
  bullet: 'bullet',
} as const;

/** Animation keys, built from the atlas frame names. */
export const ANIM = {
  playerIdle: 'player-idle',
  playerRun: 'player-run',
  chaser: 'chaser',
} as const;

export const FRAME = {
  playerHit: 'elf_f_hit_anim_f0',
  heartFull: 'ui_heart_full',
  heartHalf: 'ui_heart_half',
  heartEmpty: 'ui_heart_empty',
} as const;

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    this.load.atlas(TEX.atlas, 'assets/0x72/dungeon.png', 'assets/0x72/dungeon.json');
  }

  create() {
    this.makeBullet();
    this.makeAnim(ANIM.playerIdle, 'elf_f_idle_anim_f', 8);
    this.makeAnim(ANIM.playerRun, 'elf_f_run_anim_f', 12);
    this.makeAnim(ANIM.chaser, 'swampy_anim_f', 8);
    this.scene.start('GameScene');
  }

  private makeAnim(key: string, prefix: string, frameRate: number) {
    this.anims.create({
      key,
      frames: this.anims.generateFrameNames(TEX.atlas, { prefix, start: 0, end: 3 }),
      frameRate,
      repeat: -1,
    });
  }

  /** A 7x7 magic orb: dark outline, warm body, white glint. */
  private makeBullet() {
    const g = this.make.graphics({}, false);
    g.fillStyle(0x3b1f2b).fillCircle(3.5, 3.5, 3.5);
    g.fillStyle(0xff9f43).fillCircle(3.5, 3.5, 2.5);
    g.fillStyle(0xffe08a).fillCircle(3.5, 3.5, 1.5);
    g.fillStyle(0xffffff).fillRect(2, 2, 1, 1);
    g.generateTexture(TEX.bullet, 7, 7);
    g.destroy();
  }
}
