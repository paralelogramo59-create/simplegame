import Phaser from 'phaser';
import { setMood } from '../music';
import { buzz } from '../vibe';
import {
  arenaFor, botBuild, botInput, computeStats, createBot, createDuel, createStepper, duelHp, statusesOf, stepDuel,
  DEFAULT_STATS, PLAYER_RADIUS, ROOM_COLS, ROOM_ROWS, TILE,
  type Bot, type BotLevel, type DuelSim, type Input, type ItemId, type Phase,
} from '@simplegame/shared';
import { ANIM, FRAME, TEX } from './BootScene';
import { artScale } from '../art';
import { destroyShot, makeShot, placeShot, type ShotView } from '../shotView';
import { makeChargeGlow, placeChargeGlow, showBeam } from '../beamView';
import { shotLook } from '../shots';
import { FighterFx } from '../fighterFx';
import { TouchSticks } from '../input/TouchSticks';
import { makeReticle, placeReticle, type Reticle } from '../reticle';
import { readKeyboard, type KeyState } from '../input/keyboard';
import { settings, withAutoAim } from '../settings';
import { roomTiles } from '../room';
import { drawBackdrop } from '../backdrop';
import { drawPillars } from '../arena';
import { askToRotate } from '../orientation';
import { createTapConfirm } from '../match';
import { PAL, bigButton, labelButton, panel } from '../ui/skin';
import { HEART_STEP } from '../hud';
import { layoutHearts, makeArmorHearts, syncArmorRow } from '../ui/hudKit';
import { resultCard } from '../ui/resultCard';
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
/** Practice: the dummy's health, refilled every tick (it is never knocked out). */
const DUMMY_HP = 99;
const DUMMY_TINT = 0x8a8a8a;
const IDLE: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };

interface Body {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  bubble: Phaser.GameObjects.Arc;
  /** Botijão's charge glow, and the charge it showed last. */
  charge: Phaser.GameObjects.Arc;
  lastCharge: number;
  tag: Phaser.GameObjects.Text;
  lastHp: number;
  /** Armor last seen, so a hit that armor soaked still hurts on screen. */
  lastArmor: number;
  lastX: number;
}

/**
 * Solo mode's duel: the player's floor build against the computer opponent, on a random
 * arena, simulated on the phone with the same code the server runs online.
 *
 * Practice mode (online, while the rival is still on their floor): the same arena as the
 * coming duel and a training dummy that never moves, shoots or falls. Nothing is sent to
 * the server; DuelScene starts and stops it, and "Sair" leaves the match like the floor's.
 */
export class SoloScene extends Phaser.Scene {
  private items: ItemId[] = [];
  private died = false;
  /** Max health given up in the sacrifice room. */
  private lost = 0;
  /** The place the duel's room looks like (the floor's phase). */
  private place: Phase = 1;
  /** How hard the computer plays this duel (the dummy in practice ignores it). */
  private level: BotLevel = 'normal';
  private sim!: DuelSim;
  private bot!: Bot;
  private botItems: ItemId[] = [];
  private world!: Phaser.GameObjects.Layer;
  private reticle!: Reticle;
  private ui!: Phaser.GameObjects.Layer;
  private uiCam!: Phaser.Cameras.Scene2D.Camera;
  private keys!: KeyState;
  private touch!: TouchSticks;
  private stepper = createStepper();
  private bodies = new Map<string, Body>();
  private bullets = new Map<number, ShotView>();
  /** Beams already drawn. */
  private beamsShown = new Set<number>();
  private hearts = new Map<string, Phaser.GameObjects.Image[]>();
  private armor = new Map<string, Phaser.GameObjects.Image[]>();
  /** The circling bodies and the statuses over the fighters. */
  private fx!: FighterFx;
  private banner!: Phaser.GameObjects.Text;
  private rotateNotice!: Phaser.GameObjects.Container;
  private phase: 'countdown' | 'fight' | 'over' = 'countdown';
  private countdownLeft = COUNTDOWN_MS;
  private lastBeep = -1;
  /** The player's last stick input and facing (the sprite turns with the move stick). */
  private command: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
  private facingLeft = false;
  private practice: { seed: number } | null = null;
  private rivalText?: Phaser.GameObjects.Text;
  private netText?: Phaser.GameObjects.Text;

