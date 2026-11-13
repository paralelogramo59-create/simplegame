import Phaser from 'phaser';
import {
  createRoom,
  createStepper,
  step,
  DEFAULT_STATS,
  ENEMY_RADIUS,
  PLAYER_RADIUS,
  ROOM_COLS,
  ROOM_ROWS,
  TILE,
  type Input,
  type RoomState,
} from '@simplegame/shared';
import { ANIM, FRAME, TEX } from './BootScene';
import { readKeyboard, type KeyState } from '../input/keyboard';
import { TouchSticks } from '../input/TouchSticks';
import { isPortrait } from '../orientation';
import { roomTiles } from '../room';
import { facesLeft, isMoving } from '../facing';
import { VIEW_H, VIEW_W, WORLD_H, WORLD_W, ZOOM, uiText } from '../view';

/** The room is 240 px wide; the world is 256. */
export const ROOM_OFFSET_X = 8;
const HEARTS = DEFAULT_STATS.maxHp / 2;
const FLASH_FRAMES = 3;
const RESTART_DELAY_MS = 500;
const IDLE: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };

/** A sprite standing on the floor, with a soft shadow under its feet. */
interface Body {
  sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Ellipse;
}

export class GameScene extends Phaser.Scene {
  state!: RoomState;
  private stepper!: (deltaMs: number) => number;
  private keys!: KeyState;
  private world!: Phaser.GameObjects.Layer;
  private ui!: Phaser.GameObjects.Layer;
  private bodies = new Map<number, Body>();
  private player!: Body & { sprite: Phaser.GameObjects.Sprite };
  private touch!: TouchSticks;
  private rotateNotice!: Phaser.GameObjects.Container;
  private hearts: Phaser.GameObjects.Image[] = [];
  private netText!: Phaser.GameObjects.Text;
  private enemyHp = new Map<number, number>();
  private flashes = new Map<number, number>();
  private lastPlayerHp = 0;
  private facingLeft = false;
  private ended = false;

  constructor() {
    super('GameScene');
  }

  init() {
    this.state = createRoom(Date.now() >>> 0, DEFAULT_STATS);
    this.stepper = createStepper();
    this.bodies = new Map();
    this.hearts = [];
    this.enemyHp = new Map();
    this.flashes = new Map();
    this.lastPlayerHp = this.state.player.hp;
    this.facingLeft = false;
    this.ended = false;
  }

  create() {
    this.setUpCameras();
    this.drawRoom();
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as KeyState;
    this.player = {
      shadow: this.makeShadow(12),
      sprite: this.toWorld(this.add.sprite(0, 0, TEX.atlas).setOrigin(0.5, 1).play(ANIM.playerIdle)),
    };
    this.touch = new TouchSticks(this, this.ui);
    this.makeHud();
    this.rotateNotice = this.makeRotateNotice();
    this.sync(IDLE);
  }

  getInput(): Input {
    return this.touch.active ? this.touch.read() : readKeyboard(this.keys);
  }

  update(_time: number, delta: number) {
    this.netText.setText(String(this.registry.get('net') ?? ''));
    const portrait = isPortrait(window.innerWidth, window.innerHeight);
    this.rotateNotice.setVisible(portrait);
    if (portrait || this.ended) return;
    const input = this.getInput();
    const ticks = this.stepper(delta);
    for (let i = 0; i < ticks; i++) step(this.state, input, DEFAULT_STATS);
    this.sync(input);
    this.checkEnd();
  }

  /** World layer: zoomed 4x onto the 256x144 room. UI layer: unzoomed, full-resolution text. */
  private setUpCameras() {
    this.world = this.add.layer();
    this.ui = this.add.layer();
    const main = this.cameras.main;
    main.setZoom(ZOOM).centerOn(WORLD_W / 2, WORLD_H / 2);
    main.ignore(this.ui);
    const uiCam = this.cameras.add(0, 0, VIEW_W, VIEW_H);
    uiCam.ignore(this.world);
  }

