import Phaser from 'phaser';
import { setMood, type Mood } from '../music';
import { buzz } from '../vibe';
import {
  clearedRooms,
  isBoss,
  ROOM_W,
  BOT_LEVELS,
  CHORT_HOP,
  createRushFloor,
  createDescentFloor,
  carryOf,
  DESCENT_FLOORS,
  PHASE_NAME,
  phaseFor,
  type Phase,
  createFloor,
  turretWarning,
  createStepper,
  statusesOf,
  stepFloor,
  DOOR_TILE,
  ENEMY,
  ITEMS,
  OGRE_AIR,
  PLAYER_RADIUS,
  SLAM_RADIUS,
  ROOM_COLS,
  ROOM_ROWS,
  TILE,
  type Block,
  type BlockKind,
  type Carry,
  type Dir,
  type EnemyKind,
  type FloorState,
  type Input,
  type ItemId,
  RUSH_LEVELS, heartsLost, familyTrios, newCombos, SYNERGY_BY_ID } from '@simplegame/shared';
import { HEART_STEP, itemsLine, minimapAlpha, minimapCells, minimapLinks, priceShown } from '../hud';
import { PickupFeed } from '../ui/pickup';
import { Mochila } from '../ui/mochila';
import { BossFrame, CoinPill, ItemStrip, drawMinimap, layoutHearts, makeArmorHearts, syncArmorRow } from '../ui/hudKit';
import { itemCard, priceTag } from '../ui/itemCard';
import { titleCard } from '../ui/title';
import { backpackIcon, bigButton, labelButton } from '../ui/skin';
import { resultCard } from '../ui/resultCard';
import { play } from '../sfx';
import { puff } from '../fx';
import { createTapConfirm } from '../match';
import { BOSS_NAME, WINDUP_PHASE } from '../names';
import { LEVEL_LABEL, readBotLevel, saveBotLevel } from '../botLevel';
import { localStore } from '../record';
import { formatTime, readBest, saveIfBest } from '../rush';
import { ANIM, FRAME, ITEM_FRAME, TEX } from './BootScene';
import { COIN_FRAME } from '../frames';
import { settings, withAutoAim } from '../settings';
import { earned, unlock, type RunFacts } from '../achievements';
import { artScale } from '../art';
import { Plinth, RoomDress } from '../dressing';
import { Callouts, OrbitView, StatusIcons } from '../mechanicsView';
import { orbitColor, statusTint } from '../status';
import { planRoom } from '../dressPlan';
import { destroyShot, makeShot, placeShot, type ShotView } from '../shotView';
import { shotLook } from '../shots';
import { readKeyboard, type KeyState } from '../input/keyboard';
import { TouchSticks } from '../input/TouchSticks';
import { askToRotate } from '../orientation';
import { roomTiles } from '../room';
import { blockFrame, blockView } from '../blocks';
import { makeChargeGlow, placeChargeGlow, showBeam } from '../beamView';
import { damageLabel } from '../damageView';
import { makeReticle, placeReticle, shotBlockers, type Reticle } from '../reticle';
import { facesLeft, isMoving } from '../facing';
import { BLEED, VIEW_H, VIEW_W, ZOOM, fitCameras, uiText } from '../view';
import { drawBackdrop } from '../backdrop';

/** The room is 240 px wide; the world is 256. */
export const ROOM_OFFSET_X = 8;
const FLASH_FRAMES = 3;
const RESTART_DELAY_MS = 500;
const ROOM_FADE_MS = 150;
const ORB_RADIUS = 3.5;
const MOOD_OF_PHASE: Record<Phase, Mood> = { 1: 'cellar', 2: 'sewer', 3: 'forge', 4: 'library' };
/** Where a sound sits left to right: the room's middle is 0, its walls about ±0.7. */
const panAt = (x: number) => Math.max(-0.7, Math.min(0.7, (x / ROOM_W - 0.5) * 1.4));
const DIR_VEC: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const IDLE: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };

/** How often an online floor reports progress (and activity) to the match. */
const PROGRESS_MS = 2000;
/** Window for the second tap that confirms leaving a match. */
const LEAVE_CONFIRM_MS = 3000;
/** Ticks before a held bullet flies that it starts to pulse fast. */
const HOLD_WARN = 14;
/** More monster bullets than this on screen: the ones that end stop getting a spark, past MAX_SPARKS a frame. */
const CROWDED = 60;
const MAX_SPARKS = 3;
/** How close (world px) the player comes to an item on offer to see its card, and how far they must walk off for it to fold up again. */
const CARD_IN = 56;
const CARD_OUT = 66;
/** Where a boss's stages change, as a share of its health. */
const BOSS_STAGE_MARKS = [0.5, 0.25];

/** Something drawn for a simulation object, with an optional shadow under its feet. */
interface Body {
  sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Ellipse;
  /** The card under an item on offer (or a price tag under something for sale), how many items the player held when it was built, and whether it is the full card. */
  label?: Phaser.GameObjects.Container;
  labelFor?: number;
  labelCard?: boolean;
  /** A shot: its look and, for an enemy shot, the purple outline. */
  shot?: ShotView;
  /** The stone under a pickup on offer. */
  plinth?: Plinth;
}

/** A pickup on offer: a choice, or something for sale with coins (the sacrifice altar has its own look). */
const onOffer = (p: { kind: string; choice?: number; price?: number; pay?: string }): boolean =>
  p.kind !== 'exit' && p.kind !== 'coin' && (p.choice !== undefined || (p.price !== undefined && p.pay !== 'heart'));