  constructor() {
    super('SoloScene');
  }

  init(data: { items?: ItemId[]; died?: boolean; level?: BotLevel; phase?: Phase; lost?: number; practice?: { seed: number } }) {
    this.place = data.phase ?? 1;
    this.level = data.level ?? 'normal';
    this.items = data.items ?? [];
    this.died = data.died === true;
    this.lost = data.lost ?? 0;
    this.practice = data.practice ?? null;
    this.rivalText = undefined;
    this.netText = undefined;
    this.bodies = new Map();
    this.bullets = new Map();
    this.beamsShown = new Set();
    this.hearts = new Map();
    this.armor = new Map();
    this.phase = this.practice ? 'fight' : 'countdown';
    this.countdownLeft = COUNTDOWN_MS;
    this.lastBeep = -1;
    this.stepper = createStepper();
    this.command = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
    this.facingLeft = false;
  }

  create() {
    setMood(this.practice ? 'calm' : 'duel');
    // The phone picks the match (practice: the coming duel's arena); from here on the
    // simulation is deterministic.
    const seed = this.practice?.seed ?? ((Date.now() >>> 0) || 1);
    this.botItems = this.practice ? [] : botBuild(seed);
    const arena = arenaFor(seed);
    const myStats = computeStats({ ...DEFAULT_STATS, maxHp: DEFAULT_STATS.maxHp - this.lost }, this.items);
    this.sim = createDuel([
      { id: ME, stats: myStats },
      { id: BOT, stats: this.practice ? { ...DEFAULT_STATS, maxHp: DUMMY_HP } : computeStats(DEFAULT_STATS, this.botItems) },
    ], arena, seed);
    if (!this.practice) this.sim.players[0].hp = duelHp(myStats.maxHp, this.died);
    this.bot = createBot(seed, this.level);

    this.world = this.add.layer();
    this.ui = this.add.layer();
    this.cameras.main.setZoom(ZOOM).ignore(this.ui);
    this.uiCam = this.cameras.add(0, 0, VIEW_W, VIEW_H).ignore(this.world);
    fitCameras(this, this.cameras.main, this.uiCam);
    drawBackdrop(this, this.world, this.place);
    const rng = new Phaser.Math.RandomDataGenerator(['arena']);
    roomTiles(ROOM_COLS, ROOM_ROWS, () => rng.frac(), {}, this.place).forEach((row, r) => row.forEach((frame, c) => {
      this.world.add(this.add.image(ROOM_OFFSET_X + c * TILE, r * TILE, TEX.atlas, frame).setOrigin(0).setScale(artScale()));
    }));
    drawPillars(this, this.world, arena, ROOM_OFFSET_X, this.place);
    makeArmorHearts(this);
    this.fx = new FighterFx(this, (o) => { this.world.add(o); return o; }, ROOM_OFFSET_X);
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as KeyState;
    this.touch = new TouchSticks(this, this.ui, this.uiCam);
    this.reticle = makeReticle(this, this.world);
    for (const p of this.sim.players) this.addFighter(p.id);
    this.banner = this.toUi(this.add.text(VIEW_W / 2, VIEW_H / 2 - 40, '', uiText(96)).setOrigin(0.5).setDepth(91));

    // A stray thumb should not end the fight. In practice, leaving leaves the online match
    // (DuelScene owns the room), exactly like "Sair" on the floor.
    const label = this.practice ? 'Sair' : 'Menu';
    const confirmLeave = createTapConfirm(LEAVE_CONFIRM_MS);
    const leaveBtn = labelButton(this, this.ui, 14, 72, 108, 44, label, () => {
      if (confirmLeave(this.time.now)) {
        if (this.practice) return void this.game.events.emit('leave-match');
        return this.scene.start('MenuScene');
      }
      leaveLabel.setText('De novo?');
      this.time.delayedCall(LEAVE_CONFIRM_MS, () => { if (leaveLabel.active) leaveLabel.setText(label); });
    }, { fill: this.practice ? PAL.danger : PAL.plate, size: 20 }).setDepth(70);
    const leaveLabel = leaveBtn.getAt(1) as Phaser.GameObjects.Text;
    if (this.practice) {
      const hint = this.add.text(0, 0, 'Esperando o oponente · treine no boneco', uiText(20, '#ffe394')).setOrigin(0.5);
      const pw = Math.ceil(hint.width) + 42, ph = 38;
      const pg = this.add.graphics();
      panel(pg, -pw / 2, -ph / 2, pw, ph, { fill: PAL.plateLo, edge: PAL.brass, alpha: 0.9, shadow: false });
      this.toUi(this.add.container(VIEW_W / 2, VIEW_H - 32, [pg, hint]).setDepth(70));
      this.rivalText = this.toUi(this.add.text(VIEW_W / 2, 14, '', uiText(22, PAL.text)).setOrigin(0.5, 0).setDepth(70));
      this.netText = this.toUi(this.add.text(VIEW_W / 2, 48, '', uiText(24, '#ff9f8a')).setOrigin(0.5, 0).setDepth(95));
    }
    const shade = this.add.rectangle(-BLEED, -BLEED, VIEW_W + 2 * BLEED, VIEW_H + 2 * BLEED, 0x1b1420, 0.92).setOrigin(0);
    const text = this.add.text(VIEW_W / 2, VIEW_H / 2, 'Gire o celular', uiText(64)).setOrigin(0.5);
    this.rotateNotice = this.toUi(this.add.container(0, 0, [shade, text]).setDepth(100).setVisible(false));
    this.draw();
  }

