import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { MenuScene } from './scenes/MenuScene';
import { DuelScene } from './scenes/DuelScene';
import { VIEW_H, VIEW_W } from './view';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  pixelArt: true,
  backgroundColor: '#1b1420',
  scale: {
    parent: 'game',
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: VIEW_W,
    height: VIEW_H,
  },
  scene: [BootScene, MenuScene, GameScene, DuelScene],
});

// Dev-only handle so browser automation can read the simulation. Stripped from production builds.
if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