export class GameScene extends Phaser.Scene {
  floor!: FloorState;
  private stepper!: (deltaMs: number) => number;
  private keys!: KeyState;
  private world!: Phaser.GameObjects.Layer;
  private ui!: Phaser.GameObjects.Layer;
  private uiCam!: Phaser.Cameras.Scene2D.Camera;
  /** Tiles and doors of the room on screen; replaced on every room change. */
  private roomView: Phaser.GameObjects.GameObject[] = [];
  /** The torches, rugs and folk of the room on screen. */
  private dress: RoomDress | null = null;
  /** What the build's mechanics look like: statuses over monsters, circling bodies, words for reactions. */
  private statusIcons!: StatusIcons;
  private orbitView!: OrbitView;
  private callouts!: Callouts;
  /** One per block of the shown room, in the same order: what is drawn and the crate health it shows. */
  private blockViews: { kind: BlockKind; hp?: number; img: Phaser.GameObjects.Image }[] = [];
  /** Whether the shown room's traps were already off at the last frame (for the button feedback). */
  private trapsWereOff = false;
  /** Boss rush: seven bosses one after the other (six shuffled, then the king). */
  private rush = false;
  /** The boss rush's difficulty (0 Normal, 1 Difícil, 2 Pesadelo). */
  private level: 0 | 1 | 2 = 0;
  /** A descent: four floors in a row. Which floor this is (1 to DESCENT_FLOORS), the seed it started with, the ticks spent on the floors above, and what the player brought down. */
  private descent?: { seed: number; n: number; ticks: number; carry?: Carry };
  /** The phase the shown room looks like (a rush room has its own), and the one the backdrop was drawn for. */
  private currentPhase: Phase = 1;
  private backdropPhase: Phase = 1;
  private backdrop: Phaser.GameObjects.Image[] = [];
  /** Which place this floor is: Porão, Esgoto or Fornalha (monsters, bosses and the room's look). */
  private phase: Phase = 1;
  /** Beams of the shown room already drawn (ids restart in every room). */
  private beamsShown = new Set<number>();
  private chargeGlow!: Phaser.GameObjects.Arc;
  private reticle!: Reticle;
  private bossFrame!: BossFrame;
  private feed!: PickupFeed;
  private mochila!: Mochila;
  private coinPill!: CoinPill;
  private strip!: ItemStrip;
  /** The Mochila is open: the floor stands still. */
  private paused = false;
  /** Combinations and sets the player has already been told about. */
  private seenSyn = new Set<string>();
  private seenSets = new Set<string>();
  private armorHearts: Phaser.GameObjects.Image[] = [];
  private lastCharge = 0;
  private closedDoors: Phaser.GameObjects.Image[] = [];
  private shownRoomId = -1;
  private bodies = new Map<number, Body>();
  private player!: Body & { sprite: Phaser.GameObjects.Sprite };
  private touch!: TouchSticks;
  private rotateNotice!: Phaser.GameObjects.Container;
  private hearts: Phaser.GameObjects.Image[] = [];
  private minimap!: Phaser.GameObjects.Graphics;
  private shownItems = 0;
  private enemyHp = new Map<number, number>();
  /** Bosses already seen in their second phase (the flash plays once). */
  private enragedIds = new Set<number>();
  /** Bosses already seen in their third stage. */
  private standIds = new Set<number>();
  /** Hazard circles on the floor, by hazard id, with the warning ticks last seen. */
  private hazardViews = new Map<number, { view: Phaser.GameObjects.Arc; warn: number; kind: string; x: number; y: number }>();
  /** Escudo's bubble around the player. */
  private shieldView!: Phaser.GameObjects.Arc;
  private lastShield = 0;
  /** Enemies seen in the air last frame (the ogre's leap): landing plays the slam. */
  private airIds = new Set<number>();
  /** The landing area drawn under a leaping ogre, by enemy id. */
  private slamRings = new Map<number, Phaser.GameObjects.Arc>();
  private flashes = new Map<number, number>();
  private lastPlayerHp = 0;
  /** Coins last frame: more is a coin picked up, fewer a purchase. */
  private lastCoins = 0;
  /** Whether the room on screen was already cleared at the last frame (for the door sound). */
  private roomWasCleared = true;
  private chargerWindup = new Set<number>();
  /** The tick of each brute's last shield block already heard. */
  private blockedSeen = new Map<number, number>();
  /** Ids of the bosses seen alive, so their death gets a bigger moment. */
  private bossIds = new Set<number>();
  private facingLeft = false;
  private ended = false;
  private online = false;
  /** Any real input since the last progress report (idle forfeits are judged from these). */
  private sawInput = false;
  /** Hits taken when the king's room was entered (the achievement needs no more by the end). */
  private kingHp?: number;
  /** Achievements this run earned, listed on the end screen. */
  private newAchievements: string[] = [];
  private rivalText?: Phaser.GameObjects.Text;
  private netText?: Phaser.GameObjects.Text;

  constructor() {
    super('GameScene');
  }

  /**
   * Training (no data): a random floor, its own end screen, back to the menu.
   * Online ({ seed, online: true }): the match's floor; progress and the final build
   * go out as game events for DuelScene, which owns the screen afterwards.
   */
  init(data: { seed?: number; online?: boolean; phase?: Phase; rush?: boolean; level?: 0 | 1 | 2; descent?: { seed: number; n: number; ticks: number; carry?: Carry } } = {}) {
    this.level = data.level ?? 0;
    this.online = data.online === true;
    this.rush = data.rush === true;
    this.descent = data.descent;
    const seed = data.seed ?? (Date.now() >>> 0);
    // Online, the match says which phase; training draws it from the seed. A boss rush
    // changes it room by room (each room says its own); a descent goes one phase deeper on each floor.
    this.phase = this.descent ? (this.descent.n as Phase) : this.rush ? 1 : data.phase ?? phaseFor('single', 0, seed);
    this.currentPhase = this.phase;
    this.backdropPhase = this.phase;
    this.floor = this.descent
      ? createDescentFloor(this.descent.seed, this.descent.n, this.descent.carry)
      : this.rush ? createRushFloor(seed, this.level) : createFloor(seed, this.phase);
    this.sawInput = false;
    this.roomWasCleared = true;
    this.chargerWindup = new Set();
    this.blockedSeen = new Map();
    this.bossIds = new Set();
    this.stepper = createStepper();
    this.roomView = [];
    this.blockViews = [];
    this.closedDoors = [];
    this.shownRoomId = -1;
    this.bodies = new Map();
    this.hearts = [];
    this.enemyHp = new Map();
    this.flashes = new Map();
    this.lastPlayerHp = this.floor.room.player.hp;
    this.facingLeft = false;
    this.ended = false;
    this.kingHp = undefined;
    this.armorHearts = [];
    this.paused = false;
    // A shield that was up when the last floor ended must not "break" when this one starts.
    this.lastShield = 0;
    // What the player brought down is not news: no card, no COMBO! for it.
    this.seenSyn = new Set(this.floor.stats.syn);
    this.seenSets = new Set(familyTrios(this.floor.items));
    this.shownItems = this.floor.items.length;
  }

