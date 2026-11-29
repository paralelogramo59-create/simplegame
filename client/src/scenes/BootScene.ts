import Phaser from 'phaser';
import type { EnemyKind, ItemId } from '@simplegame/shared';

/** Texture keys. 'atlas' is 0x72 DungeonTileset II; 'bullet' is drawn here (the pack has none). */
export const TEX = {
  atlas: 'atlas',
  bullet: 'bullet',
  enemyBullet: 'enemy-bullet',
} as const;

/** Animation keys, built from the atlas frame names. */
export const ANIM = {
  playerIdle: 'player-idle',
  playerRun: 'player-run',
  rivalIdle: 'rival-idle',
  rivalRun: 'rival-run',
} as const;

/** One looping animation per enemy kind, keyed by the kind itself. */
const ENEMY_ANIMS: Record<EnemyKind, [prefix: string, frameRate: number]> = {
  chaser: ['swampy_anim_f', 8],
  bat: ['imp_run_anim_f', 12],
  shooter: ['necromancer_anim_f', 6],
  charger: ['goblin_run_anim_f', 10],
  skeleton: ['skelet_run_anim_f', 8],
  tinyZombie: ['tiny_zombie_run_anim_f', 12],
  orc: ['masked_orc_run_anim_f', 8],
  pumpkin: ['pumpkin_dude_run_anim_f', 8],
  demon: ['big_demon_run_anim_f', 8],
  ogre: ['ogre_run_anim_f', 8],
  bigZombie: ['big_zombie_run_anim_f', 8],
};

export const ITEM_FRAME: Record<ItemId, string> = {
  cafe: 'flask_yellow',
  bota: 'flask_blue',
  luneta: 'weapon_bow',
  pimenta: 'flask_red',
  coracao: 'flask_big_red',
  estilingue: 'weapon_throwing_axe',
  trevo: 'flask_green',
  agulha: 'weapon_knife',
  bigorna: 'weapon_hammer',
  lupa: 'weapon_red_magic_staff',
  ricochete: 'weapon_spear',
  teleguiado: 'weapon_green_magic_staff',
  escudo: 'flask_big_yellow',
  vampiro: 'weapon_red_gem_sword',
  martelo: 'weapon_big_hammer',
  arco: 'weapon_arrow',
  pocaoAzul: 'flask_big_blue',
  pocaoVerde: 'flask_big_green',
};

export const FRAME = {
  playerHit: 'elf_f_hit_anim_f0',
  rivalHit: 'knight_m_hit_anim_f0',
  heartFull: 'ui_heart_full',
  heartHalf: 'ui_heart_half',
  heartEmpty: 'ui_heart_empty',
  exit: 'floor_ladder',
  doorClosed: 'doors_leaf_closed',
} as const;

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    this.load.atlas(TEX.atlas, 'assets/0x72/dungeon.png', 'assets/0x72/dungeon.json');
  }

  create() {
    this.makeOrb(TEX.bullet, 0xff9f43, 0xffe08a);
    this.makeOrb(TEX.enemyBullet, 0x9b59d0, 0xe0b0ff);
    this.makeAnim(ANIM.playerIdle, 'elf_f_idle_anim_f', 8);
    this.makeAnim(ANIM.playerRun, 'elf_f_run_anim_f', 12);
    this.makeAnim(ANIM.rivalIdle, 'knight_m_idle_anim_f', 8);
    this.makeAnim(ANIM.rivalRun, 'knight_m_run_anim_f', 12);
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

  /** A 7x7 magic orb: dark outline, coloured body, light core, white glint. */
  private makeOrb(key: string, body: number, core: number) {
    const g = this.make.graphics({}, false);
    g.fillStyle(0x3b1f2b).fillCircle(3.5, 3.5, 3.5);
    g.fillStyle(body).fillCircle(3.5, 3.5, 2.5);
    g.fillStyle(core).fillCircle(3.5, 3.5, 1.5);
    g.fillStyle(0xffffff).fillRect(2, 2, 1, 1);
    g.generateTexture(key, 7, 7);
    g.destroy();
  }
}
