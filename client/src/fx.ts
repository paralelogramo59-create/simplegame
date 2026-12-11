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

/** Crisp pixel spark streaks + tiny white flash ring on shot impacts and critical hits. */
export function impactSparks(
  scene: Phaser.Scene,
  layer: Phaser.GameObjects.Layer,
  x: number,
  y: number,
  color = 0xffe394,
  count = 5,
  radius = 9,
): void {
  const flash = scene.add.circle(x, y, 2.2, 0xffffff, 0.9).setDepth(452);
  layer.add(flash);
  scene.tweens.add({
    targets: flash,
    scale: 1.9,
    alpha: 0,
    duration: 110,
    ease: 'Quad.easeOut',
    onComplete: () => flash.destroy(),
  });
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
    const dist = radius * (0.7 + Math.random() * 0.5);
    const spark = scene.add.rectangle(x, y, 3.2, 1.1, i === 0 ? 0xffffff : color, 0.95)
      .setRotation(angle)
      .setDepth(451);
    layer.add(spark);
    scene.tweens.add({
      targets: spark,
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist,
      scaleX: 0.25,
      alpha: 0,
      duration: 170 + Math.random() * 60,
      ease: 'Cubic.easeOut',
      onComplete: () => spark.destroy(),
    });
  }
}

/** Tiny warm muzzle flash when the player fires a shot. */
export function muzzleFlash(
  scene: Phaser.Scene,
  layer: Phaser.GameObjects.Layer,
  x: number,
  y: number,
  color = 0xfff0b8,
): void {
  const dot = scene.add.circle(x, y, 2.6, color, 0.92).setDepth(451);
  layer.add(dot);
  scene.tweens.add({
    targets: dot,
    scale: 0.2,
    alpha: 0,
    duration: 75,
    ease: 'Quad.easeOut',
    onComplete: () => dot.destroy(),
  });
}

/** Crisp expanding shockwave ring for crits, room clears and blasts. */
export function ringPulse(
  scene: Phaser.Scene,
  layer: Phaser.GameObjects.Layer,
  x: number,
  y: number,
  color = 0xffe394,
  startR = 4,
  endScale = 2.6,
  duration = 240,
): void {
  const ring = scene.add.circle(x, y, startR).setStrokeStyle(1.1, color, 0.9).setDepth(452);
  layer.add(ring);
  scene.tweens.add({
    targets: ring,
    scale: endScale,
    alpha: 0,
    duration,
    ease: 'Cubic.easeOut',
    onComplete: () => ring.destroy(),
  });
}