  create() {
    this.lastCoins = this.floor.coins;
    this.syncMood();
    this.setUpCameras();
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as KeyState;
    this.player = {
      shadow: this.makeShadow(12),
      sprite: this.toWorld(this.add.sprite(0, 0, TEX.atlas).setOrigin(0.5, 1).setScale(artScale()).play(ANIM.playerIdle)),
    };
    this.touch = new TouchSticks(this, this.ui, this.uiCam);
    if (this.online) {
      // Top centre, over the wall: the bottom-right corner belongs to the aim stick (and,
      // on Netlify's free plan, to its badge).
      this.rivalText = this.toUi(this.add.text(VIEW_W / 2, 16, '', uiText(24, '#ffffff')).setOrigin(0.5, 0).setDepth(70));
      this.netText = this.toUi(this.add.text(VIEW_W / 2, 52, '', uiText(28, '#ff9f8a')).setOrigin(0.5, 0).setDepth(95));
      // Leaving mid-floor ends the match as a loss; DuelScene owns the room and does it.
      // Top-left under the hearts, over the wall, away from where thumbs rest; confirmed
      // by a second tap.
      const confirmLeave = createTapConfirm(LEAVE_CONFIRM_MS);
      const leave = labelButton(this, this.ui, 14, 72, 96, 44, 'Sair', () => {
        if (confirmLeave(this.time.now)) return this.game.events.emit('leave-match');
        leaveLabel.setText('De novo?');
        this.time.delayedCall(LEAVE_CONFIRM_MS, () => { if (leaveLabel.active) leaveLabel.setText('Sair'); });
      }, { fill: 0x4a2030 }).setDepth(70);
      const leaveLabel = leave.getAt(1) as Phaser.GameObjects.Text;
      this.time.addEvent({ delay: PROGRESS_MS, loop: true, callback: () => this.reportProgress() });
    } else {
      labelButton(this, this.ui, 14, VIEW_H - 62, 96, 48, 'Menu', () => this.scene.start('MenuScene')).setDepth(70);
    }
    makeArmorHearts(this);
    this.minimap = this.toUi(this.add.graphics().setDepth(60).setAlpha(0.85));
    this.coinPill = new CoinPill(this, this.ui);
    this.coinPill.setVisible(!this.rush);
    this.strip = new ItemStrip(this, this.ui);
    if (this.floor.items.length > 0) this.strip.set(this.floor.items);
    this.feed = new PickupFeed(this, this.ui);
    this.mochila = new Mochila(this, this.ui, (open) => { this.paused = open; });
    labelButton(this, this.ui, this.online ? 14 : 122, VIEW_H - 62, 160, 48, 'Mochila', () => this.toggleMochila(), { icon: backpackIcon }).setDepth(70);
    this.input.keyboard!.on('keydown-I', () => this.toggleMochila());
    this.input.keyboard!.on('keydown-ESC', () => { if (this.mochila.isOpen) this.mochila.close(); });
    // Which place this floor is, for a moment.
    if (this.rush) titleCard(this, this.ui, VIEW_H / 2 - 40, 'Boss rush', RUSH_LEVELS[this.level].name);
    else if (this.descent) titleCard(this, this.ui, VIEW_H / 2 - 40, `Descida · andar ${this.descent.n} de ${DESCENT_FLOORS}`, PHASE_NAME[this.phase]);
    else titleCard(this, this.ui, VIEW_H / 2 - 40, `Fase ${this.phase}`, PHASE_NAME[this.phase]);
    this.chargeGlow = makeChargeGlow(this, this.world);
    this.statusIcons = new StatusIcons(this, (o) => this.toWorld(o));
    this.orbitView = new OrbitView(this, (o) => this.toWorld(o), ROOM_OFFSET_X);
    this.callouts = new Callouts(this, this.world, this.ui, ROOM_OFFSET_X);
    this.reticle = makeReticle(this, this.world);
    this.bossFrame = new BossFrame(this, this.ui, BOSS_STAGE_MARKS);
    this.lastCharge = 0;
    this.shieldView = this.toWorld(this.add.circle(0, 0, 9).setFillStyle(0x8fd3ff, 0.15)
      .setStrokeStyle(1, 0x8fd3ff, 0.9).setDepth(450).setVisible(false));
    this.rotateNotice = this.makeRotateNotice();
    this.sync(IDLE);
  }

  getInput(): Input {
    const input = this.touch.active ? this.touch.read() : readKeyboard(this.keys);
    const room = this.floor.room;
    // The gas beam fires when the aim is let go, so it never gets auto-aim (the aim would never drop).
    return withAutoAim(input, room.player, room.enemies.filter((e) => !e.air), settings().autoAim && this.floor.stats.shot !== 'botijao', this.touch.active);
  }

  update(_time: number, delta: number) {
    // Only phones and tablets are asked to rotate; a tall desktop window just shows more dungeon.
    const portrait = askToRotate(this.sys.game.device.os, window.innerWidth, window.innerHeight);
    this.rotateNotice.setVisible(portrait);
    this.rivalText?.setText(String(this.registry.get('rival') ?? ''));
    this.netText?.setText(String(this.registry.get('netNotice') ?? ''));
    if (portrait || this.ended || this.paused) return;
    const input = this.getInput();
    if (isMoving(input) || input.aimX !== 0 || input.aimY !== 0) this.sawInput = true;
    const ticks = this.stepper(delta);
    // The sim only records what happened (reactions, triggers, close calls) into an array the screen gives it.
    for (let i = 0; i < ticks; i++) {
      this.floor.room.events ??= [];
      stepFloor(this.floor, input);
    }
    this.sync(input);
    const events = this.floor.room.events;
    if (events && events.length > 0) {
      this.callouts.show(events, this.floor.room.player.streak ?? 0, this.time.now);
      events.length = 0;
    }
    this.checkEnd();
  }

  /** World layer: zoomed 4x onto the 256x144 room. UI layer: unzoomed, full-resolution text. */
  private setUpCameras() {
    this.world = this.add.layer();
    this.ui = this.add.layer();
    const main = this.cameras.main;
    main.setZoom(ZOOM).ignore(this.ui);
    this.uiCam = this.cameras.add(0, 0, VIEW_W, VIEW_H).ignore(this.world);
    fitCameras(this, main, this.uiCam);
    this.backdrop = drawBackdrop(this, this.world, this.phase);
  }

