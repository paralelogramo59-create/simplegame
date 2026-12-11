import Phaser from 'phaser';
import { VIEW_W, uiText } from '../view';
import { PAL, css, divider, panel } from './skin';

/**
 * Theatrical floor / boss entrance card: ornate stone banner with brass studs,
 * divider rule, crisp kicker above a bold title. Drops in, holds, then fades cleanly.
 */
export function titleCard(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, y: number, kicker: string, title: string, o: { hold?: number; colour?: number } = {}): Phaser.GameObjects.Container {
  const colour = o.colour ?? PAL.gold;
  const big = scene.add.text(0, 18, title, uiText(52, PAL.text)).setOrigin(0.5);
  const small = scene.add.text(0, -34, kicker.toUpperCase(), { ...uiText(18, css(colour)), strokeThickness: 2 }).setOrigin(0.5);
  const w = Math.max(360, Math.max(big.width, small.width) + 150), h = 122;
  const g = scene.add.graphics();
  panel(g, -w / 2, -h / 2, w, h, { alpha: 0.92, edge: colour, ornate: true });
  divider(g, -w / 2 + 44, -14, w - 88, colour, 0.85);
  const card = scene.add.container(VIEW_W / 2, y - 28, [g, big, small]).setDepth(88).setAlpha(0).setScale(0.92);
  layer.add(card);
  scene.tweens.add({ targets: card, y, alpha: 1, scale: 1, duration: 280, ease: 'Back.Out' });
  scene.tweens.add({ targets: card, alpha: 0, y: y - 18, delay: 280 + (o.hold ?? 1450), duration: 380, ease: 'Sine.In', onComplete: () => card.destroy() });
  return card;
}
