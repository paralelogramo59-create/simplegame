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
    // Actively request both web fonts before MenuScene draws (capped so offline/mobile never stalls).
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    if (fonts?.load) {
      let started = false;
      const go = () => {
        if (started || !this.sys.isActive()) return;
        started = true;
        this.scene.start('MenuScene');
      };
      void Promise.all([
        fonts.load('600 40px "Pixelify Sans"'),
        fonts.load('700 24px "Chakra Petch"'),
        fonts.load('italic 500 20px "Chakra Petch"'),
      ]).then(go).catch(go);
      this.time.delayedCall(1200, go);
    } else {
      this.scene.start('MenuScene');
    }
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