  private toWorld<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.world.add(obj);
    return obj;
  }

  private makeShadow(width: number) {
    return this.toWorld(this.add.ellipse(0, 0, width, 4, 0x000000, 0.35));
  }

  private makeHud() {
    for (let i = 0; i < HEARTS; i++) {
      this.hearts.push(this.toWorld(
        this.add.image(ROOM_OFFSET_X + 3 + i * 14, 2, TEX.atlas, FRAME.heartFull).setOrigin(0).setDepth(500),
      ));
    }
    this.netText = this.add.text(VIEW_W - 16, 10, '', uiText(28)).setOrigin(1, 0);
    this.ui.add(this.netText);
  }

  private makeRotateNotice() {
    const shade = this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x1b1420, 0.92).setOrigin(0);
    const text = this.add.text(VIEW_W / 2, VIEW_H / 2, 'Gire o celular', uiText(64)).setOrigin(0.5);
    const notice = this.add.container(0, 0, [shade, text]).setDepth(100).setVisible(false);
    this.ui.add(notice);
    return notice;
  }

  private checkEnd() {
    const s = this.state;
    if (!s.cleared && s.player.hp > 0) return;
    this.ended = true;
    const won = s.player.hp > 0;
    if (!won) this.player.sprite.stop().setFrame(FRAME.playerHit).setAlpha(0.7);
    else this.player.sprite.play(ANIM.playerIdle);
    this.ui.add([
      this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x1b1420, 0.55).setOrigin(0).setDepth(90),
      this.add.text(VIEW_W / 2, VIEW_H / 2 - 30, won ? 'Sala limpa!' : 'Você perdeu', uiText(72)).setOrigin(0.5).setDepth(91),
      this.add.text(VIEW_W / 2, VIEW_H / 2 + 50, 'toque para jogar de novo', uiText(32, '#ffffff')).setOrigin(0.5).setDepth(91),
    ]);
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
    const rng = new Phaser.Math.RandomDataGenerator([String(Date.now())]);
    const tiles = roomTiles(ROOM_COLS, ROOM_ROWS, () => rng.frac());
    tiles.forEach((row, r) => row.forEach((frame, c) => {
      this.toWorld(this.add.image(ROOM_OFFSET_X + c * TILE, r * TILE, TEX.atlas, frame).setOrigin(0).setDepth(0));
    }));
  }

  /** Make the sprites match the simulation: create new ids, move live ones, destroy gone ones. */
  private sync(input: Input) {
    const s = this.state;
    const p = s.player;

    if (p.hp < this.lastPlayerHp) this.cameras.main.shake(80, 0.004);
    this.lastPlayerHp = p.hp;
    if (p.hp > 0) {
      this.facingLeft = facesLeft(input, this.facingLeft);
      const anim = isMoving(input) ? ANIM.playerRun : ANIM.playerIdle;
      if (this.player.sprite.anims.currentAnim?.key !== anim) this.player.sprite.play(anim);
    }
    const blinkOff = p.invuln > 0 && Math.floor(s.tick / 3) % 2 === 1;
    this.place(this.player, p.x, p.y, PLAYER_RADIUS);
    this.player.sprite.setFlipX(this.facingLeft).setAlpha(p.hp <= 0 ? 0.7 : blinkOff ? 0.25 : 1);
    this.hearts.forEach((heart, i) => {
      const left = p.hp - i * 2;
      heart.setFrame(left >= 2 ? FRAME.heartFull : left === 1 ? FRAME.heartHalf : FRAME.heartEmpty);
    });

    const live = new Set<number>();
    for (const e of s.enemies) {
      live.add(e.id);
      const body = this.bodyFor(e.id, () => ({
        shadow: this.makeShadow(12),
        sprite: this.toWorld(this.add.sprite(0, 0, TEX.atlas).setOrigin(0.5, 1).play(ANIM.chaser)),
      }));
      this.place(body, e.x, e.y, ENEMY_RADIUS);
      body.sprite.setFlipX(p.x < e.x);
      const before = this.enemyHp.get(e.id);
      if (before !== undefined && e.hp < before) this.flashes.set(e.id, FLASH_FRAMES);
      this.enemyHp.set(e.id, e.hp);
      const flash = this.flashes.get(e.id) ?? 0;
      if (flash > 0) {
        body.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
        this.flashes.set(e.id, flash - 1);
      } else {
        body.sprite.clearTint();
      }
    }
    for (const b of s.bullets) {
      live.add(b.id);
      const body = this.bodyFor(b.id, () => ({ sprite: this.toWorld(this.add.image(0, 0, TEX.bullet)) }));
      body.sprite.setPosition(ROOM_OFFSET_X + b.x, b.y).setDepth(400);
    }
    for (const [id, body] of this.bodies) {
      if (live.has(id)) continue;
      body.sprite.destroy();
      body.shadow?.destroy();
      this.bodies.delete(id);
      this.enemyHp.delete(id);
      this.flashes.delete(id);
    }
  }

  /** Feet on the floor at the bottom of the collision circle; deeper rows draw in front. */
  private place(body: Body, x: number, y: number, radius: number) {
    const feetY = y + radius;
    body.sprite.setPosition(ROOM_OFFSET_X + x, feetY + 1).setDepth(100 + feetY);
    body.shadow?.setPosition(ROOM_OFFSET_X + x, feetY).setDepth(50);
  }

  private bodyFor(id: number, make: () => Body): Body {
    let body = this.bodies.get(id);
    if (!body) {
      body = make();
      this.bodies.set(id, body);
    }
    return body;
  }
}
