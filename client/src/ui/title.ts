import Phaser from 'phaser';
import { VIEW_W, uiText } from '../view';
import { PAL, css, panel } from './skin';

/**
 * A card that drops in, holds and fades: a small kicker line over a big title ("FASE 1" over "Porão",
 * "CHEFE" over its name). `y` is the card's centre in UI pixels.
 */
export function titleCard(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, y: number, kicker: string, title: string, o: { hold?: number; colour?: number } = {}): Phaser.GameObjects.Container {
  const colour = o.colour ?? PAL.gold;
  const big = scene.add.text(0, 14, title, uiText(58, PAL.text)).setOrigin(0.5);
  const small = scene.add.text(0, -34, kicker.toUpperCase(), { ...uiText(20, css(colour)), strokeThickness: 0 }).setOrigin(0.5);
  const w = Math.max(big.width, small.width) + 150, h = 118;
  const g = scene.add.graphics();
  panel(g, -w / 2, -h / 2, w, h, { alpha: 0.86, edge: colour });
  g.fillStyle(colour, 1).fillRect(-w / 2 + 20, -h / 2 + 10, 40, 4).fillRect(w / 2 - 60, -h / 2 + 10, 40, 4);
  const card = scene.add.container(VIEW_W / 2, y - 40, [g, big, small]).setDepth(88).setAlpha(0);
  layer.add(card);
  scene.tweens.add({ targets: card, y, alpha: 1, duration: 320, ease: 'Back.Out' });
  scene.tweens.add({ targets: card, alpha: 0, y: y - 24, delay: 320 + (o.hold ?? 1500), duration: 420, ease: 'Sine.In', onComplete: () => card.destroy() });
  return card;
}
