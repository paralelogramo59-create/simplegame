import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { MenuScene } from './scenes/MenuScene';
import { DuelScene } from './scenes/DuelScene';
import { SoloScene } from './scenes/SoloScene';
import { VIEW_H, VIEW_W } from './view';
import { unlockAudio } from './sfx';
import { startMusic } from './music';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  pixelArt: true,
  // Sound effects are synthesized in sfx.ts; Phaser's own audio system is not used.
  audio: { noAudio: true },
  backgroundColor: '#1b1420',
  scale: {
    parent: 'game',
    // EXPAND fills the whole screen: wide phones get more dungeon around the room, not bars.
    mode: Phaser.Scale.EXPAND,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: VIEW_W,
    height: VIEW_H,
  },
  scene: [BootScene, MenuScene, GameScene, DuelScene, SoloScene],
});

// In fullscreen (Android), keep the phone in landscape.
game.scale.on('enterfullscreen', () => {
  const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  orientation?.lock?.('landscape').catch(() => { /* not supported here */ });
});

// Browsers allow audio only after a gesture; every tap or key press makes sure it is on.
for (const event of ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown']) window.addEventListener(event, unlockAudio, { passive: true });
startMusic();

// Dev-only handle so browser automation can read the simulation. Stripped from production builds.
if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
