/**
 * Visual effects that bring enemy & boss animations to life in GameScene:
 * dash afterimages, footstep dust, ambient embers/ooze/runes, teleport smoke,
 * boss stage-roar shockwaves, and themed squash-pop death bursts.
 */
import Phaser from 'phaser';
import { TEX } from './scenes/BootScene';
import { puff } from './fx';

/** Leaves a brief translucent ghost silhouette behind a dashing enemy or boss. */
export function spawnAfterimage(
  scene: Phaser.Scene,
  world: Phaser.GameObjects.Layer,
  sprite: Phaser.GameObjects.Sprite,
  tint: number,
): void {
  const ghost = scene.add.image(sprite.x, sprite.y, TEX.atlas, sprite.frame.name)
    .setOrigin(sprite.originX, sprite.originY)
    .setScale(sprite.scaleX, sprite.scaleY)
    .setFlipX(sprite.flipX)
    .setAngle(sprite.angle)
    .setTint(tint)
    .setAlpha(0.5)
    .setDepth(Math.max(1, sprite.depth - 1));
  world.add(ghost);
  scene.tweens.add({
    targets: ghost,
    alpha: 0,
    scaleX: sprite.scaleX * 0.85,
    scaleY: sprite.scaleY * 0.85,
    duration: 170,
    ease: 'Quad.easeOut',
    onComplete: () => ghost.destroy(),
  });
}

/** A tiny rising spark/ember/rune or dripping ooze droplet around a creature. */
export function spawnAmbientMote(
  scene: Phaser.Scene,
  world: Phaser.GameObjects.Layer,
  x: number,
  y: number,
  color: number,
  rise: boolean,
): void {
  const ox = (Math.random() - 0.5) * 10;
  const dot = scene.add.circle(x + ox, y, rise ? 1.2 : 1.4, color, 0.85).setDepth(445);
  world.add(dot);
  scene.tweens.add({
    targets: dot,
    x: x + ox + (Math.random() - 0.5) * 4,
    y: y + (rise ? -10 - Math.random() * 6 : 4 + Math.random() * 4),
    alpha: 0,
    scale: 0.25,
    duration: rise ? 420 : 320,
    ease: 'Sine.easeOut',
    onComplete: () => dot.destroy(),
  });
}

/** Small warm dust speck kicked up by heavy stomps and scurrying dashes. */
export function spawnFootDust(
  scene: Phaser.Scene,
  world: Phaser.GameObjects.Layer,
  x: number,
  y: number,
): void {
  const ox = (Math.random() - 0.5) * 6;
  const dust = scene.add.circle(x + ox, y, 1.5, 0xd8cfc0, 0.55).setDepth(60);
  world.add(dust);
  scene.tweens.add({
    targets: dust,
    x: x + ox * 1.8,
    y: y - 3,
    alpha: 0,
    scale: 0.3,
    duration: 240,
    ease: 'Quad.easeOut',
    onComplete: () => dust.destroy(),
  });
}

/** Expanding shockwave ring when a boss gathers power for stage 2 or stage 3. */
export function spawnStageWave(
  scene: Phaser.Scene,
  world: Phaser.GameObjects.Layer,
  x: number,
  y: number,
  color: number,
): void {
  const ring = scene.add.circle(x, y, 10).setStrokeStyle(1.4, color, 0.95).setDepth(452);
  world.add(ring);
  scene.tweens.add({
    targets: ring,
    scale: 4.5,
    alpha: 0,
    duration: 440,
    ease: 'Cubic.easeOut',
    onComplete: () => ring.destroy(),
  });
}

/** Smoke bursts at departure and arrival when a shaman or boss teleports. */
export function spawnTeleportBurst(
  scene: Phaser.Scene,
  world: Phaser.GameObjects.Layer,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  color: number,
): void {
  puff(scene, world, fromX, fromY - 6, color, 7, 11);
  puff(scene, world, toX, toY - 6, 0xffffff, 6, 10);
}

/**
 * Juicy animated death pop: brief white squash-stretch pop and spin-vanish of the creature's last
 * frame, backed by a themed particle burst (multi-stage dramatic pop for bosses).
 */
export function spawnEnemyDeath(
  scene: Phaser.Scene,
  world: Phaser.GameObjects.Layer,
  sprite: Phaser.GameObjects.Sprite,
  color: number,
  boss: boolean,
): void {
  const x = sprite.x;
  const y = sprite.y;
  const h = sprite.displayHeight;
  const corpse = scene.add.image(x, y, TEX.atlas, sprite.frame.name)
    .setOrigin(sprite.originX, sprite.originY)
    .setScale(sprite.scaleX, sprite.scaleY)
    .setFlipX(sprite.flipX)
    .setTint(0xffffff)
    .setTintMode(Phaser.TintModes.FILL)
    .setDepth(sprite.depth + 2);
  world.add(corpse);

  if (boss) {
    // Dramatic boss death: rapid violent shudder, swell, then three staggered bursts and dissolve.
    scene.tweens.add({
      targets: corpse,
      x: { from: x - 2, to: x + 2 },
      duration: 45,
      yoyo: true,
      repeat: 7,
    });
    scene.tweens.add({
      targets: corpse,
      scaleX: sprite.scaleX * 1.45,
      scaleY: sprite.scaleY * 1.45,
      alpha: 0,
      duration: 480,
      ease: 'Cubic.easeIn',
      onComplete: () => corpse.destroy(),
    });
    puff(scene, world, x, y - h * 0.5, color, 20, 26);
    scene.time.delayedCall(140, () => {
      if (scene.sys.isActive()) puff(scene, world, x + 6, y - h * 0.6, 0xffe08a, 14, 24);
    });
    scene.time.delayedCall(280, () => {
      if (scene.sys.isActive()) puff(scene, world, x - 6, y - h * 0.4, color, 22, 34);
    });
    return;
  }

  // Normal enemy: snappy elastic squash-pop & quick fade-spin.
  const spin = (sprite.flipX ? -1 : 1) * (18 + Math.random() * 14);
  scene.tweens.add({
    targets: corpse,
    scaleX: sprite.scaleX * 1.38,
    scaleY: sprite.scaleY * 0.42,
    y: y - 3,
    angle: spin,
    alpha: 0,
    duration: 210,
    ease: 'Back.easeIn',
    onComplete: () => corpse.destroy(),
  });
  puff(scene, world, x, y - h / 2, color, 6 + Math.round(h / 4), 9 + h / 3);
}