  update(_time: number, delta: number) {
    // Upright phone: everything waits (countdown too), like the floor, so nobody is shot behind the notice.
    const portrait = askToRotate(this.sys.game.device.os, window.innerWidth, window.innerHeight);
    this.rotateNotice.setVisible(portrait);
    this.rivalText?.setText(String(this.registry.get('rival') ?? ''));
    this.netText?.setText(String(this.registry.get('netNotice') ?? ''));
    if (portrait) return;
    if (this.phase === 'countdown') {
      this.countdownLeft -= delta;
      const n = Math.ceil(this.countdownLeft / 1000);
      if (n !== this.lastBeep && n > 0) {
        play('beep');
        this.lastBeep = n;
        this.banner.setText(String(n)).setAlpha(1).setScale(1.55);
        this.tweens.killTweensOf(this.banner);
        this.tweens.add({ targets: this.banner, scale: 1, duration: 240, ease: 'Back.Out' });
      }
      if (this.countdownLeft <= 0) {
        this.phase = 'fight';
        play('go');
        this.banner.setText('JÁ!').setAlpha(1).setScale(1.45);
        this.tweens.killTweensOf(this.banner);
        this.tweens.add({
          targets: this.banner,
          scale: 1,
          alpha: 0,
          duration: 420,
          ease: 'Cubic.Out',
          onComplete: () => { if (this.banner.active) this.banner.setText('').setAlpha(1); },
        });
      }
      return;
    }
    if (this.phase !== 'fight') return;
    const ticks = this.stepper(delta);
    for (let i = 0; i < ticks && !this.sim.over; i++) {
      const me = this.sim.players[0], rival = this.sim.players[1];
      const mine = withAutoAim(this.touch.active ? this.touch.read() : readKeyboard(this.keys), me, rival.hp > 0 ? [rival] : [], settings().autoAim && me.stats.shot !== 'botijao', this.touch.active);
      this.command = mine;
      const before = this.sim.bullets.length;
      stepDuel(this.sim, { [ME]: mine, [BOT]: this.practice ? IDLE : botInput(this.bot, this.sim, BOT) });
      if (this.sim.bullets.length > before) play('shoot');
      const dummy = this.sim.players[1];
      if (this.practice && dummy.hp < dummy.stats.maxHp) {
        play('hit');
        dummy.hp = dummy.stats.maxHp;
      }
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
    const sprite = this.add.sprite(0, 0, TEX.atlas).setOrigin(0.5, 1).setScale(artScale()).play(mine ? ANIM.playerIdle : ANIM.rivalIdle);
    const shadow = this.add.ellipse(0, 0, 12, 4, 0x000000, 0.35).setDepth(50);
    const bubble = this.add.circle(0, 0, 9).setFillStyle(0x8fd3ff, 0.15).setStrokeStyle(1, 0x8fd3ff, 0.9).setDepth(450).setVisible(false);
    this.world.add([shadow, sprite, bubble]);
    const name = mine ? 'Você' : this.practice ? 'Boneco' : 'Computador';
    const tag = this.toUi(this.add.text(0, 0, name, uiText(22, mine ? '#ffe08a' : '#ffffff')).setOrigin(0.5, 1));
    const p = this.sim.players.find((q) => q.id === id)!;
    this.bodies.set(id, { sprite, shadow, bubble, charge: makeChargeGlow(this, this.world), lastCharge: 0, tag, lastHp: p.hp, lastArmor: p.armor ?? 0, lastX: p.x });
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
      const armor = p.armor ?? 0;
      const soaked = p.hp >= b.lastHp && armor < b.lastArmor;
      const flashing = p.hp > 0 && (p.hp < b.lastHp || soaked || p.invuln > 30 - FLASH_TICKS);
      if (flashing && !mine) b.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      else if (!mine && this.practice) b.sprite.setTint(DUMMY_TINT).setTintMode(Phaser.TintModes.MULTIPLY);
      else b.sprite.clearTint();
      b.sprite.setPosition(ROOM_OFFSET_X + p.x, feetY + 1).setDepth(100 + feetY).setFlipX(facingLeft)
        .setAlpha(p.invuln > 0 && Math.floor(p.invuln / 3) % 2 === 1 ? 0.3 : 1);
      b.shadow.setPosition(ROOM_OFFSET_X + p.x, feetY);
      b.bubble.setPosition(ROOM_OFFSET_X + p.x, feetY - 7).setVisible(p.shield === 1 && p.hp > 0);
      b.lastCharge = placeChargeGlow(b.charge, ROOM_OFFSET_X + p.x, feetY - 7, p.hp > 0 ? p.charge ?? 0 : 0, this.time.now, b.lastCharge);
      const marks = p.hp > 0 ? statusesOf(p.fx) : [];
      const lift = this.fx.show(p.id, p.x, p.y, feetY, this.sim.tick, p.stats, this.phase === 'fight' && p.hp > 0, marks, this.time.now);
      b.tag.setPosition((ROOM_OFFSET_X + p.x) * ZOOM, (feetY - 30 - lift) * ZOOM);
      if (soaked) {
        if (mine) {
          this.cameras.main.shake(60, 0.003).flash(90, 90, 160, 255);
          play('clang');
        } else {
          play('hit');
        }
      }
      b.lastArmor = armor;
      if (p.hp < b.lastHp) {
        if (mine) {
          this.cameras.main.shake(80, 0.004).flash(110, 255, 40, 40);
          play('hurt');
          if (p.hp > 0) buzz('hurt');
        } else {
          play('hit');
        }
        if (p.hp <= 0) buzz('knockout');
        if (p.hp <= 0) puff(this, this.world, ROOM_OFFSET_X + p.x, feetY - 8, mine ? 0xffe08a : 0xb0d8ff, 10, 14);
      }
      b.lastHp = p.hp;
      if (mine || !this.practice) this.drawHearts(p.id, p.hp, p.stats.maxHp, armor);
    }
    const mine = this.sim.players[0];
    placeReticle(this.reticle, this.phase === 'fight' && mine.hp > 0 ? mine : null, this.command.aimX, this.command.aimY, mine.stats, this.sim.obstacles, ROOM_OFFSET_X);
    for (const beam of this.sim.beams) {
      if (this.beamsShown.has(beam.id)) continue;
      this.beamsShown.add(beam.id);
      showBeam(this, this.world, beam, ROOM_OFFSET_X, beam.id);
    }
    const live = new Set<number>();
    for (const bt of this.sim.bullets) {
      live.add(bt.id);
      let shot = this.bullets.get(bt.id);
      if (!shot) {
        // Shots look like their shooter's items; the computer's are outlined in purple (they hurt).
        const mine = bt.owner === ME;
        const look = shotLook(mine ? this.items : this.botItems);
        shot = makeShot(this, mine || look !== 'default' ? look : 'enemy', !mine, (o) => { this.world.add(o); return o; });
        this.bullets.set(bt.id, shot);
      }
      placeShot(shot, ROOM_OFFSET_X + bt.x, bt.y, orbScale(bt.radius), this.time.now);
    }
    for (const [id, shot] of this.bullets) {
      if (live.has(id)) continue;
      destroyShot(shot);
      this.bullets.delete(id);
    }
  }

