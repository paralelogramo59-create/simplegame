import Phaser from 'phaser';

/** Frame indexes in Kenney Tiny Dungeon's tilemap_packed.png (12 x 11 grid of 16x16). */
export const FRAME = {
  floor: 48,
  floorVariants: [49],
  wall: 40,
  player: 99,
  chaser: 108,
} as const;

/** The pack has no bullets or hearts, so these small textures are drawn here. */
export const TEX = {
  tiles: 'tiles',
  bullet: 'bullet',
  heartFull: 'heart-full',
  heartHalf: 'heart-half',
  heartEmpty: 'heart-empty',
} as const;

// 7x6 heart. '#' = outline, 'o' = fill.
const HEART = [
  '.##.##.',
  '#oo#oo#',
  '#ooooo#',
  '.#ooo#.',
  '..#o#..',
  '...#...',
];

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    this.load.spritesheet(TEX.tiles, 'assets/tiny-dungeon/tilemap_packed.png', {
      frameWidth: 16,
      frameHeight: 16,
    });
  }

  create() {
    this.makeBullet();
    this.makeHeart(TEX.heartFull, 7);
    this.makeHeart(TEX.heartHalf, 3.5);
    this.makeHeart(TEX.heartEmpty, 0);
    this.scene.start('GameScene');
  }

  private makeBullet() {
    const g = this.make.graphics({}, false);
    g.fillStyle(0x3b1f2b).fillCircle(3, 3, 3);
    g.fillStyle(0xffe08a).fillCircle(3, 3, 2);
    g.fillStyle(0xffffff).fillRect(2, 2, 1, 1);
    g.generateTexture(TEX.bullet, 6, 6);
    g.destroy();
  }

  /** fillCols: how many columns from the left are filled red. */
  private makeHeart(key: string, fillCols: number) {
    const g = this.make.graphics({}, false);
    HEART.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch === '#') g.fillStyle(0x3b1f2b).fillRect(x, y, 1, 1);
        if (ch === 'o') g.fillStyle(x < fillCols ? 0xe8475b : 0x6b5a66).fillRect(x, y, 1, 1);
      });
    });
    g.generateTexture(key, 7, 6);
    g.destroy();
  }
}
