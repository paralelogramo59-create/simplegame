import Phaser from 'phaser';
import { artScale } from './art';
import { TEX } from './scenes/BootScene';
import { BULLET_LOOKS, RAMPS, isBulletLook, repaint, rotates, shotFrame, type BulletTheme, type ShotLook } from './shots';

/** The texture of the monsters' bullets (see makeBulletTexture). */
const BULLET_TEX = 'bullets';
/** Empty texels around each picture in it, so a turning dart never picks up its neighbour's edge. */
const CELL_PAD = 2;
const CELL = 28;

/** Purple has always meant "this can hurt you". */
const DANGER_TINT = 0x9b59d0;
/** The outline is the shot's silhouette one world pixel bigger all round (the orb is 7 px). */
const OUTLINE_GROWTH = 1 + 2 / 7;

/**
 * One texture holding every look of a monster's bullet side by side: the glob and the dart as drawn
 * in the atlas, and the glob repainted in each boss colour. Made the first time one is drawn.
 */
function makeBulletTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(BULLET_TEX)) return;
  const stride = CELL + 2 * CELL_PAD;
  const tex = scene.textures.createCanvas(BULLET_TEX, stride * BULLET_LOOKS.length, stride);
  if (!tex) return;
  const ctx = tex.getContext();
  BULLET_LOOKS.forEach((look, i) => {
    // Every boss colour is the glob repainted; the dart and the plain glob are copied as they are.
    const frame = scene.textures.getFrame(TEX.atlas, shotFrame(look === 'dart' ? 'dart' : 'enemy'));
    const x = i * stride + CELL_PAD;
    ctx.drawImage(frame.source.image as CanvasImageSource, frame.cutX, frame.cutY, CELL, CELL, x, CELL_PAD, CELL, CELL);
    if (look in RAMPS) {
      const pixels = ctx.getImageData(x, CELL_PAD, CELL, CELL);
      repaint(pixels.data, RAMPS[look as BulletTheme]);
      ctx.putImageData(pixels, x, CELL_PAD);
    }
    tex.add(shotFrame(look), 0, x, CELL_PAD, CELL, CELL);
  });
  tex.refresh();
}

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
  const bullet = isBulletLook(look);
  if (bullet) makeBulletTexture(scene);
  const texture = bullet ? BULLET_TEX : TEX.atlas;
  const glow = danger
    ? place(scene.add.image(0, 0, texture, shotFrame(look)).setDepth(399).setTint(DANGER_TINT).setTintMode(Phaser.TintModes.FILL))
    : undefined;
  const img = place(scene.add.image(0, 0, texture, shotFrame(look)).setDepth(400));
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
