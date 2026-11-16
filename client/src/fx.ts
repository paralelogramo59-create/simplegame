import Phaser from 'phaser';

/** A small burst of dots flying out and fading: an enemy popping, a duelist going down. */
export function puff(
  scene: Phaser.Scene,
  layer: Phaser.GameObjects.Layer,
  x: number,
  y: number,
  color = 0xffffff,
  count = 7,
  radius = 11,
): void {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
    const dot = scene.add.circle(x, y, 1.6, color, 0.95).setDepth(450);
    layer.add(dot);
    scene.tweens.add({
      targets: dot,
      x: x + Math.cos(angle) * radius,
      y: y + Math.sin(angle) * radius,
      alpha: 0,
      scale: 0.3,
      duration: 280,
      ease: 'Cubic.easeOut',
      onComplete: () => dot.destroy(),
    });
  }
}
