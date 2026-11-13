import Phaser from 'phaser';
import {
  createRoom,
  createStepper,
  step,
  DEFAULT_STATS,
  ROOM_COLS,
  ROOM_ROWS,
  TILE,
  type Input,
  type RoomState,
} from '@simplegame/shared';
import { FRAME, TEX } from './BootScene';
import { readKeyboard, type KeyState } from '../input/keyboard';
import { TouchSticks } from '../input/TouchSticks';
import { isPortrait } from '../orientation';

/** The room is 240 px wide; the canvas is 256. */
export const ROOM_OFFSET_X = 8;

export class GameScene extends Phaser.Scene {
  state!: RoomState;
  private stepper!: (deltaMs: number) => number;
  private keys!: KeyState;
  private sprites = new Map<number, Phaser.GameObjects.Image>();
  private playerSprite!: Phaser.GameObjects.Image;
  private touch!: TouchSticks;
  private rotateNotice!: Phaser.GameObjects.Container;

  constructor() {
    super('GameScene');
  }

  init() {
    this.state = createRoom(Date.now() >>> 0, DEFAULT_STATS);
    this.stepper = createStepper();
    this.sprites = new Map();
  }

  create() {
    this.drawRoom();
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as KeyState;
    this.playerSprite = this.add.image(0, 0, TEX.tiles, FRAME.player).setDepth(2);
    this.touch = new TouchSticks(this);
    this.rotateNotice = this.makeRotateNotice();
    this.sync();
  }

  getInput(): Input {
    return this.touch.active ? this.touch.read() : readKeyboard(this.keys);
  }

  update(_time: number, delta: number) {
    const portrait = isPortrait(window.innerWidth, window.innerHeight);
    this.rotateNotice.setVisible(portrait);
    if (portrait) return;
    const ticks = this.stepper(delta);
    for (let i = 0; i < ticks; i++) step(this.state, this.getInput(), DEFAULT_STATS);
    this.sync();
  }

  private makeRotateNotice() {
    const { width, height } = this.scale;
    const shade = this.add.rectangle(0, 0, width, height, 0x1b1420, 0.92).setOrigin(0);
    const text = this.add.text(width / 2, height / 2, 'Gire o celular', {
      fontFamily: 'monospace',
      fontSize: '16px',
      color: '#ffe08a',
    }).setOrigin(0.5).setResolution(4);
    return this.add.container(0, 0, [shade, text]).setDepth(100).setVisible(false);
  }

  private drawRoom() {
    const rng = new Phaser.Math.RandomDataGenerator([String(this.state.tick)]);
    for (let row = 0; row < ROOM_ROWS; row++) {
      for (let col = 0; col < ROOM_COLS; col++) {
        const edge = row === 0 || col === 0 || row === ROOM_ROWS - 1 || col === ROOM_COLS - 1;
        const frame = edge
          ? FRAME.wall
          : rng.frac() < 0.15 ? rng.pick([...FRAME.floorVariants]) : FRAME.floor;
        this.add.image(ROOM_OFFSET_X + col * TILE, row * TILE, TEX.tiles, frame).setOrigin(0).setDepth(0);
      }
    }
  }

  /** Make the sprites match the simulation: create new ids, move live ones, destroy gone ones. */
  private sync() {
    const s = this.state;
    this.playerSprite.setPosition(ROOM_OFFSET_X + s.player.x, s.player.y);

    const live = new Set<number>();
    for (const e of s.enemies) {
      live.add(e.id);
      this.spriteFor(e.id, TEX.tiles, FRAME.chaser, 1).setPosition(ROOM_OFFSET_X + e.x, e.y);
    }
    for (const b of s.bullets) {
      live.add(b.id);
      this.spriteFor(b.id, TEX.bullet, undefined, 3).setPosition(ROOM_OFFSET_X + b.x, b.y);
    }
    for (const [id, sprite] of this.sprites) {
      if (!live.has(id)) {
        sprite.destroy();
        this.sprites.delete(id);
      }
    }
  }

  private spriteFor(id: number, texture: string, frame: number | undefined, depth: number) {
    let sprite = this.sprites.get(id);
    if (!sprite) {
      sprite = this.add.image(0, 0, texture, frame).setDepth(depth);
      this.sprites.set(id, sprite);
    }
    return sprite;
  }
}
