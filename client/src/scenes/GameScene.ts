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
  PHASE_NAME,
  phaseFor,
  type Phase,
  createFloor,
  turretWarning,
  createStepper,
  stepFloor,
  DOOR_TILE,
  ENEMY,
  FLOOR_GRID,
  ITEMS,
  OGRE_AIR,
  PLAYER_RADIUS,
  SLAM_RADIUS,
  ROOM_COLS,
  ROOM_ROWS,
  TILE,
  type Block,
  type BlockKind,
  type Dir,
  type EnemyKind,
  type FloorState,
  type Input,
  type ItemId,
  RUSH_LEVELS, heartsLost } from '@simplegame/shared';
import { minimapAlpha, minimapCells } from '../hud';
import { play } from '../sfx';
import { puff } from '../fx';
import { onTap } from '../press';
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
import { destroyShot, makeShot, placeShot, type ShotView } from '../shotView';
import { shotLook } from '../shots';
import { readKeyboard, type KeyState } from '../input/keyboard';
import { TouchSticks } from '../input/TouchSticks';
import { askToRotate } from '../orientation';
import { roomTiles } from '../room';
import { blockFrame, blockView } from '../blocks';
import { makeChargeGlow, placeChargeGlow, showBeam } from '../beamView';
import { bossBarFill, damageLabel } from '../damageView';
import { makeReticle, placeReticle, shotBlockers, type Reticle } from '../reticle';
import { facesLeft, isMoving } from '../facing';
import { BLEED, VIEW_H, VIEW_W, WORLD_W, ZOOM, fitCameras, uiText } from '../view';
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

const BANNER_MS = 2500;
/** How often an online floor reports progress (and activity) to the match. */
const PROGRESS_MS = 2000;
/** Window for the second tap that confirms leaving a match. */
const LEAVE_CONFIRM_MS = 3000;
/** Bosses that leap (untouchable in the air, a slam on landing): drawn with the landing ring and the dash cue. */
const LEAPERS: ReadonlySet<EnemyKind> = new Set<EnemyKind>(['ogre', 'crocodilo', 'forjador']);
const MAP_CELL_W = 24;
const MAP_CELL_H = 16;
const MAP_GAP = 4;
const MAP_COLOUR: Record<string, number> = {
  start: 0xcfc6b8, normal: 0xcfc6b8, item: 0xf2c14e, boss: 0xd04848, challenge: 0xb070e0, rush: 0xd04848,
  shop: 0x5fc88a, sacrifice: 0xd06090,
};

const itemsLine = (items: ItemId[]) =>
  items.length ? `Itens: ${items.map((id) => ITEMS[id].name).join(', ')}` : 'Nenhum item';

/** Something drawn for a simulation object, with an optional shadow under its feet. */
interface Body {
  sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Ellipse;
  /** Name and description under an item the player chooses between. */
  label?: Phaser.GameObjects.Text;
  /** A shot: its look and, for an enemy shot, the purple outline. */
  shot?: ShotView;
}

