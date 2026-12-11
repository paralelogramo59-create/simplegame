/**
 * Draws the build's mechanics where the player can see them: the statuses on monsters (a flame, a
 * drop, a snowflake...), the bodies circling the player, and the words that float up when a reaction
 * or a trigger goes off. All of it is drawn in code at world-pixel scale, over the bodies.
 */
import Phaser from 'phaser';
import { ORBIT_BODY, STATUSES, orbitPoints, type SimEvent, type Status } from '@simplegame/shared';
import { impactSparks, puff, ringPulse } from './fx';
import { play } from './sfx';
import { MAX_ICONS, STATUS_COLOR, STATUS_ICON, calloutFor } from './status';
import { css, shade } from './ui/skin';
import { VIEW_W, ZOOM, uiText } from './view';

type Place = <T extends Phaser.GameObjects.GameObject>(obj: T) => T;

const STATUS_TEX = 'status';
/** One icon is 7 pixels, with a pixel of outline round it. */
const CELL = 9;
const OUTLINE = '#1c1424';

/** One texture holding every status icon side by side; made the first time one is shown. */
function makeStatusTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(STATUS_TEX)) return;
  const tex = scene.textures.createCanvas(STATUS_TEX, CELL * STATUSES.length, CELL);
  if (!tex) return;
  const ctx = tex.getContext();
  STATUSES.forEach((status, i) => {
    const rows = STATUS_ICON[status];
    const solid = (x: number, y: number): boolean => (rows[y]?.[x] ?? '.') !== '.';
    const left = i * CELL + 1;
    ctx.fillStyle = OUTLINE;
    for (let y = -1; y <= rows.length; y++) {
      for (let x = -1; x <= rows[0].length; x++) {
        if (solid(x, y)) continue;
        let near = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) near ||= solid(x + dx, y + dy);
        if (near) ctx.fillRect(left + x, 1 + y, 1, 1);
      }
    }
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      ctx.fillStyle = css(ch === 'b' ? shade(STATUS_COLOR[status], 1.45) : STATUS_COLOR[status]);
      ctx.fillRect(left + x, 1 + y, 1, 1);
    }));
    tex.add(`st_${status}`, 0, i * CELL, 0, CELL, CELL);
  });
  tex.refresh();
}

/** The status icons hanging over each monster. */
export class StatusIcons {
  private icons = new Map<number | string, Phaser.GameObjects.Image[]>();

  constructor(private scene: Phaser.Scene, private place: Place) {
    makeStatusTexture(scene);
  }

  /** Hangs the first few of a body's statuses over its head: `x` is its middle and `top` its head, in world px. */
  show(id: number | string, x: number, top: number, list: readonly Status[], time: number): void {
    const shown = list.slice(0, MAX_ICONS);
    if (shown.length === 0) return this.forget(id);
    let images = this.icons.get(id);
    if (!images) this.icons.set(id, (images = []));
    while (images.length < shown.length) images.push(this.place(this.scene.add.image(0, 0, STATUS_TEX, `st_${shown[images.length]}`).setDepth(460)));
    while (images.length > shown.length) images.pop()!.destroy();
    shown.forEach((status, i) => {
      const bob = Math.sin(time / 240 + i * 1.7 + (typeof id === 'number' ? id : id.length)) * 0.8;
      images![i].setFrame(`st_${status}`).setPosition(Math.round(x + (i - (shown.length - 1) / 2) * (CELL + 1)), Math.round(top - 6 + bob));
    });
  }

  forget(id: number | string): void {
    for (const img of this.icons.get(id) ?? []) img.destroy();
    this.icons.delete(id);
  }

  /** Drops the icons of everything that is gone. */
  keepOnly(live: ReadonlySet<number | string>): void {
    for (const id of [...this.icons.keys()]) if (!live.has(id)) this.forget(id);
  }

  destroy(): void {
    for (const id of [...this.icons.keys()]) this.forget(id);
  }
}

/** Trail steps behind an orbiting body, in ticks. */
const TRAIL_STEP = 2;
const TRAIL = 3;

