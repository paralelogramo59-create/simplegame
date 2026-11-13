import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { connect } from './net';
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
  scene: [BootScene, GameScene],
});

// The connection lives at game level so it survives scene restarts. GameScene reads 'net'.
game.registry.set('net', 'Conectando...');
void connect(
  (n) => game.registry.set('net', `Online: ${n}/2`),
  () => game.registry.set('net', 'Servidor offline'),
);

// Dev-only handle so browser automation can read the simulation. Stripped from production builds.
if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