export class GameScene extends Phaser.Scene {
  floor!: FloorState;
  private stepper!: (deltaMs: number) => number;
  private keys!: KeyState;
  private world!: Phaser.GameObjects.Layer;
  private ui!: Phaser.GameObjects.Layer;
  private uiCam!: Phaser.Cameras.Scene2D.Camera;
  /** Tiles and doors of the room on screen; replaced on every room change. */
  private roomView: Phaser.GameObjects.GameObject[] = [];
  /** One per block of the shown room, in the same order: what is drawn and the crate health it shows. */
  private blockViews: { kind: BlockKind; hp?: number; img: Phaser.GameObjects.Image }[] = [];
  /** Whether the shown room's traps were already off at the last frame (for the button feedback). */
  private trapsWereOff = false;
  /** Boss rush: seven bosses one after the other (six shuffled, then the king). */
  private rush = false;
  /** The boss rush's difficulty (0 Normal, 1 Difícil, 2 Pesadelo). */
  private level: 0 | 1 | 2 = 0;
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
  private bossBar!: Phaser.GameObjects.Graphics;
  private bossLabel!: Phaser.GameObjects.Text;
  private lastCharge = 0;
  private closedDoors: Phaser.GameObjects.Image[] = [];
  private shownRoomId = -1;
  private bodies = new Map<number, Body>();
  private player!: Body & { sprite: Phaser.GameObjects.Sprite };
  private touch!: TouchSticks;
  private rotateNotice!: Phaser.GameObjects.Container;
  private hearts: Phaser.GameObjects.Image[] = [];
  private minimap!: Phaser.GameObjects.Graphics;
  /** Coins picked up, under the minimap (floors only). */
  private coinText!: Phaser.GameObjects.Text;
  private banner?: Phaser.GameObjects.Container;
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
  init(data: { seed?: number; online?: boolean; phase?: Phase; rush?: boolean; level?: 0 | 1 | 2 } = {}) {
    this.level = data.level ?? 0;
    this.online = data.online === true;
    this.rush = data.rush === true;
    const seed = data.seed ?? (Date.now() >>> 0);
    // Online, the match says which phase; training draws it from the seed. A boss rush
    // changes it room by room (each room says its own).
    this.phase = this.rush ? 1 : data.phase ?? phaseFor('single', 0, seed);
    this.currentPhase = this.phase;
    this.backdropPhase = this.phase;
    this.floor = this.rush ? createRushFloor(seed, this.level) : createFloor(seed, this.phase);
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
    this.banner = undefined;
    this.shownItems = 0;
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
      const leave = this.toUi(this.add.text(6, 74, 'Sair', uiText(24, '#ffffff'))
        .setOrigin(0, 0).setPadding(10).setDepth(70).setInteractive());
      onTap(leave, () => {
        if (confirmLeave(this.time.now)) return this.game.events.emit('leave-match');
        leave.setText('Toque de novo para sair');
        this.time.delayedCall(LEAVE_CONFIRM_MS, () => { if (leave.active) leave.setText('Sair'); });
      });
      this.time.addEvent({ delay: PROGRESS_MS, loop: true, callback: () => this.reportProgress() });
    } else {
      const menu = this.toUi(this.add.text(16, VIEW_H - 16, 'Menu', uiText(26, '#ffffff')).setOrigin(0, 1).setDepth(70).setInteractive());
      onTap(menu, () => this.scene.start('MenuScene'));
    }
    this.minimap = this.toUi(this.add.graphics().setDepth(60).setAlpha(0.85));
    this.coinText = this.toUi(this.add.text(VIEW_W - 16, 52 + FLOOR_GRID * (MAP_CELL_H + MAP_GAP) + 4, '', uiText(26, '#ffe08a')).setOrigin(1, 0).setDepth(60).setVisible(!this.rush));
    // Which place this floor is, for a moment.
    const title = this.toUi(this.add.text(VIEW_W / 2, VIEW_H / 2 - 40, this.rush ? `Boss rush · ${RUSH_LEVELS[this.level].name}` : `Fase ${this.phase} · ${PHASE_NAME[this.phase]}`, uiText(72)).setOrigin(0.5).setDepth(88));
    this.tweens.add({ targets: title, alpha: 0, delay: 1400, duration: 500, onComplete: () => title.destroy() });
    this.chargeGlow = makeChargeGlow(this, this.world);
    this.reticle = makeReticle(this, this.world);
    this.bossBar = this.toUi(this.add.graphics().setDepth(72));
    this.bossLabel = this.toUi(this.add.text(VIEW_W / 2, 42, '', uiText(24, '#ffffff')).setOrigin(0.5, 0).setDepth(73));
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
    if (portrait || this.ended) return;
    const input = this.getInput();
    if (isMoving(input) || input.aimX !== 0 || input.aimY !== 0) this.sawInput = true;
    const ticks = this.stepper(delta);
    for (let i = 0; i < ticks; i++) stepFloor(this.floor, input);
    this.sync(input);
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
    this.banner?.destroy();
    if (dead) this.player.sprite.stop().setFrame(FRAME.playerHit).setAlpha(0.7);
    else this.player.sprite.play(ANIM.playerIdle);
    this.ui.add([
      this.add.rectangle(-BLEED, -BLEED, VIEW_W + 2 * BLEED, VIEW_H + 2 * BLEED, 0x1b1420, 0.55).setOrigin(0).setDepth(90),
      this.add.text(VIEW_W / 2, VIEW_H / 2 - 60, dead ? 'Você caiu' : this.rush ? 'Boss rush completo!' : 'Andar concluído!', uiText(72)).setOrigin(0.5).setDepth(91),
      this.add.text(VIEW_W / 2, VIEW_H / 2 + 20, this.rush ? this.rushSummary(dead) : itemsLine(f.items), uiText(30, '#ffffff'))
        .setOrigin(0.5).setDepth(91).setWordWrapWidth(VIEW_W - 120).setAlign('center'),
      this.add.text(VIEW_W / 2, 26, this.newAchievements.length ? `Conquista: ${this.newAchievements.join(', ')}` : '', uiText(30, '#ffe08a'))
        .setOrigin(0.5, 0).setDepth(91),
    ]);
    if (this.rush) {
      this.time.delayedCall(RESTART_DELAY_MS, () => {
        this.endButton(VIEW_W / 2 - 170, VIEW_H / 2 + 130, 'Jogar de novo', () => this.scene.start('GameScene', { online: false, rush: true, level: this.level }));
        this.endButton(VIEW_W / 2 + 170, VIEW_H / 2 + 130, 'Menu', () => this.scene.start('MenuScene'));
      });
      return;
    }
    // Buttons only after a short delay: lifting a thumb that was already on a stick when the
    // floor ended must not press one. Solo mode goes on to a duel against the computer.
    this.time.delayedCall(RESTART_DELAY_MS, () => {
      const items = [...f.items];
      // Duel the computer at a level of your choice; the last one picked is highlighted.
      const remembered = readBotLevel(localStore());
      this.ui.add(this.add.text(VIEW_W / 2, VIEW_H / 2 + 70, 'Duelar contra o computador:', uiText(28, '#cfc6b8')).setOrigin(0.5).setDepth(91));
      BOT_LEVELS.forEach((level, i) => {
        const b = this.endButton(VIEW_W / 2 + (i - 1) * 230, VIEW_H / 2 + 130, LEVEL_LABEL[level], () => {
          saveBotLevel(localStore(), level);
          this.scene.start('SoloScene', { items, died: dead, level, phase: this.phase, lost: heartsLost(f.layout, items) });
        });
        if (level === remembered) b.setBackgroundColor('#7a5a2a');
      });
      this.endButton(VIEW_W / 2, VIEW_H / 2 + 215, 'Menu', () => this.scene.start('MenuScene'));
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

  private endButton(x: number, y: number, label: string, handler: () => void): Phaser.GameObjects.Text {
    const b = this.toUi(this.add.text(x, y, label, uiText(34, '#ffe08a')).setOrigin(0.5).setDepth(92)
      .setPadding(24, 12).setBackgroundColor('#3b2a3a').setInteractive({ useHandCursor: true }));
    onTap(b, () => {
      play('click');
      handler();
    });
    return b;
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
    roomTiles(ROOM_COLS, ROOM_ROWS, () => rng.frac(), doors, this.currentPhase).forEach((row, r) => row.forEach((frame, c) => {
      this.roomView.push(this.toWorld(
        this.add.image(ROOM_OFFSET_X + c * TILE, r * TILE, TEX.atlas, frame).setOrigin(0).setScale(artScale()).setDepth(0),
      ));
    }));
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
    const card = this.toUi(this.add.text(VIEW_W / 2, 150, name, uiText(64)).setOrigin(0.5).setDepth(85));
    this.tweens.add({ targets: card, alpha: 0, delay: 1600, duration: 400, onComplete: () => card.destroy() });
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
      this.drawMinimap();
      if (!first) this.cameras.main.fadeIn(ROOM_FADE_MS, 27, 20, 32);
    }
    const gotItem = f.items.length > this.shownItems;
    if (gotItem) {
      this.shownItems = f.items.length;
      this.showBanner(f.items[f.items.length - 1]);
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
    this.syncHearts(p.hp, f.stats.maxHp);
    this.coinText.setText(`Moedas: ${f.coins}`);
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
      const windingUp = WINDUP_PHASE[e.kind] === e.phase;
      if (e.kind === 'charger' || LEAPERS.has(e.kind) || e.kind === 'wogol' || e.kind === 'drowned') {
        if (windingUp && !this.chargerWindup.has(e.id)) play('dash');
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
      // Only the big leapers (the ogre, Capetão) have a landing ring; a mud heap under the floor or a
      // hopping chort is just see-through or a little off the ground.
      const leaps = e.air === true && (LEAPERS.has(e.kind) || e.kind === 'chortBoss');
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
      const flash = this.flashes.get(e.id) ?? 0;
      if (flash > 0) {
        body.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
        this.flashes.set(e.id, flash - 1);
      } else if (windingUp) {
        body.sprite.setTint(0xff6060).setTintMode(Phaser.TintModes.MULTIPLY);
      } else {
        body.sprite.clearTint();
      }
    }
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
      const body = this.bodyFor(b.id, () => {
        const shot = makeShot(this, b.look === 'dart' ? 'dart' : 'enemy', true, (o) => this.toWorld(o));
        return { sprite: shot.img, shot };
      });
      // A dart is drawn as long as a shot (its hit circle is small, the dart is not).
      placeShot(body.shot!, ROOM_OFFSET_X + b.x, b.y, b.look === 'dart' ? 1 : b.radius / ORB_RADIUS, this.time.now);
    }
    const bob = Math.sin(s.tick / 6) * 1.5;
    for (const pick of s.pickups) {
      live.add(pick.id);
      const body = this.bodyFor(pick.id, () => {
        if (pick.kind === 'exit') return { sprite: this.toWorld(this.add.image(0, 0, TEX.atlas, FRAME.exit).setScale(artScale()).setDepth(2)) };
        const frame = pick.kind === 'coin' ? COIN_FRAME : pick.kind === 'heart' ? FRAME.heartFull : ITEM_FRAME[pick.item!];
        const body: Body = { shadow: this.makeShadow(10), sprite: this.toWorld(this.add.image(0, 0, TEX.atlas, frame).setScale(artScale())) };
        // A choice shows what it does before the player commits to it.
        if (pick.kind === 'item' && pick.choice !== undefined) {
          const item = ITEMS[pick.item!];
          body.label = this.toUi(this.add.text((ROOM_OFFSET_X + pick.x) * ZOOM, (pick.y + 14) * ZOOM, `${item.name}\n${item.text}`, uiText(22, '#ffffff'))
            .setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(300).setDepth(65));
        }
        // A shop or sacrifice price shows under the thing for sale, in what it costs.
        if (pick.price !== undefined) {
          const cost = pick.pay === 'heart' ? 'um contêiner de coração' : `${pick.price} moedas`;
          const name = pick.item ? `${ITEMS[pick.item].name}
${ITEMS[pick.item].text}
` : '';
          body.label = this.toUi(this.add.text((ROOM_OFFSET_X + pick.x) * ZOOM, (pick.y + 14) * ZOOM, `${name}${cost}`, uiText(pick.item ? 20 : 24, pick.pay === 'heart' ? '#ff9f8a' : '#ffe08a'))
            .setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(300).setDepth(65));
        }
        return body;
      });
      if (pick.kind === 'exit') {
        body.sprite.setPosition(ROOM_OFFSET_X + pick.x, pick.y);
      } else {
        body.sprite.setPosition(ROOM_OFFSET_X + pick.x, pick.y - 4 + bob).setDepth(100 + pick.y);
        body.shadow?.setPosition(ROOM_OFFSET_X + pick.x, pick.y + 4);
      }
    }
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
        puff(this, this.world, body.sprite.x, body.sprite.y, 0xffffff, 4, 5);
        destroyShot(body.shot);
      }
      else body.sprite.destroy();
      body.shadow?.destroy();
      body.label?.destroy();
      this.bodies.delete(id);
      this.enemyHp.delete(id);
      this.flashes.delete(id);
    }
  }

  /** Seen rooms in the top-right corner: current room outlined, item room yellow, boss red. */
  private drawMinimap() {
    // Anchored to the whole floor grid, so rooms never shift as new ones are discovered.
    const cells = minimapCells(this.floor);
    const minGx = 0, minGy = 0;
    const stepX = MAP_CELL_W + MAP_GAP, stepY = MAP_CELL_H + MAP_GAP;
    const left = VIEW_W - 16 - FLOOR_GRID * stepX + MAP_GAP;
    const top = 52;
    const g = this.minimap.clear();
    for (const c of cells) {
      const x = left + (c.gx - minGx) * stepX, y = top + (c.gy - minGy) * stepY;
      g.fillStyle(0x1b1420, 0.8).fillRect(x - 2, y - 2, MAP_CELL_W + 4, MAP_CELL_H + 4);
      g.fillStyle(MAP_COLOUR[c.kind], c.visited ? 1 : 0.35).fillRect(x, y, MAP_CELL_W, MAP_CELL_H);
      if (c.current) g.lineStyle(4, 0xffffff, 1).strokeRect(x - 1, y - 1, MAP_CELL_W + 2, MAP_CELL_H + 2);
    }
  }

  /** Name and effect of a picked-up item, at the bottom, fading out. */
  private showBanner(id: ItemId) {
    this.banner?.destroy();
    const item = ITEMS[id];
    this.banner = this.toUi(this.add.container(VIEW_W / 2, VIEW_H - 110, [
      this.add.text(0, 0, item.name, uiText(48)).setOrigin(0.5),
      this.add.text(0, 50, item.text, uiText(28, '#ffffff')).setOrigin(0.5),
    ]).setDepth(80));
    const banner = this.banner;
    this.tweens.add({
      targets: banner, alpha: 0, delay: BANNER_MS - 400, duration: 400,
      onComplete: () => { banner.destroy(); if (this.banner === banner) this.banner = undefined; },
    });
  }

  /** One heart per two hit points of max health; rebuilt when max health changes. */
  /** A damage number that rises and fades above the enemy (bigger on a boss). */
  private floatDamage(x: number, y: number, amount: number, big: boolean) {
    const text = this.toUi(this.add.text((ROOM_OFFSET_X + x) * ZOOM, y * ZOOM, damageLabel(amount), uiText(big ? 30 : 22, big ? '#ffd24a' : '#ffffff')).setOrigin(0.5).setDepth(80));
    this.tweens.add({ targets: text, y: text.y - 46, alpha: 0, duration: 520, onComplete: () => text.destroy() });
  }

  /** The boss's name and health bar at the top while one is alive in the room. */
  private drawBossBar(enemies: FloorState['room']['enemies']) {
    const boss = enemies.find((e) => isBoss(e.kind) && e.hp > 0);
    this.bossBar.clear();
    this.bossLabel.setText(boss ? BOSS_NAME[boss.kind] ?? '' : '');
    if (!boss) return;
    const w = 420, x = (VIEW_W - w) / 2, y = 72;
    const fill = bossBarFill(boss.hp, boss.maxHp ?? ENEMY[boss.kind].hp);
    this.bossBar.fillStyle(0x1b1420, 0.85).fillRect(x - 3, y - 3, w + 6, 20);
    this.bossBar.fillStyle(boss.lastStand ? 0xffe08a : boss.enraged ? 0xff5a3a : 0xc83a3a, 1).fillRect(x, y, w * fill, 14);
    this.bossBar.lineStyle(2, 0xffe08a, 0.9).strokeRect(x - 3, y - 3, w + 6, 20);
  }

  private syncHearts(hp: number, maxHp: number) {
    const count = Math.ceil(maxHp / 2);
    if (this.hearts.length !== count) {
      for (const h of this.hearts) h.destroy();
      this.hearts = [];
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