/** The bodies circling the player: each a small glowing ball with a fading tail, in the colour of the build's first element. */
export class OrbitView {
  private g: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, place: Place, private originX: number) {
    this.g = place(scene.add.graphics().setDepth(455));
  }

  update(tick: number, at: { x: number; y: number }, count: number, color: number): void {
    const g = this.g;
    g.clear();
    if (count <= 0) return;
    for (let k = TRAIL; k >= 1; k--) {
      const r = ORBIT_BODY * (1 - 0.2 * k) - 0.5;
      g.fillStyle(color, 0.3 - 0.07 * k);
      for (const o of orbitPoints(tick - k * TRAIL_STEP, at, count)) g.fillCircle(this.originX + o.x, o.y, r);
    }
    for (const o of orbitPoints(tick, at, count)) {
      const x = this.originX + o.x;
      g.fillStyle(0x1c1424, 0.9).fillCircle(x, o.y, ORBIT_BODY);
      g.fillStyle(color, 1).fillCircle(x, o.y, ORBIT_BODY - 1);
      g.fillStyle(0xffffff, 0.85).fillCircle(x - 1, o.y - 1, 1.2);
    }
  }

  destroy(): void {
    this.g.destroy();
  }
}

/** Closest two close-call rings may come, ms: in a bullet storm every pellet grazes. */
const GRAZE_GAP_MS = 90;
/** Words from one frame at most: a swarm of reactions must not bury the room. */
const MAX_WORDS = 3;

/** What the sim reports as it happens: words for reactions and triggers, dots for a critical hit, a ring for a close call. */
export class Callouts {
  private lastGraze = -GRAZE_GAP_MS;

  constructor(private scene: Phaser.Scene, private world: Phaser.GameObjects.Layer, private ui: Phaser.GameObjects.Layer, private originX: number) {}

  show(events: readonly SimEvent[], streak: number, now: number): void {
    let words = 0;
    for (const ev of events) {
      const wx = this.originX + ev.x;
      if (ev.t === 'crit') {
        impactSparks(this.scene, this.world, wx, ev.y, 0xffe066, 6, 11);
        ringPulse(this.scene, this.world, wx, ev.y, 0xffe066, 3, 2.2, 180);
      } else if (ev.t === 'graze') {
        if (now - this.lastGraze >= GRAZE_GAP_MS) {
          this.lastGraze = now;
          this.ring(wx, ev.y);
        }
      } else if (ev.t === 'warp') {
        ringPulse(this.scene, this.world, wx, ev.y, 0xc880ff, 4, 2.6, 220);
        puff(this.scene, this.world, wx, ev.y, 0xc880ff, 10, 14);
        ringPulse(this.scene, this.world, this.originX + ev.toX, ev.toY, 0xffe27a, 4, 2.8, 240);
        puff(this.scene, this.world, this.originX + ev.toX, ev.toY, 0xffe27a, 12, 16);
        play('warp');
      } else if (ev.t === 'barrel') {
        ringPulse(this.scene, this.world, wx, ev.y, 0xff9a3c, 8, 3.2, 260);
        impactSparks(this.scene, this.world, wx, ev.y, 0xffd24a, 10, 22);
        puff(this.scene, this.world, wx, ev.y, 0xff7a2a, 14, 24);
        this.scene.cameras.main.shake(140, 0.007);
        play('boom');
      } else if (ev.t === 'cracked') {
        impactSparks(this.scene, this.world, wx, ev.y, 0x8fe8ff, 8, 18);
        puff(this.scene, this.world, wx, ev.y, 0x8fe8ff, 10, 16);
        play('coin');
      } else if (ev.t === 'wave') {
        play('wave');
      } else {
        const callout = calloutFor(ev, streak);
        if (!callout || words >= MAX_WORDS) continue;
        words++;
        impactSparks(this.scene, this.world, wx, ev.y, callout.dots, 6, 13);
        this.word(wx * ZOOM + (Math.random() - 0.5) * 20, (ev.y - 14 - words * 5) * ZOOM, callout.text, callout.color, callout.size);
        if (callout.sound) play(callout.sound);
      }
    }
  }

  private word(x: number, y: number, text: string, color: string, size: number): void {
    const label = this.scene.add.text(Phaser.Math.Clamp(x, 110, VIEW_W - 110), y, text, uiText(size, color)).setOrigin(0.5).setDepth(85).setScale(0.6);
    this.ui.add(label);
    this.scene.tweens.add({ targets: label, scale: 1, duration: 140, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: label, y: label.y - 50, alpha: 0, delay: 380, duration: 640, ease: 'Sine.easeIn', onComplete: () => label.destroy() });
  }

  private ring(x: number, y: number): void {
    const ring = this.scene.add.circle(x, y, 6).setStrokeStyle(0.6, 0xffffff, 0.9).setDepth(452);
    this.world.add(ring);
    this.scene.tweens.add({ targets: ring, scale: 1.9, alpha: 0, duration: 240, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
  }
}
