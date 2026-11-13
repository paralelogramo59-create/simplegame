import Phaser from 'phaser';
import { stickVector } from './stick';

export const STICK_RADIUS = 24;
const KNOB_RADIUS = 8;

interface Stick {
  pointerId: number | null;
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
 * Each stick follows its own pointer until that pointer is released.
 */
export class TouchSticks {
  private move: Stick;
  private aim: Stick;

  constructor(private scene: Phaser.Scene) {
    // Two touches need the mouse pointer plus two touch pointers. Pointers are global,
    // so only add once even though the scene restarts.
    if (scene.input.manager.pointersTotal < 3) scene.input.addPointer(1);
    this.move = this.makeStick();
    this.aim = this.makeStick();
    scene.input.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    scene.input.on('pointerupoutside', this.onUp, this);
  }

  get active(): boolean {
    return this.move.pointerId !== null || this.aim.pointerId !== null;
  }

  read() {
    return { moveX: this.move.x, moveY: this.move.y, aimX: this.aim.x, aimY: this.aim.y };
  }

  private makeStick(): Stick {
    const base = this.scene.add.circle(0, 0, STICK_RADIUS, 0xffffff, 0.15)
      .setStrokeStyle(1, 0xffffff, 0.4).setDepth(20).setScrollFactor(0).setVisible(false);
    const knob = this.scene.add.circle(0, 0, KNOB_RADIUS, 0xffffff, 0.45)
      .setDepth(21).setScrollFactor(0).setVisible(false);
    return { pointerId: null, originX: 0, originY: 0, x: 0, y: 0, base, knob };
  }

  private onDown(pointer: Phaser.Input.Pointer) {
    const stick = pointer.x < this.scene.scale.width / 2 ? this.move : this.aim;
    if (stick.pointerId !== null) return;
    stick.pointerId = pointer.id;
    stick.originX = pointer.x;
    stick.originY = pointer.y;
    stick.base.setPosition(pointer.x, pointer.y).setVisible(true);
    this.update(stick, pointer);
  }

  private onMove(pointer: Phaser.Input.Pointer) {
    for (const stick of [this.move, this.aim]) {
      if (stick.pointerId === pointer.id) this.update(stick, pointer);
    }
  }

  private onUp(pointer: Phaser.Input.Pointer) {
    for (const stick of [this.move, this.aim]) {
      if (stick.pointerId !== pointer.id) continue;
      stick.pointerId = null;
      stick.x = 0;
      stick.y = 0;
      stick.base.setVisible(false);
      stick.knob.setVisible(false);
    }
  }

  private update(stick: Stick, pointer: Phaser.Input.Pointer) {
    const v = stickVector(stick.originX, stick.originY, pointer.x, pointer.y, STICK_RADIUS);
    stick.x = v.x;
    stick.y = v.y;
    stick.knob
      .setPosition(stick.originX + v.x * STICK_RADIUS, stick.originY + v.y * STICK_RADIUS)
      .setVisible(true);
  }
}
