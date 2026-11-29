import Phaser from 'phaser';
import { setMood } from '../music';
import { buzz } from '../vibe';
import {
  arenaFor, botBuild, botInput, computeStats, createBot, createDuel, createStepper, duelHp, stepDuel,
  DEFAULT_STATS, PLAYER_RADIUS, ROOM_COLS, ROOM_ROWS, TILE,
  type Bot, type DuelSim, type Input, type ItemId,
} from '@simplegame/shared';
import { ANIM, FRAME, TEX } from './BootScene';
import { TouchSticks } from '../input/TouchSticks';
import { readKeyboard, type KeyState } from '../input/keyboard';
import { roomTiles } from '../room';
import { drawBackdrop } from '../backdrop';
import { drawPillars } from '../arena';
import { askToRotate } from '../orientation';
import { buildLine, createTapConfirm } from '../match';
import { onTap } from '../press';
import { play } from '../sfx';
import { puff } from '../fx';
import { BLEED, VIEW_H, VIEW_W, ZOOM, fitCameras, orbScale, uiText } from '../view';
import { facesLeft, isMoving } from '../facing';

const ROOM_OFFSET_X = 8;
const COUNTDOWN_MS = 3000;
const MOVE_EPSILON = 0.2;
const FLASH_TICKS = 3;
const LEAVE_CONFIRM_MS = 3000;
const ME = 'me';
const BOT = 'bot';

interface Body {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  bubble: Phaser.GameObjects.Arc;
  tag: Phaser.GameObjects.Text;
  lastHp: number;
  lastX: number;
}

/**
 * Solo mode's duel: the player's floor build against the computer opponent, on a random
 * arena, simulated on the phone with the same code the server runs online.
 */
export class SoloScene extends Phaser.Scene {
  private items: ItemId[] = [];
  private died = false;
  private sim!: DuelSim;
  private bot!: Bot;
  private botItems: ItemId[] = [];
  private world!: Phaser.GameObjects.Layer;
  private ui!: Phaser.GameObjects.Layer;
  private uiCam!: Phaser.Cameras.Scene2D.Camera;
  private keys!: KeyState;
  private touch!: TouchSticks;
  private stepper = createStepper();
  private bodies = new Map<string, Body>();
  private bullets = new Map<number, Phaser.GameObjects.Image>();
  private hearts = new Map<string, Phaser.GameObjects.Image[]>();
  private banner!: Phaser.GameObjects.Text;
  private rotateNotice!: Phaser.GameObjects.Container;
  private phase: 'countdown' | 'fight' | 'over' = 'countdown';
  private countdownLeft = COUNTDOWN_MS;
  private lastBeep = -1;
  /** The player's last stick input and facing (the sprite turns with the move stick). */
  private command: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
  private facingLeft = false;

  constructor() {
    super('SoloScene');
  }

  init(data: { items?: ItemId[]; died?: boolean }) {
    this.items = data.items ?? [];
    this.died = data.died === true;
    this.bodies = new Map();
    this.bullets = new Map();
    this.hearts = new Map();
    this.phase = 'countdown';
    this.countdownLeft = COUNTDOWN_MS;
    this.lastBeep = -1;
    this.stepper = createStepper();
    this.command = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
    this.facingLeft = false;
  }

  create() {
    setMood('duel');
    // The phone picks the match; from here on the simulation is deterministic.
    const seed = (Date.now() >>> 0) || 1;
    this.botItems = botBuild(seed);
    const arena = arenaFor(seed);
    const myStats = computeStats(DEFAULT_STATS, this.items);
    this.sim = createDuel([
      { id: ME, stats: myStats },
      { id: BOT, stats: computeStats(DEFAULT_STATS, this.botItems) },
    ], arena);
    this.sim.players[0].hp = duelHp(myStats.maxHp, this.died);
    this.bot = createBot(seed);

    this.world = this.add.layer();
    this.ui = this.add.layer();
    this.cameras.main.setZoom(ZOOM).ignore(this.ui);
    this.uiCam = this.cameras.add(0, 0, VIEW_W, VIEW_H).ignore(this.world);
    fitCameras(this, this.cameras.main, this.uiCam);
    drawBackdrop(this, this.world);
    const rng = new Phaser.Math.RandomDataGenerator(['arena']);
    roomTiles(ROOM_COLS, ROOM_ROWS, () => rng.frac()).forEach((row, r) => row.forEach((frame, c) => {
      this.world.add(this.add.image(ROOM_OFFSET_X + c * TILE, r * TILE, TEX.atlas, frame).setOrigin(0));
    }));
    drawPillars(this, this.world, arena, ROOM_OFFSET_X);
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as KeyState;
    this.touch = new TouchSticks(this, this.ui, this.uiCam);
    for (const p of this.sim.players) this.addFighter(p.id);
    this.banner = this.toUi(this.add.text(VIEW_W / 2, VIEW_H / 2 - 40, '', uiText(96)).setOrigin(0.5).setDepth(91));

    // Leaving costs nothing here, but a stray thumb should not end the fight.
    const confirmLeave = createTapConfirm(LEAVE_CONFIRM_MS);
    const menu = this.toUi(this.add.text(6, 74, 'Menu', uiText(24, '#ffffff')).setOrigin(0, 0).setPadding(10).setDepth(70).setInteractive());
    onTap(menu, () => {
      if (confirmLeave(this.time.now)) return this.scene.start('MenuScene');
      menu.setText('Toque de novo para sair');
      this.time.delayedCall(LEAVE_CONFIRM_MS, () => { if (menu.active) menu.setText('Menu'); });
    });
    const shade = this.add.rectangle(-BLEED, -BLEED, VIEW_W + 2 * BLEED, VIEW_H + 2 * BLEED, 0x1b1420, 0.92).setOrigin(0);
    const text = this.add.text(VIEW_W / 2, VIEW_H / 2, 'Gire o celular', uiText(64)).setOrigin(0.5);
    this.rotateNotice = this.toUi(this.add.container(0, 0, [shade, text]).setDepth(100).setVisible(false));
    this.draw();
  }