  private toWorld<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.world.add(obj);
    return obj;
  }

  private toUi<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.ui.add(obj);
    return obj;
  }

  /**
   * Telegraphs: a pulsing red circle where fire will fall, a green outline where a blob
   * will land, a green pool while a puddle lasts. A circle that was about to land and is
   * gone landed: a burst and a thud.
   */
  private drawHazards(hazards: FloorState['room']['hazards'], tick: number) {
    const seen = new Set<number>();
    for (const h of hazards) {
      seen.add(h.id);
      let hv = this.hazardViews.get(h.id);
      if (!hv) {
        hv = { view: this.toWorld(this.add.circle(ROOM_OFFSET_X + h.x, h.y, h.radius).setDepth(3)), warn: h.warn, kind: h.kind, x: h.x, y: h.y };
        this.hazardViews.set(h.id, hv);
      }
      hv.warn = h.warn;
      if (h.kind === 'puddle') {
        if (this.currentPhase === 3) hv.view.setFillStyle(0xe0701c, 0.45).setStrokeStyle(1, 0x9a3a10, 0.8);
        else hv.view.setFillStyle(0x6ad04a, 0.45).setStrokeStyle(1, 0x3f8f2a, 0.8);
      } else if (h.kind === 'spit') {
        hv.view.setFillStyle(0x6ad04a, 0.12).setStrokeStyle(1, 0x6ad04a, 0.9);
      } else if (h.kind === 'trail') {
        hv.view.setFillStyle(0x7a9a3a, 0.45).setStrokeStyle(1, 0x4f6a22, 0.8);
      } else if (h.kind === 'flask') {
        hv.view.setFillStyle(0xffa020, 0.2 + 0.25 * Math.abs(Math.sin(tick / 3))).setStrokeStyle(1, 0xffc060, 0.9);
      } else {
        const pulse = 0.2 + 0.25 * Math.abs(Math.sin(tick / 3));
        hv.view.setFillStyle(0xff4030, pulse).setStrokeStyle(1, 0xff7050, 0.9);
      }
    }
    for (const [id, hv] of this.hazardViews) {
      if (seen.has(id)) continue;
      if (hv.warn <= 1 && hv.kind === 'fire') this.blast(hv.x, hv.y, 0xff8040);
      if (hv.warn <= 1 && (hv.kind === 'spit' || hv.kind === 'flask')) play('splat');
      hv.view.destroy();
      this.hazardViews.delete(id);
    }
  }

  private blast(x: number, y: number, color: number) {
    puff(this, this.world, ROOM_OFFSET_X + x, y, color, 10, 14);
    this.cameras.main.shake(120, 0.006);
    play('slam');
  }

  private makeShadow(width: number) {
    return this.toWorld(this.add.ellipse(0, 0, width, 4, 0x000000, 0.35).setDepth(50));
  }

  private makeRotateNotice() {
    const shade = this.add.rectangle(-BLEED, -BLEED, VIEW_W + 2 * BLEED, VIEW_H + 2 * BLEED, 0x1b1420, 0.92).setOrigin(0);
    const text = this.add.text(VIEW_W / 2, VIEW_H / 2, 'Gire o celular', uiText(64)).setOrigin(0.5);
    return this.toUi(this.add.container(0, 0, [shade, text]).setDepth(100).setVisible(false));
  }

  private reportProgress() {
    if (this.ended) return;
    const cleared = clearedRooms(this.floor);
    this.game.events.emit('floor-progress', { cleared, active: this.sawInput });
    this.sawInput = false;
  }

  private checkEnd() {
    const f = this.floor;
    const dead = f.room.player.hp <= 0;
    if (!f.finished && !dead) return;
    this.ended = true;
    play(dead ? 'lose' : 'win');
    // Fallen in a boss fight: the boss theme stops with it.
    if (dead) setMood(this.rush ? 'forge' : MOOD_OF_PHASE[this.phase]);
    if (dead) buzz('knockout');
    this.newAchievements = unlock(localStore(), earned(this.runFacts(dead))).map((a) => a.name);
    if (this.online) {
      this.game.events.emit('floor-done', { items: [...f.items], died: dead });
      return;
    }
    this.feed.clear();
    if (dead) this.player.sprite.stop().setFrame(FRAME.playerHit).setAlpha(0.7);
    else this.player.sprite.play(ANIM.playerIdle);
    if (this.descent) {
      this.showDescentEnd(dead);
      return;
    }
    const combos = f.stats.syn.length;
    const card = resultCard(this, this.ui, {
      title: dead ? 'Você caiu' : this.rush ? 'Boss rush completo!' : 'Andar concluído!',
      lines: this.rush ? this.rushSummary(dead).split('\n') : [itemsLine(f.items.length, combos)],
      rows: this.rush ? [] : [{ label: 'Seus itens', items: f.items }],
      chips: this.newAchievements.map((a) => `Conquista: ${a}`),
      top: 18,
    });
    const y = card.bottom;
    if (this.rush) {
      this.time.delayedCall(RESTART_DELAY_MS, () => {
        bigButton(this, this.ui, VIEW_W / 2 - 130, y + 70, 'Jogar de novo', () => this.scene.start('GameScene', { online: false, rush: true, level: this.level }));
        bigButton(this, this.ui, VIEW_W / 2 + 130, y + 70, 'Menu', () => this.scene.start('MenuScene'));
      });
      return;
    }
    // Buttons only after a short delay: lifting a thumb that was already on a stick when the
    // floor ended must not press one. Solo mode goes on to a duel against the computer.
    this.time.delayedCall(RESTART_DELAY_MS, () => {
      const items = [...f.items];
      // Duel the computer at a level of your choice; the last one picked is highlighted.
      const remembered = readBotLevel(localStore());
      this.ui.add(this.add.text(VIEW_W / 2, y + 34, 'Duelar contra o computador', { ...uiText(26, '#cfc6b8'), strokeThickness: 4 }).setOrigin(0.5).setDepth(91));
      BOT_LEVELS.forEach((level, i) => {
        bigButton(this, this.ui, VIEW_W / 2 + (i - 1) * 250, y + 96, LEVEL_LABEL[level], () => {
          saveBotLevel(localStore(), level);
          this.scene.start('SoloScene', { items, died: dead, level, phase: this.phase, lost: heartsLost(f.layout, items) });
        }, level === remembered ? 0x7a5a2a : undefined);
      });
      bigButton(this, this.ui, VIEW_W / 2, y + 172, 'Menu', () => this.scene.start('MenuScene'));
    });
  }

  /** The end of a floor of a descent: on to the next one, or the end of the run. */
  private showDescentEnd(dead: boolean) {
    const f = this.floor, d = this.descent!;
    const ticks = d.ticks + (f.finishedAt ?? f.room.tick);
    const last = d.n >= DESCENT_FLOORS;
    const combos = f.stats.syn.length;
    const card = resultCard(this, this.ui, {
      title: dead ? 'Você caiu' : last ? 'Descida completa!' : `Andar ${d.n} concluído!`,
      lines: [
        `Andar ${d.n} de ${DESCENT_FLOORS} · ${formatTime(ticks)}`,
        itemsLine(f.items.length, combos),
      ],
      rows: [{ label: 'Seus itens', items: f.items }],
      chips: this.newAchievements.map((a) => `Conquista: ${a}`),
      top: 18,
    });
    const y = card.bottom;
    // The buttons come a moment later: a thumb that was on a stick when the floor ended must not press one.
    this.time.delayedCall(RESTART_DELAY_MS, () => {
      if (dead || last) bigButton(this, this.ui, VIEW_W / 2 - 130, y + 70, 'Jogar de novo', () => this.scene.start('GameScene', { descent: { seed: Date.now() >>> 0, n: 1, ticks: 0 } }));
      else bigButton(this, this.ui, VIEW_W / 2 - 130, y + 70, 'Descer', () => this.scene.start('GameScene', { descent: { seed: d.seed, n: d.n + 1, ticks, carry: carryOf(f) } }));
      bigButton(this, this.ui, VIEW_W / 2 + 130, y + 70, 'Menu', () => this.scene.start('MenuScene'));
    });
  }

  /** What this run showed, for the achievements. */
  private runFacts(dead: boolean): RunFacts {
    const f = this.floor, p = f.room.player, l = f.layout;
    const [, , , , , shopA, shopB, sacrifice] = l.items;
    const shopOffers = l.shopId !== undefined ? 2 : 0;
    return {
      finished: f.finished && !dead,
      rush: this.rush,
      descent: this.descent !== undefined && this.descent.n >= DESCENT_FLOORS,
      level: this.level,
      ticks: f.finishedAt ?? f.room.tick,
      phase: this.phase,
      shopBought: l.shopId !== undefined ? f.items.filter((i) => i === shopA || i === shopB).length : 0,
      shopOffers,
      sacrificed: l.sacrificeId !== undefined && f.items.includes(sacrifice),
      kingNoHit: this.kingHp !== undefined && !dead && (p.taken ?? 0) === this.kingHp,
    };
  }

  /** The boss rush's result: bosses beaten, the time, and the best time (a full clear that beats it sets it). */
  private rushSummary(dead: boolean): string {
    const f = this.floor;
    const beaten = f.cleared.filter((c, i) => c && f.layout.rooms[i].kind === 'rush').length;
    const total = f.layout.rooms.length - 1;
    const ticks = f.finishedAt ?? f.room.tick;
    const time = formatTime(ticks);
    const lines = [`Chefes vencidos: ${beaten}/${total}  ·  Tempo: ${time}`];
    if (!dead) lines.push(saveIfBest(localStore(), ticks, this.level) ? 'Novo recorde!' : `Melhor tempo: ${formatTime(readBest(localStore(), this.level) ?? ticks)}`);
    else {
      const best = readBest(localStore(), this.level);
      if (best !== null) lines.push(`Melhor tempo: ${formatTime(best)}`);
    }
    return lines.join('\n');
  }

  /** The floor's music, or the boss theme while a boss room is still being fought. */
  private syncMood() {
    const f = this.floor;
    const kind = f.layout.rooms[f.roomId].kind;
    const fight = (kind === 'boss' || kind === 'rush') && !f.cleared[f.roomId];
    setMood(fight ? 'boss' : this.rush ? 'forge' : MOOD_OF_PHASE[this.phase]);
  }

  /** Replaces the tiles, doors and every room object on screen with the current room's. */
  private showRoom() {
    this.dress?.destroy();
    this.dress = null;
    for (const obj of this.roomView) obj.destroy();
    for (const hv of this.hazardViews.values()) hv.view.destroy();
    this.hazardViews.clear();
    this.enragedIds.clear();
    this.standIds.clear();
    this.airIds.clear();
    for (const ring of this.slamRings.values()) ring.destroy();
    this.slamRings.clear();
    for (const body of this.bodies.values()) {
      if (body.shot) destroyShot(body.shot);
      else body.sprite.destroy();
      body.shadow?.destroy();
      body.label?.destroy();
      body.plinth?.destroy();
    }
    this.bodies.clear();
    this.enemyHp.clear();
    this.bossIds.clear();
    this.flashes.clear();
    const f = this.floor;
    const spec = f.layout.rooms[f.roomId];
    this.currentPhase = spec.phase ?? this.phase;
    if (this.currentPhase !== this.backdropPhase) {
      for (const t of this.backdrop) t.destroy();
      this.backdrop = drawBackdrop(this, this.world, this.currentPhase);
      this.backdropPhase = this.currentPhase;
    }
    const doors = Object.fromEntries(Object.keys(spec.doors).map((d) => [d, true])) as Partial<Record<Dir, boolean>>;
    const rng = new Phaser.Math.RandomDataGenerator([`${f.layout.seed}:${f.roomId}`]);
    this.roomView = [];
    const plan = planRoom({ kind: spec.kind, doors: Object.keys(spec.doors) as Dir[], blocks: spec.blocks, seed: f.layout.seed, roomId: f.roomId, phase: this.currentPhase });
    roomTiles(ROOM_COLS, ROOM_ROWS, () => rng.frac(), doors, this.currentPhase).forEach((row, r) => row.forEach((frame, c) => {
      this.roomView.push(this.toWorld(
        this.add.image(ROOM_OFFSET_X + c * TILE, r * TILE, TEX.atlas, frame).setOrigin(0).setScale(artScale()).setDepth(0).setTint(plan.tint[r][c]),
      ));
    }));
    this.dress = new RoomDress(this, this.world, this.ui, ROOM_OFFSET_X, plan);
    this.closedDoors = (Object.keys(spec.doors) as Dir[]).map((dir) => {
      const { col, row } = DOOR_TILE[dir];
      const angle = dir === 'left' ? -90 : dir === 'right' ? 90 : dir === 'down' ? 180 : 0;
      const door = this.toWorld(this.add.image(ROOM_OFFSET_X + col * TILE + 8, row * TILE + 8, TEX.atlas, FRAME.doorClosed)
        .setDisplaySize(TILE, TILE).setAngle(angle).setDepth(1));
      this.roomView.push(door);
      return door;
    });
    this.blockViews = f.room.blocks.map((b) => this.drawBlock(b));
    this.trapsWereOff = f.room.trapsOff === true;
    this.beamsShown = new Set();
    this.shownRoomId = f.roomId;
    if ((spec.kind === 'boss' || spec.kind === 'rush') && !f.cleared[f.roomId]) this.showBossName(spec.spawns[0]?.kind);
    if (spec.spawns[0]?.kind === 'kingBoss' && !f.cleared[f.roomId]) this.kingHp = f.room.player.taken ?? 0;
  }

  /** The boss's name over the room for a couple of seconds as you walk in. */
  private showBossName(kind: EnemyKind | undefined) {
    const name = kind ? BOSS_NAME[kind] : undefined;
    if (!name) return;
    titleCard(this, this.ui, 190, 'Chefe', name, { colour: 0xd04848, hold: 1500 });
  }

  /** A small arrow on the dart trap's side that shoots, so the line of fire can be read before it fires. */
  private drawDartArrow(b: Block) {
    const [dx, dy] = DIR_VEC[b.dir!];
    const cx = ROOM_OFFSET_X + b.col * TILE + TILE / 2 + dx * (TILE / 2 + 1), cy = b.row * TILE + TILE / 2 + dy * (TILE / 2 + 1);
    const tri = this.add.triangle(cx, cy, 0, -3, 0, 3, 4, 0, 0xff6a50, 0.9).setRotation(Math.atan2(dy, dx)).setDepth(100 + b.row * TILE + TILE);
    this.roomView.push(this.toWorld(tri));
  }

  /** A block's sprite: flat ones on the floor, standing ones sorted with bodies by their bottom edge. */
  private drawBlock(b: Block) {
    const { frame, flat } = blockView(b.kind, this.currentPhase);
    const x = ROOM_OFFSET_X + b.col * TILE, top = b.row * TILE;
    const img = flat
      ? this.add.image(x, top, TEX.atlas, frame).setOrigin(0).setDepth(0.5)
      : this.add.image(x, top + TILE, TEX.atlas, frame).setOrigin(0, 1).setDepth(100 + top + TILE);
    this.roomView.push(this.toWorld(img.setScale(artScale())));
    if (b.kind === 'turret' && b.dir) this.drawDartArrow(b);
    return { kind: b.kind, hp: b.hp, img };
  }

  /**
   * A crate hit flashes; a crate broken bursts into splinters and is redrawn as debris.
   * Challenge traps: spikes rise and fall with the beat, a dart trap about to shoot glows
   * red, and pressing the button clicks, bursts and opens the chest.
   */
  private syncBlocks() {
    const room = this.floor.room;
    const blocks = room.blocks;
    const off = room.trapsOff === true;
    if (off && !this.trapsWereOff) {
      const button = blocks.find((b) => b.kind === 'button');
      if (button) puff(this, this.world, ROOM_OFFSET_X + button.col * TILE + TILE / 2, button.row * TILE + TILE / 2, 0xffe08a, 12, 16);
      play('door');
    }
    this.trapsWereOff = off;
    this.blockViews.forEach((view, i) => {
      const b = blocks[i];
      if (!b) return;
      if (b.kind !== view.kind) {
        view.img.destroy();
        this.roomView = this.roomView.filter((o) => o !== view.img);
        this.blockViews[i] = this.drawBlock(b);
        puff(this, this.world, ROOM_OFFSET_X + b.col * TILE + TILE / 2, b.row * TILE + TILE / 2, 0xb07a40, 9, 12);
        play('crack');
        return;
      }
      if (b.kind === 'spikes' || b.kind === 'button' || b.kind === 'chest') view.img.setFrame(blockFrame(b, room.tick, off, this.currentPhase));
      if (b.kind === 'turret') {
        if (!off && turretWarning(b, room.tick)) view.img.setTint(0xff5040).setTintMode(Phaser.TintModes.MULTIPLY);
        else view.img.clearTint();
      }
      if (b.hp !== undefined && view.hp !== undefined && b.hp < view.hp) {
        view.img.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
        this.time.delayedCall(60, () => { if (view.img.active) view.img.clearTint(); });
      }
      view.hp = b.hp;
    });
  }

  /** Make the sprites match the simulation: create new ids, move live ones, destroy gone ones. */
  private sync(input: Input) {
    const f = this.floor;
    if (f.roomId !== this.shownRoomId) {
      const first = this.shownRoomId === -1;
      this.showRoom();
      this.redrawMinimap();
      if (!first) this.cameras.main.fadeIn(ROOM_FADE_MS, 27, 20, 32);
    }
    const gotItem = f.items.length > this.shownItems;
    if (gotItem) {
      this.shownItems = f.items.length;
      this.onPickup(f.items[f.items.length - 1]);
      play('pickup');
    }
    const s = f.room;
    const p = s.player;
    if (f.roomId === this.shownRoomId) this.syncBlocks();
    this.minimap.setAlpha(minimapAlpha([p, ...s.enemies, ...s.pickups]));
    for (const door of this.closedDoors) door.setVisible(!f.cleared[f.roomId]);
    if (f.cleared[f.roomId] && !this.roomWasCleared && f.roomId === this.shownRoomId) play('clear');
    this.syncMood();
    if (f.coins > this.lastCoins) play('coin');
    else if (f.coins < this.lastCoins) play('buy');
    this.lastCoins = f.coins;
    this.roomWasCleared = f.cleared[f.roomId];

    if (p.hp < this.lastPlayerHp) {
      this.cameras.main.shake(80, 0.004).flash(110, 255, 40, 40);
      play('hurt');
      if (p.hp > 0) buzz('hurt');
    } else if (p.hp > this.lastPlayerHp && !gotItem) {
      play('heart');
    }
    this.lastPlayerHp = p.hp;
    if (p.hp > 0) {
      this.facingLeft = facesLeft(input, this.facingLeft);
      const anim = isMoving(input) ? ANIM.playerRun : ANIM.playerIdle;
      if (this.player.sprite.anims.currentAnim?.key !== anim) this.player.sprite.play(anim);
    }
    const blinkOff = p.invuln > 0 && Math.floor(s.tick / 3) % 2 === 1;
    this.place(this.player, p.x, p.y, PLAYER_RADIUS);
    this.player.sprite.setFlipX(this.facingLeft).setAlpha(p.hp <= 0 ? 0.7 : blinkOff ? 0.25 : 1);
    this.syncHearts(p.hp, f.stats.maxHp, p.armor ?? 0);
    this.coinPill.set(f.coins);
    const shieldUp = p.shield === 1;
    this.shieldView.setPosition(ROOM_OFFSET_X + p.x, p.y - 2).setVisible(shieldUp && p.hp > 0);
    if (this.lastShield === 1 && !shieldUp) play('shield');
    this.lastShield = shieldUp ? 1 : 0;

    const live = new Set<number>();
    for (const e of s.enemies) {
      live.add(e.id);
      const radius = ENEMY[e.kind].radius;
      const body = this.bodyFor(e.id, () => ({
        shadow: this.makeShadow(radius * 2 + 2),
        sprite: this.toWorld(this.add.sprite(0, 0, TEX.atlas).setOrigin(0.5, 1).setScale(artScale()).play(e.kind)),
      }));
      this.place(body, e.x, e.y, radius);
      // A brute shows which way its shield faces; everything else looks at the player.
      body.sprite.setFlipX(e.kind === 'brute' ? e.vx < 0 : p.x < e.x);
      const before = this.enemyHp.get(e.id);
      if (before !== undefined && e.hp < before) {
        this.flashes.set(e.id, FLASH_FRAMES);
        play('hit', panAt(e.x));
        this.floatDamage(e.x, e.y - radius - 14, before - e.hp, isBoss(e.kind));
      }
      if (e.blockedAt !== undefined && this.blockedSeen.get(e.id) !== e.blockedAt) {
        this.blockedSeen.set(e.id, e.blockedAt);
        play('clang');
      }
      if (isBoss(e.kind)) this.bossIds.add(e.id);
      // A boss warns before each attack (its `tele` counts the ticks left); the others by their wind-up frame.
      const boss = isBoss(e.kind);
      const windingUp = boss ? (e.tele ?? 0) > 0 : WINDUP_PHASE[e.kind] === e.phase;
      if (boss || e.kind === 'charger' || e.kind === 'wogol' || e.kind === 'drowned') {
        if (windingUp && !this.chargerWindup.has(e.id)) play(boss ? 'warn' : 'dash');
        if (windingUp) this.chargerWindup.add(e.id);
        else this.chargerWindup.delete(e.id);
      }
      if (e.enraged && !this.enragedIds.has(e.id)) {
        // Second phase: a flash, a shake and a roar, once.
        this.enragedIds.add(e.id);
        this.flashes.set(e.id, FLASH_FRAMES * 4);
        this.cameras.main.shake(220, 0.008);
        play('enrage');
      }
      if (e.lastStand && !this.standIds.has(e.id)) {
        // Third stage: a harder flash and shake, once.
        this.standIds.add(e.id);
        this.flashes.set(e.id, FLASH_FRAMES * 6);
        this.cameras.main.flash(120, 255, 90, 60).shake(320, 0.012);
        play('stage');
      }
      // A boss in the air is leaping and has a landing ring; a mud heap under the floor or a
      // hopping chort is just see-through or a little off the ground.
      const leaps = e.air === true && boss;
      if (this.airIds.has(e.id) && !leaps) this.blast(e.x, e.y, 0xb08060);
      if (leaps) this.airIds.add(e.id);
      else this.airIds.delete(e.id);
      // The real landing area of Salto Esmagador, pulsing like the fire circles.
      let ring = this.slamRings.get(e.id);
      if (leaps && !ring) {
        ring = this.toWorld(this.add.circle(0, 0, SLAM_RADIUS).setDepth(3));
        this.slamRings.set(e.id, ring);
      }
      if (leaps && ring) {
        ring.setPosition(ROOM_OFFSET_X + e.x, e.y)
          .setFillStyle(0xff4030, 0.2 + 0.25 * Math.abs(Math.sin(s.tick / 3))).setStrokeStyle(1, 0xff7050, 0.9);
      } else if (ring) {
        ring.destroy();
        this.slamRings.delete(e.id);
      }
      if (leaps) {
        // Salto Esmagador: the ogre is up in the air; its shadow (the landing spot) grows as it falls.
        const left = Math.max(0, e.timer) / OGRE_AIR;
        body.sprite.setY(body.sprite.y - 40 * Math.sin(Math.PI * left)).setAlpha(0.35);
        body.shadow?.setScale(1.6 - 0.6 * left).setAlpha(0.6);
      } else if (e.air && e.kind === 'mud') {
        // Under the floor: only a faint shape moving.
        body.sprite.setAlpha(0.3);
        body.shadow?.setAlpha(0.2);
      } else if (e.air) {
        // A chort's hop: a short arc off the ground.
        const progress = 1 - Math.max(0, e.timer) / CHORT_HOP;
        body.sprite.setY(body.sprite.y - 14 * Math.sin(Math.PI * progress));
        body.shadow?.setScale(1).setAlpha(1);
      } else {
        body.sprite.setAlpha(1);
        body.shadow?.setScale(1).setAlpha(1);
      }
      this.enemyHp.set(e.id, e.hp);
      const statuses = statusesOf(e.fx);
      const flash = this.flashes.get(e.id) ?? 0;
      if (flash > 0) {
        body.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
        this.flashes.set(e.id, flash - 1);
      } else if (boss && (e.hold ?? 0) > 0) {
        // A boss gathering itself between stages takes no damage: it shimmers pale blue, so shots that vanish into it make sense.
        if (Math.floor(s.tick / 3) % 2 === 0) body.sprite.setTint(0x8fc8ff).setTintMode(Phaser.TintModes.MULTIPLY);
        else body.sprite.clearTint();
      } else if (windingUp && boss) {
        // A boss about to attack blinks white, quickly, so it cannot be missed.
        if (Math.floor(s.tick / 3) % 2 === 0) body.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
        else body.sprite.setTint(0xff6060).setTintMode(Phaser.TintModes.MULTIPLY);
      } else if (windingUp) {
        body.sprite.setTint(0xff6060).setTintMode(Phaser.TintModes.MULTIPLY);
      } else if (statusTint(statuses) !== undefined) {
        body.sprite.setTint(statusTint(statuses)!).setTintMode(Phaser.TintModes.MULTIPLY);
      } else {
        body.sprite.clearTint();
      }
      // A frozen monster stands still in its frame.
      const anims = (body.sprite as Phaser.GameObjects.Sprite).anims;
      const frozen = statuses[0] === 'frozen';
      if (frozen && !anims.isPaused) anims.pause();
      else if (!frozen && anims.isPaused) anims.resume();
      this.statusIcons.show(e.id, ROOM_OFFSET_X + e.x, body.sprite.y - body.sprite.displayHeight, statuses, this.time.now);
    }
    this.orbitView.update(s.tick, p, p.hp > 0 ? f.stats.orbit : 0, orbitColor(f.stats));
    for (const b of s.bullets) {
      live.add(b.id);
      const body = this.bodyFor(b.id, () => {
        play('shoot');
        const shot = makeShot(this, shotLook(this.floor.items), false, (o) => this.toWorld(o));
        return { sprite: shot.img, shot };
      });
      placeShot(body.shot!, ROOM_OFFSET_X + b.x, b.y, (b.radius + 1.5) / ORB_RADIUS, this.time.now);
    }
    for (const b of s.beams) {
      if (this.beamsShown.has(b.id)) continue;
      this.beamsShown.add(b.id);
      showBeam(this, this.world, b, ROOM_OFFSET_X, b.id);
    }
    this.drawBossBar(s.enemies);
    placeReticle(this.reticle, p.hp > 0 && !this.ended ? p : null, input.aimX, input.aimY, f.stats, shotBlockers(s.blocks), ROOM_OFFSET_X);
    this.lastCharge = placeChargeGlow(this.chargeGlow, ROOM_OFFSET_X + p.x, p.y - 2, p.hp > 0 ? p.charge ?? 0 : 0, this.time.now, this.lastCharge);
    const newEnemyShots = s.enemyBullets.filter((b) => !this.bodies.has(b.id)).length;
    if (newEnemyShots >= 6) play('bossBurst');
    else if (newEnemyShots > 0) play('enemyShoot');
    this.drawHazards(s.hazards, s.tick);
    for (const b of s.enemyBullets) {
      live.add(b.id);
      const look = b.look ?? 'enemy';
      const body = this.bodyFor(b.id, () => {
        const shot = makeShot(this, look, true, (o) => this.toWorld(o));
        return { sprite: shot.img, shot };
      });
      // A bullet that hangs in place pulses, faster as the moment it flies at you gets near.
      const pulse = b.hold ? 1 + 0.22 * Math.sin(this.time.now / (b.hold.t < HOLD_WARN ? 28 : 75)) : 1;
      // A dart is drawn as long as a shot (its hit circle is small, the dart is not).
      placeShot(body.shot!, ROOM_OFFSET_X + b.x, b.y, (look === 'dart' ? 1 : b.radius / ORB_RADIUS) * pulse, this.time.now);
    }
    const bob = Math.sin(s.tick / 6) * 1.5;
    for (const pick of s.pickups) {
      live.add(pick.id);
      const body = this.bodyFor(pick.id, () => {
        if (pick.kind === 'exit') return { sprite: this.toWorld(this.add.image(0, 0, TEX.atlas, FRAME.exit).setScale(artScale()).setDepth(2)) };
        const frame = pick.kind === 'coin' ? COIN_FRAME : pick.kind === 'heart' ? FRAME.heartFull : ITEM_FRAME[pick.item!];
        const offer = onOffer(pick);
        return {
          shadow: offer ? undefined : this.makeShadow(10),
          plinth: offer ? new Plinth(this, this.world, ROOM_OFFSET_X, pick.x, pick.y, { gold: pick.choice !== undefined, shaft: pick.choice !== undefined }) : undefined,
          sprite: this.toWorld(this.add.image(0, 0, TEX.atlas, frame).setScale(artScale())),
        };
      });
      this.syncLabel(body, pick);
      if (pick.kind === 'exit') {
        body.sprite.setPosition(ROOM_OFFSET_X + pick.x, pick.y);
      } else {
        body.sprite.setPosition(ROOM_OFFSET_X + pick.x, pick.y - 4 + bob).setDepth(100 + pick.y);
        body.shadow?.setPosition(ROOM_OFFSET_X + pick.x, pick.y + 4);
        body.plinth?.update(this.time.now);
      }
    }
    this.dress?.update(this.time.now, {
      px: p.x, py: p.y, coins: f.coins,
      offers: s.pickups
        .filter((o) => o.kind !== 'exit' && o.kind !== 'coin' && (o.choice !== undefined || o.price !== undefined))
        .map((o) => ({ ...o, price: priceShown(f.stats, o)?.amount })),
    });
    let sparks = 0;
    for (const [id, body] of this.bodies) {
      if (live.has(id)) continue;
      if (this.enemyHp.has(id)) {
        play('enemyDie', panAt(body.sprite.x - ROOM_OFFSET_X));
        // Bigger monsters burst bigger.
        const h = body.sprite.displayHeight;
        // The killing blow: the sim already removed the enemy, so show what health it had left (at least that much was dealt).
        const left = this.enemyHp.get(id);
        if (left !== undefined && left > 0) this.floatDamage(body.sprite.x - ROOM_OFFSET_X, body.sprite.y - h - 4, left, this.bossIds.has(id));
        puff(this, this.world, body.sprite.x, body.sprite.y - h / 2, 0xc8f5b0, 6 + Math.round(h / 4), 8 + h / 3);
        if (this.bossIds.has(id)) {
          // A boss falls with a flash, a long shake and a burst of its own colour.
          this.cameras.main.flash(140, 255, 245, 220).shake(380, 0.012);
          puff(this, this.world, body.sprite.x, body.sprite.y - 8, 0xffe08a, 26, 34);
          play('bossDie');
        }
      }
      // A shot goes with its outline (a leftover purple outline would read as a live threat), and a spark where it ended.
      if (body.shot) {
        // With the screen full of bullets, only a few of the ones that end get a spark.
        if (s.enemyBullets.length <= CROWDED || sparks++ < MAX_SPARKS) puff(this, this.world, body.sprite.x, body.sprite.y, 0xffffff, 4, 5);
        destroyShot(body.shot);
      }
      else body.sprite.destroy();
      body.shadow?.destroy();
      body.label?.destroy();
      body.plinth?.destroy();
      this.bodies.delete(id);
      this.enemyHp.delete(id);
      this.flashes.delete(id);
    }
    this.statusIcons.keepOnly(live);
  }

  /** The floor so far in the top-right corner: linked rooms, a picture on the special ones, the player's room ringed. */
  private redrawMinimap() {
    drawMinimap(this.minimap, minimapCells(this.floor), minimapLinks(this.floor));
  }

  /** A picked-up item: its card, a toast for every combination or set it completed, and the strip of items held. */
  private onPickup(id: ItemId) {
    const f = this.floor;
    this.feed.item(id);
    for (const sid of f.stats.syn) {
      if (this.seenSyn.has(sid)) continue;
      this.seenSyn.add(sid);
      const syn = SYNERGY_BY_ID.get(sid);
      if (syn) this.feed.combo(syn);
    }
    for (const fam of familyTrios(f.items)) {
      if (this.seenSets.has(fam)) continue;
      this.seenSets.add(fam);
      this.feed.set(fam);
    }
    if (ITEMS[id].rare) this.cameras.main.flash(180, 255, 224, 138);
    this.strip.set(f.items);
    // A map item shows the rest of the floor at once.
    this.redrawMinimap();
  }

  private toggleMochila() {
    if (this.ended) return;
    if (this.mochila.isOpen) this.mochila.close();
    else this.mochila.open([...this.floor.items], [...this.floor.stats.syn], familyTrios(this.floor.items));
  }

  /** The card under an item on offer, or the price tag under something for sale; rebuilt when the player's items change (its hint depends on them). */
  private syncLabel(body: Body, pick: FloorState['room']['pickups'][number]) {
    const offered = pick.kind === 'item' && (pick.choice !== undefined || pick.price !== undefined);
    if (!offered && !(pick.price !== undefined && pick.kind !== 'exit')) return;
    const held = this.floor.items.length;
    // The full card (name, joke, price) shows when you stand near; from afar only the price hangs there.
    const me = this.floor.room.player;
    const card = pick.item !== undefined && Math.hypot(me.x - pick.x, me.y - pick.y) < (body.labelCard ? CARD_OUT : CARD_IN);
    if (body.label && body.labelFor === held && body.labelCard === card) return;
    body.label?.destroy();
    body.label = undefined;
    const x = (ROOM_OFFSET_X + pick.x) * ZOOM, y = (pick.y + 14) * ZOOM;
    const price = priceShown(this.floor.stats, pick);
    if (card && pick.item) {
      const fresh = newCombos(this.floor.items, pick.item);
      const combos = { good: fresh.filter((c) => c.good).length, bad: fresh.filter((c) => !c.good).length };
      body.label = this.toUi(itemCard(this, pick.item, x, y, { price, combos })).setDepth(65);
    } else if (price) {
      body.label = this.toUi(priceTag(this, price, x, y)).setDepth(65);
    }
    body.labelFor = held;
    body.labelCard = card;
  }

  /** One heart per two hit points of max health; rebuilt when max health changes. */
  /** A damage number that rises and fades above the enemy (bigger on a boss). */
  private floatDamage(x: number, y: number, amount: number, big: boolean) {
    const text = this.toUi(this.add.text((ROOM_OFFSET_X + x) * ZOOM, y * ZOOM, damageLabel(amount), uiText(big ? 30 : 22, big ? '#ffd24a' : '#ffffff')).setOrigin(0.5).setDepth(80));
    this.tweens.add({ targets: text, y: text.y - 46, alpha: 0, duration: 520, onComplete: () => text.destroy() });
  }

  /** The boss's frame at the top while one is alive in the room. */
  private drawBossBar(enemies: FloorState['room']['enemies']) {
    const boss = enemies.find((e) => isBoss(e.kind) && e.hp > 0);
    this.bossFrame.update(boss && {
      name: BOSS_NAME[boss.kind] ?? '', hp: boss.hp, max: boss.maxHp ?? ENEMY[boss.kind].hp, stage: boss.lastStand ? 3 : boss.enraged ? 2 : 1,
    });
  }

  /** One heart per two hit points of max health, then one blue heart per two points of armor. */
  private syncHearts(hp: number, maxHp: number, armor: number) {
    const count = Math.ceil(maxHp / 2);
    if (this.hearts.length !== count) {
      for (const h of this.hearts) h.destroy();
      this.hearts = [];
      this.armorHearts.splice(0).forEach((h) => h.destroy());
      for (let i = 0; i < count; i++) {
        this.hearts.push(this.toWorld(
          this.add.image(ROOM_OFFSET_X + 3 + i * 14, 2, TEX.atlas, FRAME.heartFull).setOrigin(0).setScale(artScale()).setDepth(500),
        ));
      }
    }
    this.hearts.forEach((heart, i) => {
      const left = hp - i * 2;
      heart.setFrame(left >= 2 ? FRAME.heartFull : left === 1 ? FRAME.heartHalf : FRAME.heartEmpty);
    });
    const at = (slot: number, step: number) => ROOM_OFFSET_X + 3 + slot * step;
    syncArmorRow(this, (o) => this.toWorld(o), this.armorHearts, armor, count, (slot) => at(slot, HEART_STEP));
    layoutHearts(this.hearts, this.armorHearts, at);
  }

  /** Feet on the floor at the bottom of the collision circle; deeper rows draw in front. */
  private place(body: Body, x: number, y: number, radius: number) {
    const feetY = y + radius;
    body.sprite.setPosition(ROOM_OFFSET_X + x, feetY + 1).setDepth(100 + feetY);
    body.shadow?.setPosition(ROOM_OFFSET_X + x, feetY);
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
