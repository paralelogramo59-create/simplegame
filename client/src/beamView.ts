import Phaser from 'phaser';
import { BLAST_TICKS, CHARGE_TICKS, GAS_TICKS, LASER_TICKS, RAIO_TICKS, TICK_RATE } from '@simplegame/shared';
import { beamStyle, boltPoints, type BeamKind } from './beams';
import { impactSparks, puff, ringPulse } from './fx';
import { play } from './sfx';

const LIFE: Record<BeamKind, number> = { laser: LASER_TICKS, raio: RAIO_TICKS, botijao: GAS_TICKS, blast: BLAST_TICKS };

/** A beam as the simulations and the online state carry it. */
export interface BeamLike {
  kind: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
}

/**
 * Draws a beam once, as it appears, and fades it out over its life: a laser line, a
 * zigzag bolt (shaped by `seed`, the beam's id), the thick gas flame, or a blast ring with
 * a burst and a small shake. `offsetX` is the room's left edge in world px.
 */
export function showBeam(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, b: BeamLike, offsetX: number, seed: number): void {
  const kind = b.kind as BeamKind;
  const style = beamStyle(kind);
  const g = scene.add.graphics().setDepth(420);
  layer.add(g);
  const x1 = offsetX + b.x1, x2 = offsetX + b.x2;
  if (kind === 'blast') {
    const r = b.width / 2;
    g.fillStyle(style.glow, 0.28).fillCircle(x1, b.y1, r).lineStyle(style.width, style.core, 0.95).strokeCircle(x1, b.y1, r);
    ringPulse(scene, layer, x1, b.y1, style.core, r * 0.45, 2.3, 220);
    impactSparks(scene, layer, x1, b.y1, style.glow, 8, r + 5);
    puff(scene, layer, x1, b.y1, style.glow, 8, r + 3);
    scene.cameras.main.shake(80, 0.004);
    play('boom');
  } else {
    const pts = kind === 'raio' ? boltPoints(x1, b.y1, x2, b.y2, seed) : [x1, b.y1, x2, b.y2];
    const stroke = (width: number, colour: number, alpha: number) => {
      g.lineStyle(width, colour, alpha).beginPath().moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
      g.strokePath();
    };
    stroke(style.width + 2.5, style.glow, 0.48);
    stroke(style.width, style.core, 1);
    impactSparks(scene, layer, x2, b.y2, style.glow, 4, 8);
    play(kind === 'botijao' ? 'flame' : 'zap');
  }
  scene.tweens.add({ targets: g, alpha: 0, duration: ((LIFE[kind] ?? LASER_TICKS) * 1000) / TICK_RATE, onComplete: () => g.destroy() });
}

/** The gas charge on a fighter: a glow that grows while the aim is held. */
export function makeChargeGlow(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer): Phaser.GameObjects.Arc {
  const glow = scene.add.circle(0, 0, 4).setFillStyle(0xff8a2a, 0.3).setStrokeStyle(1, 0xffd060, 0.9).setDepth(451).setVisible(false);
  layer.add(glow);
  return glow;
}

/**
 * Places the charge glow (world px); it pulses once full. Returns the charge it showed, so
 * the caller can play a sound the moment it fills up.
 */
export function placeChargeGlow(glow: Phaser.GameObjects.Arc, x: number, y: number, charge: number, time: number, last: number): number {
  const k = Math.min(1, charge / CHARGE_TICKS);
  glow.setVisible(charge > 0).setPosition(x, y).setRadius(3 + 6 * k)
    .setAlpha(k >= 1 ? 0.6 + 0.4 * Math.abs(Math.sin(time / 80)) : 0.3 + 0.5 * k);
  if (charge >= CHARGE_TICKS && last < CHARGE_TICKS) play('charged');
  return charge;
}
