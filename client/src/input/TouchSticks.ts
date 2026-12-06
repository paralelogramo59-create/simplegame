import Phaser from 'phaser';
import { stickVector } from './stick';
import { VIEW_W, ZOOM } from '../view';
import { settings } from '../settings';

/** In canvas pixels (the UI layer is not zoomed). */
export const STICK_RADIUS = 24 * ZOOM;
const KNOB_RADIUS = 8 * ZOOM;

/** The sticks' radius under the player's size option. */
const radius = () => STICK_RADIUS * settings().stick;

interface Stick {
  touchId: number | null;
  originX: number;
  originY: number;
  x: number;
  y: number;
  base: Phaser.GameObjects.Arc;
  knob: Phaser.GameObjects.Arc;
}

/**
 * Two floating sticks. A touch that starts on the left half of the screen
 * becomes the move stick at that point; on the right half, the aim stick.
 * Each stick follows its own touch until that touch ends.
 *
 * Reads raw DOM touch events on window instead of Phaser pointers, so a stick keeps
 * following its thumb anywhere on the page, including off the canvas.
 */
export class TouchSticks {
  private move: Stick;
  private aim: Stick;

  /** `cam` is the camera that shows `layer`; sticks are placed in its coordinates. */
  constructor(private scene: Phaser.Scene, private layer: Phaser.GameObjects.Layer, private cam: Phaser.Cameras.Scene2D.Camera) {
    this.move = this.makeStick();
    this.aim = this.makeStick();
    const opts = { passive: true };
    window.addEventListener('touchstart', this.onStart, opts);
    window.addEventListener('touchmove', this.onMove, opts);
    window.addEventListener('touchend', this.onEnd, opts);
    window.addEventListener('touchcancel', this.onEnd, opts);
    scene.events.once('shutdown', () => {
      window.removeEventListener('touchstart', this.onStart);
      window.removeEventListener('touchmove', this.onMove);
      window.removeEventListener('touchend', this.onEnd);
      window.removeEventListener('touchcancel', this.onEnd);
    });
  }

  get active(): boolean {
    return this.move.touchId !== null || this.aim.touchId !== null;
  }

  read() {
    return { moveX: this.move.x, moveY: this.move.y, aimX: this.aim.x, aimY: this.aim.y };
  }

  private makeStick(): Stick {
    const base = this.scene.add.circle(0, 0, radius(), 0xffffff, 0.15)
      .setStrokeStyle(ZOOM, 0xffffff, 0.4).setDepth(20).setVisible(false);
    const knob = this.scene.add.circle(0, 0, KNOB_RADIUS * settings().stick, 0xffffff, 0.45)
      .setDepth(21).setVisible(false);
    this.layer.add([base, knob]);
    return { touchId: null, originX: 0, originY: 0, x: 0, y: 0, base, knob };
  }

  /** Page coordinates to the UI layer's coordinates; valid anywhere on the screen. */
  private toGame(t: Touch) {
    return {
      x: this.scene.scale.transformX(t.pageX) + this.cam.scrollX,
      y: this.scene.scale.transformY(t.pageY) + this.cam.scrollY,
    };
  }

  private onStart = (event: TouchEvent) => {
    for (const t of Array.from(event.changedTouches)) {
      const p = this.toGame(t);
      const stick = p.x < VIEW_W / 2 ? this.move : this.aim;
      if (stick.touchId !== null) continue;
      stick.touchId = t.identifier;
      stick.originX = p.x;
      stick.originY = p.y;
      stick.base.setPosition(p.x, p.y).setVisible(true);
      this.update(stick, p);
    }
  };

  private onMove = (event: TouchEvent) => {
    for (const t of Array.from(event.changedTouches)) {
      for (const stick of [this.move, this.aim]) {
        if (stick.touchId === t.identifier) this.update(stick, this.toGame(t));
      }
    }
  };

  private onEnd = (event: TouchEvent) => {
    for (const t of Array.from(event.changedTouches)) {
      for (const stick of [this.move, this.aim]) {
        if (stick.touchId !== t.identifier) continue;
        stick.touchId = null;
        stick.x = 0;
        stick.y = 0;
        stick.base.setVisible(false);
        stick.knob.setVisible(false);
      }
    }
  };

  private update(stick: Stick, p: { x: number; y: number }) {
    const v = stickVector(stick.originX, stick.originY, p.x, p.y, radius());
    stick.x = v.x;
    stick.y = v.y;
    stick.knob
      .setPosition(stick.originX + v.x * radius(), stick.originY + v.y * radius())
      .setVisible(true);
  }
}
