import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { MenuScene } from './scenes/MenuScene';
import { DuelScene } from './scenes/DuelScene';
import { VIEW_H, VIEW_W } from './view';
import { unlockAudio } from './sfx';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  pixelArt: true,
  backgroundColor: '#1b1420',
  scale: {
    parent: 'game',
    // EXPAND fills the whole screen: wide phones get more dungeon around the room, not bars.
    mode: Phaser.Scale.EXPAND,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: VIEW_W,
    height: VIEW_H,
  },
  scene: [BootScene, MenuScene, GameScene, DuelScene],
});

// In fullscreen (Android), keep the phone in landscape.
game.scale.on('enterfullscreen', () => game.scale.lockOrientation('landscape'));

// Browsers allow audio only after a gesture; every tap or key press makes sure it is on.
for (const event of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(event, unlockAudio, { passive: true });

// Dev-only handle so browser automation can read the simulation. Stripped from production builds.
if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