  /** Hearts across the top: the player's on the left, the computer's on the right. */
  private drawHearts(id: string, hp: number, maxHp: number, armor: number) {
    const count = Math.ceil(maxHp / 2);
    let row = this.hearts.get(id);
    if (!row || row.length !== count) {
      for (const h of row ?? []) h.destroy();
      for (const h of this.armor.get(id) ?? []) h.destroy();
      this.armor.set(id, []);
      row = [];
      for (let i = 0; i < count; i++) {
        const x = id === ME ? ROOM_OFFSET_X + 3 + i * 14 : ROOM_OFFSET_X + 240 - 17 - i * 14;
        const img = this.add.image(x, 2, TEX.atlas, FRAME.heartFull).setOrigin(0).setScale(artScale()).setDepth(500);
        this.world.add(img);
        row.push(img);
      }
      this.hearts.set(id, row);
    }
    row.forEach((h, i) => {
      const left = hp - i * 2;
      h.setFrame(left >= 2 ? FRAME.heartFull : left === 1 ? FRAME.heartHalf : FRAME.heartEmpty);
    });
    let blues = this.armor.get(id);
    if (!blues) this.armor.set(id, (blues = []));
    const at = (slot: number, step: number) => (id === ME ? ROOM_OFFSET_X + 3 + slot * step : ROOM_OFFSET_X + 240 - 17 - slot * step);
    syncArmorRow(this, (o) => { this.world.add(o); return o; }, blues, armor, count, (slot) => at(slot, HEART_STEP));
    layoutHearts(row, blues, at);
  }

  private showResults() {
    this.phase = 'over';
    setMood('calm');
    const won = this.sim.winner === ME;
    play(this.sim.winner === null ? 'beep' : won ? 'win' : 'lose');
    const title = this.sim.winner === null ? 'Empate' : won ? 'Você venceu!' : 'Você perdeu';
    this.banner.setText('');
    resultCard(this, this.ui, {
      title,
      accent: this.sim.winner === null ? PAL.brass : won ? PAL.good : PAL.hurt,
      rows: [{ label: 'Você', items: this.items }, { label: 'Computador', items: this.botItems }],
      top: 50,
    });
    // Buttons only after a moment: a thumb still on a stick must not press one.
    this.time.delayedCall(600, () => {
      bigButton(this, this.ui, VIEW_W / 2 - 144, VIEW_H - 70, 'Jogar de novo', () => this.scene.start('GameScene', { online: false }), PAL.primary);
      bigButton(this, this.ui, VIEW_W / 2 + 144, VIEW_H - 70, 'Voltar ao menu', () => this.scene.start('MenuScene'));
    });
  }
}
