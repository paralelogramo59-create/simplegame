import Phaser from 'phaser';
import { artScale } from './art';
import { TEX } from './scenes/BootScene';
import { rotates, shotFrame, type ShotLook } from './shots';

/** Purple has always meant "this can hurt you". */
const DANGER_TINT = 0x9b59d0;
/** The outline is the shot's silhouette one world pixel bigger all round (the orb is 7 px). */
const OUTLINE_GROWTH = 1 + 2 / 7;

/** A shot on screen: its look and, for a shot that can hurt you, a pulsing purple outline under it. */
export interface ShotView {
  img: Phaser.GameObjects.Image;
  glow?: Phaser.GameObjects.Image;
  look: ShotLook;
  lastX?: number;
  lastY?: number;
}

/** `place` puts each new object in the scene's world layer. */
export function makeShot(scene: Phaser.Scene, look: ShotLook, danger: boolean, place: <T extends Phaser.GameObjects.GameObject>(obj: T) => T): ShotView {
  const glow = danger
    ? place(scene.add.image(0, 0, TEX.atlas, shotFrame(look)).setDepth(399).setTint(DANGER_TINT).setTintMode(Phaser.TintModes.FILL))
    : undefined;
  const img = place(scene.add.image(0, 0, TEX.atlas, shotFrame(look)).setDepth(400));
  return { img, glow, look };
}

/** Moves a shot to (x, y) at `worldScale` times the orb size, facing where it moved if it is a long one. */
export function placeShot(v: ShotView, x: number, y: number, worldScale: number, time: number): void {
  if (rotates(v.look) && v.lastX !== undefined && v.lastY !== undefined && (x !== v.lastX || y !== v.lastY)) {
    v.img.setRotation(Math.atan2(y - v.lastY, x - v.lastX));
  }
  v.lastX = x;
  v.lastY = y;
  v.img.setPosition(x, y).setScale(artScale(worldScale));
  v.glow?.setPosition(x, y).setScale(artScale(worldScale) * OUTLINE_GROWTH).setRotation(v.img.rotation)
    .setAlpha(0.55 + 0.45 * Math.abs(Math.sin(time / 130)));
}

export function destroyShot(v: ShotView): void {
  v.img.destroy();
  v.glow?.destroy();
}
