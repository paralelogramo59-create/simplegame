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
const HEARTS = DEFAULT_STATS.maxHp / 2;
const FLASH_FRAMES = 3;
const RESTART_DELAY_MS = 500;

const textStyle = (size: number, color = '#ffe08a') => ({
  fontFamily: 'monospace',
  fontSize: `${size}px`,
  color,
  stroke: '#1b1420',
  strokeThickness: 2,
});

export class GameScene extends Phaser.Scene {
  state!: RoomState;
  private stepper!: (deltaMs: number) => number;
  private keys!: KeyState;
  private sprites = new Map<number, Phaser.GameObjects.Image>();
  private playerSprite!: Phaser.GameObjects.Image;
  private touch!: TouchSticks;
  private rotateNotice!: Phaser.GameObjects.Container;
  private hearts: Phaser.GameObjects.Image[] = [];
  private netText!: Phaser.GameObjects.Text;
  private enemyHp = new Map<number, number>();
  private flashes = new Map<number, number>();
  private lastPlayerHp = 0;
  private ended = false;

  constructor() {
    super('GameScene');
  }

  init() {
    this.state = createRoom(Date.now() >>> 0, DEFAULT_STATS);
    this.stepper = createStepper();
    this.sprites = new Map();
    this.hearts = [];
    this.enemyHp = new Map();
    this.flashes = new Map();
    this.lastPlayerHp = this.state.player.hp;
    this.ended = false;
  }

  create() {
    this.drawRoom();
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as KeyState;
    this.playerSprite = this.add.image(0, 0, TEX.tiles, FRAME.player).setDepth(2);
    this.touch = new TouchSticks(this);
    this.makeHud();
    this.rotateNotice = this.makeRotateNotice();
    this.sync();
  }

  getInput(): Input {
    return this.touch.active ? this.touch.read() : readKeyboard(this.keys);
  }

  update(_time: number, delta: number) {
    this.netText.setText(String(this.registry.get('net') ?? ''));
    const portrait = isPortrait(window.innerWidth, window.innerHeight);
    this.rotateNotice.setVisible(portrait);
    if (portrait || this.ended) return;
    const ticks = this.stepper(delta);
    for (let i = 0; i < ticks; i++) step(this.state, this.getInput(), DEFAULT_STATS);
    this.sync();
    this.checkEnd();
  }

  private makeHud() {
    for (let i = 0; i < HEARTS; i++) {
      this.hearts.push(this.add.image(ROOM_OFFSET_X + 4 + i * 9, 5, TEX.heartFull).setOrigin(0).setDepth(50));
    }
    this.netText = this.add.text(248, 3, '', textStyle(8)).setOrigin(1, 0).setResolution(4).setDepth(50);
  }

  private makeRotateNotice() {
    const { width, height } = this.scale;
    const shade = this.add.rectangle(0, 0, width, height, 0x1b1420, 0.92).setOrigin(0);
    const text = this.add.text(width / 2, height / 2, 'Gire o celular', textStyle(16)).setOrigin(0.5).setResolution(4);
    return this.add.container(0, 0, [shade, text]).setDepth(100).setVisible(false);
  }

  private checkEnd() {
    const s = this.state;
    if (!s.cleared && s.player.hp > 0) return;
    this.ended = true;
    const { width, height } = this.scale;
    const message = s.player.hp > 0 ? 'Sala limpa!' : 'Você perdeu';
    this.add.rectangle(0, 0, width, height, 0x1b1420, 0.6).setOrigin(0).setDepth(90);
    this.add.text(width / 2, height / 2 - 8, message, textStyle(16)).setOrigin(0.5).setResolution(4).setDepth(91);
    this.add.text(width / 2, height / 2 + 12, 'toque para jogar de novo', textStyle(8, '#ffffff'))
      .setOrigin(0.5).setResolution(4).setDepth(91);
    // Only a new touch or key press restarts, after a short delay: lifting a thumb that was
    // already on a stick when the room ended must not dismiss the screen. 'pointerdownoutside'
    // covers taps on the bars at the screen edges.
    this.time.delayedCall(RESTART_DELAY_MS, () => {
      const restart = () => this.scene.restart();
      this.input.once('pointerdown', restart);
      this.input.once('pointerdownoutside', restart);
      this.input.keyboard!.once('keydown', restart);
    });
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
    const p = s.player;

    if (p.hp < this.lastPlayerHp) this.cameras.main.shake(80, 0.004);
    this.lastPlayerHp = p.hp;
    const blinkOff = p.invuln > 0 && Math.floor(s.tick / 3) % 2 === 1;
    this.playerSprite.setPosition(ROOM_OFFSET_X + p.x, p.y).setAlpha(blinkOff ? 0.25 : 1);
    this.hearts.forEach((heart, i) => {
      const left = p.hp - i * 2;
      heart.setTexture(left >= 2 ? TEX.heartFull : left === 1 ? TEX.heartHalf : TEX.heartEmpty);
    });

    const live = new Set<number>();
    for (const e of s.enemies) {
      live.add(e.id);
      const sprite = this.spriteFor(e.id, TEX.tiles, FRAME.chaser, 1).setPosition(ROOM_OFFSET_X + e.x, e.y);
      const before = this.enemyHp.get(e.id);
      if (before !== undefined && e.hp < before) this.flashes.set(e.id, FLASH_FRAMES);
      this.enemyHp.set(e.id, e.hp);
      const flash = this.flashes.get(e.id) ?? 0;
      if (flash > 0) {
        sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
        this.flashes.set(e.id, flash - 1);
      } else {
        sprite.clearTint();
      }
    }
    for (const b of s.bullets) {
      live.add(b.id);
      this.spriteFor(b.id, TEX.bullet, undefined, 3).setPosition(ROOM_OFFSET_X + b.x, b.y);
    }
    for (const [id, sprite] of this.sprites) {
      if (!live.has(id)) {
        sprite.destroy();
        this.sprites.delete(id);
        this.enemyHp.delete(id);
        this.flashes.delete(id);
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