  update(_time: number, delta: number) {
    // Upright phone: everything waits (countdown too), like the floor, so nobody is shot behind the notice.
    const portrait = askToRotate(this.sys.game.device.os, window.innerWidth, window.innerHeight);
    this.rotateNotice.setVisible(portrait);
    if (portrait) return;
    if (this.phase === 'countdown') {
      this.countdownLeft -= delta;
      const n = Math.ceil(this.countdownLeft / 1000);
      if (n !== this.lastBeep && n > 0) {
        play('beep');
        this.lastBeep = n;
      }
      this.banner.setText(n > 0 ? String(n) : '');
      if (this.countdownLeft <= 0) {
        this.phase = 'fight';
        play('go');
      }
      return;
    }
    if (this.phase !== 'fight') return;
    const ticks = this.stepper(delta);
    for (let i = 0; i < ticks && !this.sim.over; i++) {
      const mine = this.touch.active ? this.touch.read() : readKeyboard(this.keys);
      this.command = mine;
      const before = this.sim.bullets.length;
      stepDuel(this.sim, { [ME]: mine, [BOT]: botInput(this.bot, this.sim, BOT) });
      if (this.sim.bullets.length > before) play('shoot');
    }
    this.draw();
    if (this.sim.over) this.showResults();
  }

  private toUi<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.ui.add(obj);
    return obj;
  }

  private addFighter(id: string) {
    const mine = id === ME;
    const sprite = this.add.sprite(0, 0, TEX.atlas).setOrigin(0.5, 1).play(mine ? ANIM.playerIdle : ANIM.rivalIdle);
    const shadow = this.add.ellipse(0, 0, 12, 4, 0x000000, 0.35).setDepth(50);
    const bubble = this.add.circle(0, 0, 9).setFillStyle(0x8fd3ff, 0.15).setStrokeStyle(1, 0x8fd3ff, 0.9).setDepth(450).setVisible(false);
    this.world.add([shadow, sprite, bubble]);
    const tag = this.toUi(this.add.text(0, 0, mine ? 'Você' : 'Computador', uiText(22, mine ? '#ffe08a' : '#ffffff')).setOrigin(0.5, 1));
    const p = this.sim.players.find((q) => q.id === id)!;
    this.bodies.set(id, { sprite, shadow, bubble, tag, lastHp: p.hp, lastX: p.x });
  }

  private draw() {
    for (const p of this.sim.players) {
      const b = this.bodies.get(p.id)!;
      const mine = p.id === ME;
      const feetY = p.y + PLAYER_RADIUS;
      // Same look as the online duel: run/idle, turned the way it moves, the computer flashes when hit.
      const moving = mine ? isMoving(this.command) : Math.abs(p.x - b.lastX) > MOVE_EPSILON;
      if (mine) this.facingLeft = facesLeft(this.command, this.facingLeft);
      const facingLeft = mine ? this.facingLeft
        : p.x > b.lastX + MOVE_EPSILON ? false : p.x < b.lastX - MOVE_EPSILON ? true : b.sprite.flipX;
      b.lastX = p.x;
      if (p.hp > 0) {
        const anim = moving ? (mine ? ANIM.playerRun : ANIM.rivalRun) : (mine ? ANIM.playerIdle : ANIM.rivalIdle);
        if (b.sprite.anims.currentAnim?.key !== anim || !b.sprite.anims.isPlaying) b.sprite.play(anim);
      } else {
        b.sprite.stop().setFrame(mine ? FRAME.playerHit : FRAME.rivalHit);
      }
      const flashing = p.hp > 0 && (p.hp < b.lastHp || p.invuln > 30 - FLASH_TICKS);
      if (flashing && !mine) b.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      else b.sprite.clearTint();
      b.sprite.setPosition(ROOM_OFFSET_X + p.x, feetY + 1).setDepth(100 + feetY).setFlipX(facingLeft)
        .setAlpha(p.invuln > 0 && Math.floor(p.invuln / 3) % 2 === 1 ? 0.3 : 1);
      b.shadow.setPosition(ROOM_OFFSET_X + p.x, feetY);
      b.bubble.setPosition(ROOM_OFFSET_X + p.x, feetY - 7).setVisible(p.shield === 1 && p.hp > 0);
      b.tag.setPosition((ROOM_OFFSET_X + p.x) * ZOOM, (feetY - 30) * ZOOM);
      if (p.hp < b.lastHp) {
        if (mine) {
          this.cameras.main.shake(80, 0.004);
          play('hurt');
          if (p.hp > 0) buzz('hurt');
        } else {
          play('hit');
        }
        if (p.hp <= 0) buzz('knockout');
        if (p.hp <= 0) puff(this, this.world, ROOM_OFFSET_X + p.x, feetY - 8, mine ? 0xffe08a : 0xb0d8ff, 10, 14);
      }
      b.lastHp = p.hp;
      this.drawHearts(p.id, p.hp, p.stats.maxHp);
    }
    const live = new Set<number>();
    for (const bt of this.sim.bullets) {
      live.add(bt.id);
      let img = this.bullets.get(bt.id);
      if (!img) {
        img = this.add.image(0, 0, bt.owner === ME ? TEX.bullet : TEX.enemyBullet).setDepth(400);
        this.world.add(img);
        this.bullets.set(bt.id, img);
      }
      img.setPosition(ROOM_OFFSET_X + bt.x, bt.y).setScale(orbScale(bt.radius));
    }
    for (const [id, img] of this.bullets) {
      if (live.has(id)) continue;
      img.destroy();
      this.bullets.delete(id);
    }
  }

  /** Hearts across the top: the player's on the left, the computer's on the right. */
  private drawHearts(id: string, hp: number, maxHp: number) {
    const count = Math.ceil(maxHp / 2);
    let row = this.hearts.get(id);
    if (!row || row.length !== count) {
      for (const h of row ?? []) h.destroy();
      row = [];
      for (let i = 0; i < count; i++) {
        const x = id === ME ? ROOM_OFFSET_X + 3 + i * 14 : ROOM_OFFSET_X + 240 - 17 - i * 14;
        const img = this.add.image(x, 2, TEX.atlas, FRAME.heartFull).setOrigin(0).setDepth(500);
        this.world.add(img);
        row.push(img);
      }
      this.hearts.set(id, row);
    }
    row.forEach((h, i) => {
      const left = hp - i * 2;
      h.setFrame(left >= 2 ? FRAME.heartFull : left === 1 ? FRAME.heartHalf : FRAME.heartEmpty);
    });
  }

  private showResults() {
    this.phase = 'over';
    const won = this.sim.winner === ME;
    play(this.sim.winner === null ? 'beep' : won ? 'win' : 'lose');
    const title = this.sim.winner === null ? 'Empate' : won ? 'Você venceu!' : 'Você perdeu';
    this.ui.add([
      this.add.rectangle(-BLEED, -BLEED, VIEW_W + 2 * BLEED, VIEW_H + 2 * BLEED, 0x1b1420, 0.6).setOrigin(0).setDepth(90),
      this.add.text(VIEW_W / 2, 110, title, uiText(72)).setOrigin(0.5).setDepth(91),
      this.add.text(VIEW_W / 2, 220, `Você: ${buildLine(this.items)}\nComputador: ${buildLine(this.botItems)}`, uiText(30, '#ffffff'))
        .setOrigin(0.5).setAlign('center').setDepth(91),
    ]);
    // Buttons only after a moment: a thumb still on a stick must not press one.
    this.time.delayedCall(600, () => {
      this.button(VIEW_W / 2 - 190, VIEW_H - 90, 'Jogar de novo', () => this.scene.start('GameScene', { online: false }));
      this.button(VIEW_W / 2 + 190, VIEW_H - 90, 'Voltar ao menu', () => this.scene.start('MenuScene'));
    });
  }

  private button(x: number, y: number, label: string, handler: () => void) {
    const b = this.toUi(this.add.text(x, y, label, uiText(34, '#ffe08a')).setOrigin(0.5).setDepth(92)
      .setPadding(24, 12).setBackgroundColor('#3b2a3a').setInteractive({ useHandCursor: true }));
    onTap(b, () => {
      play('click');
      handler();
    });
  }
}
