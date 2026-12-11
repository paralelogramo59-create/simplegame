import Phaser from 'phaser';
import { Callbacks, CloseCode, Predict, type Room } from '@colyseus/sdk';
import { applyMove, arenaFor, computeStats, DEFAULT_STATS, phaseFor, PLAYER_RADIUS, PROTOCOL_VERSION, ROOM_COLS, ROOM_ROWS, statusesOfMask, TICK_RATE, TILE, type Input, type ItemId, type Phase, type Stats } from '@simplegame/shared';
import { drawPillars } from '../arena';
import { ANIM, FRAME, TEX } from './BootScene';
import { artScale } from '../art';
import { destroyShot, makeShot, placeShot, type ShotView } from '../shotView';
import { makeChargeGlow, placeChargeGlow, showBeam } from '../beamView';
import { shotLook } from '../shots';
import { FighterFx } from '../fighterFx';
import { readKeyboard, type KeyState } from '../input/keyboard';
import { TouchSticks } from '../input/TouchSticks';
import { settings, withAutoAim } from '../settings';
import { askToRotate } from '../orientation';
import { roomTiles } from '../room';
import { facesLeft, isMoving } from '../facing';
import { getClient } from '../net';
import { play } from '../sfx';
import { puff } from '../fx';
import { inviteUrl, shareInvite, shareMessage } from '../invite';
import { setMood } from '../music';
import { makeReticle, placeReticle, type Reticle } from '../reticle';
import { buzz } from '../vibe';
import { addResult, countsOnLeave, leaveOutcome, localStore, outcomeOf, readRecord, saveRecord, shouldCount, type Outcome } from '../record';
import { createTapConfirm, floorDoneResendDue, joinErrorNotice, practising, reasonLine, rivalProgressLine, roomScoreLine, roundTitle, scoreLine } from '../match';
import { FramedButton, PAL, css, panel } from '../ui/skin';
import { HEART_STEP } from '../hud';
import { layoutHearts, makeArmorHearts, syncArmorRow } from '../ui/hudKit';
import { resultCard } from '../ui/resultCard';
import { BLEED, VIEW_H, VIEW_W, WORLD_W, ZOOM, bodyText, fitCameras, orbScale, uiText } from '../view';
import { drawBackdrop } from '../backdrop';

const ROOM_OFFSET_X = 8;
const LERP_DELAY_MS = 100;
const MOVE_EPSILON = 0.2;
/** A reconcile correction bigger than this (world px) pops instead of gliding: round starts. */
const SNAP_PX = 40;
/** Ticks of the 30-tick invulnerability during which a hit keeps its white flash. */
const FLASH_TICKS = 3;
/** Window for the second tap that confirms leaving a match. */
const LEAVE_CONFIRM_MS = 3000;

/** Phases with the duel loop; waiting and the results go back to the calm one (the floor sets its own). */
const DUEL_MUSIC = new Set(['countdown', 'fight', 'roundOver']);

type Target = { mode: 'single' | 'bo3'; invite?: boolean } | { roomId: string };

interface Fighter {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  tag: Phaser.GameObjects.Text;
  /** Escudo's bubble. */
  bubble: Phaser.GameObjects.Arc;
  /** Botijão's charge glow, and the charge it showed last. */
  charge: Phaser.GameObjects.Arc;
  lastCharge: number;
  lastX: number;
  lastHp: number;
  /** Armor last seen, so a hit that armor soaked still hurts on screen. */
  lastArmor: number;
  lastShield: boolean;
  /** The build's stats, worked out again only when the items change. */
  stats: Stats;
  statsFor: number;
}

/** How far (ticks) the screen may run ahead of the server's last tick: patches come every 50 ms, a tick is 33. */
const MAX_TICK_LEAD = 4;

/**
 * Owns a match from the lobby to the results: waiting for a rival, the floor (run as
 * GameScene in online mode), the countdown, the real-time duel (own movement predicted,
 * rival and bullets smoothed), round results, and the final results with a rematch.
 */
export class DuelScene extends Phaser.Scene {
  private target!: Target;
  private shareBtn!: FramedButton;
  /** How the room connection ended (a server restart doesn't count as anyone's loss). */
  private closeCode?: number;
  private nick = '';
  private room?: Room;
  private predict?: Predict<any>;
  private meCtl?: { reset(): void };
  /** The Colyseus input handle (named to avoid Phaser's Scene.input). */
  private wire?: { data: Input; send(): void };
  private me = '';
  private keys!: KeyState;
  private touch!: TouchSticks;
  private world!: Phaser.GameObjects.Layer;
  private reticle!: Reticle;
  /** This round's pillars, redrawn when a new round's arena is laid out. */
  private pillars: Phaser.GameObjects.GameObject[] = [];
  private pillarSeed = -1;
  /** The room's tiles and the phase they are drawn for. */
  private roomTiles: Phaser.GameObjects.Image[] = [];
  private roomPhase: Phase = 1;
  private backdrop: Phaser.GameObjects.Image[] = [];
  private ui!: Phaser.GameObjects.Layer;
  private uiCam!: Phaser.Cameras.Scene2D.Camera;
  private fighters = new Map<string, Fighter>();
  /** Shots on screen and their size (orb scale), by state key. */
  private bullets = new Map<string, { view: ShotView; scale: number }>();
  private myHearts: Phaser.GameObjects.Image[] = [];
  private rivalHearts: Phaser.GameObjects.Image[] = [];
  private myArmor: Phaser.GameObjects.Image[] = [];
  private rivalArmor: Phaser.GameObjects.Image[] = [];
  /** The circling bodies and the statuses over the fighters. */
  private fx!: FighterFx;
  /** The server's last tick, when it arrived on this screen, for smooth circling bodies. */
  private lastTick = -1;
  private lastTickAt = 0;
  private overlay!: Phaser.GameObjects.Rectangle;
  private banner!: Phaser.GameObjects.Text;
  private sub!: Phaser.GameObjects.Text;
  private netNotice!: Phaser.GameObjects.Text;
  private scorePlate!: Phaser.GameObjects.Graphics;
  private score!: Phaser.GameObjects.Text;
  private cancel!: FramedButton;
  private results?: Phaser.GameObjects.Container;
  private rematchBtn?: FramedButton;
  private rotateNotice!: Phaser.GameObjects.Container;
  private facingLeft = false;
  /** Phase/round last laid out, so each transition sets the screen up once. */
  private shownPhase = '';
  private shownSeed = -1;
  /**
   * Seed of the floor this phone already reported. Keyed by seed, not round number:
   * a rematch starts again at round 1 but always on a new seed.
   */
  private doneSeed: number | null = null;
  /** The connection is gone for good: only "back to the menu" is left. */
  private terminal = false;
  private leaving = false;
  private lastCountdown = 0;
  /** This round's floor report, kept to re-send until the server shows it recorded. */
  private floorReport?: { items: string[]; died: boolean };
  private floorReportAt = 0;

  constructor() {
    super('DuelScene');
  }

  init(data: Target & { nick: string }) {
    this.target = 'roomId' in data ? { roomId: data.roomId } : { mode: data.mode, invite: data.invite === true };
    this.nick = data.nick;
    this.room = undefined;
    this.roomTiles = [];
    this.backdrop = [];
    this.roomPhase = 1;
    this.predict = undefined;
    this.meCtl = undefined;
    this.wire = undefined;
    this.fighters = new Map();
    this.bullets = new Map();
    this.myHearts = [];
    this.rivalHearts = [];
    this.myArmor = [];
    this.rivalArmor = [];
    this.lastTick = -1;
    this.results = undefined;
    this.rematchBtn = undefined;
    this.facingLeft = false;
    this.shownPhase = '';
    this.shownSeed = -1;
    this.doneSeed = null;
    this.floorReport = undefined;
    this.terminal = false;
    this.leaving = false;
    this.closeCode = undefined;
  }

  create() {
    this.world = this.add.layer();
    this.ui = this.add.layer();
    this.cameras.main.setZoom(ZOOM).ignore(this.ui);
    this.uiCam = this.cameras.add(0, 0, VIEW_W, VIEW_H).ignore(this.world);
    fitCameras(this, this.cameras.main, this.uiCam);
    this.themeRoom(1);
    makeArmorHearts(this);
    this.fx = new FighterFx(this, (o) => { this.world.add(o); return o; }, ROOM_OFFSET_X);
    this.reticle = makeReticle(this, this.world);
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as KeyState;
    this.touch = new TouchSticks(this, this.ui, this.uiCam);
    this.overlay = this.toUi(this.add.rectangle(-BLEED, -BLEED, VIEW_W + 2 * BLEED, VIEW_H + 2 * BLEED, PAL.ink, 0.68).setOrigin(0).setDepth(90));
    this.banner = this.toUi(this.add.text(VIEW_W / 2, VIEW_H / 2 - 42, 'Conectando...', uiText(60, css(PAL.goldHi))).setOrigin(0.5).setDepth(91));
    this.sub = this.toUi(this.add.text(VIEW_W / 2, VIEW_H / 2 + 38, '', bodyText(24, PAL.soft))
      .setOrigin(0.5).setAlign('center').setDepth(91));
    this.netNotice = this.toUi(this.add.text(VIEW_W / 2, 66, '', uiText(24, '#ff9f8a')).setOrigin(0.5).setDepth(95));
    this.scorePlate = this.toUi(this.add.graphics().setDepth(79));
    this.score = this.toUi(this.add.text(VIEW_W / 2, 24, '', uiText(22, PAL.text)).setOrigin(0.5).setDepth(80));
    // Leaving the scene leaves the room (shutdown), which closes a room that is still waiting.
    // 'Voltar' (no rival yet) just closes the room. 'Sair da partida' (rival still on the
    // floor) ends the match, so it needs a second tap.
    const confirmLeave = createTapConfirm(LEAVE_CONFIRM_MS);
    this.cancel = this.toUi(this.textButton(VIEW_W / 2, VIEW_H - 70, 'Voltar', () => {
      if (this.cancel.text === 'Voltar' || confirmLeave(this.time.now)) return this.scene.start('MenuScene');
      this.cancel.setText('Toque de novo para sair');
      this.time.delayedCall(LEAVE_CONFIRM_MS, () => {
        if (this.cancel.active && this.cancel.text === 'Toque de novo para sair') this.cancel.setText('Sair da partida');
      });
    }));
    // Invite rooms: the share sheet opens only straight from a tap, so it has its own button.
    this.shareBtn = this.toUi(this.textButton(VIEW_W / 2, VIEW_H / 2 + 130, 'Compartilhar convite', () => void this.shareLink()))
      .setVisible(false);
    const shade = this.add.rectangle(-BLEED, -BLEED, VIEW_W + 2 * BLEED, VIEW_H + 2 * BLEED, 0x1b1420, 0.92).setOrigin(0);
    const text = this.add.text(VIEW_W / 2, VIEW_H / 2, 'Gire o celular', uiText(64)).setOrigin(0.5);
    this.rotateNotice = this.toUi(this.add.container(0, 0, [shade, text]).setDepth(100).setVisible(false));

    const onProgress = (msg: { cleared: number; active: boolean }) => this.room?.send('progress', msg);
    const onFloorDone = (msg: { items: string[]; died: boolean }) => this.floorDone(msg);
    const onLeaveMatch = () => this.scene.start('MenuScene');
    this.game.events.on('floor-progress', onProgress);
    this.game.events.on('floor-done', onFloorDone);
    this.game.events.on('leave-match', onLeaveMatch);
    this.registry.set('netNotice', '');
    this.events.once('shutdown', () => {
      this.registry.set('netNotice', '');
      this.game.events.off('floor-progress', onProgress);
      this.game.events.off('floor-done', onFloorDone);
      this.game.events.off('leave-match', onLeaveMatch);
      this.stopFloor();
      this.stopPractice();
      this.countLeave();
      this.leave();
    });
    void this.connect();
  }

  /** Whether this phone made the room as an invite (private, shared by link). */
  private get invite(): boolean {
    return 'mode' in this.target && this.target.invite === true;
  }

  private toUi<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.ui.add(obj);
    return obj;
  }

  private textButton(x: number, y: number, label: string, handler: () => void) {
    return new FramedButton(this, x, y, label, handler).setDepth(92);
  }

  private async shareLink() {
    if (!this.room) return;
    const url = inviteUrl(location.origin, this.room.roomId);
    const result = await shareInvite(url, navigator);
    if (!this.sys.isActive() || this.shownPhase !== 'waiting' || this.terminal) return;
    const message = shareMessage(result, url);
    if (message) this.sub.setText(message);
  }

  private async connect() {
    const client = getClient();
    try {
      this.room = 'roomId' in this.target
        ? await client.joinById(this.target.roomId, { name: this.nick, v: PROTOCOL_VERSION })
        : await client.create('duel', { name: this.nick, mode: this.target.mode, private: this.target.invite === true, v: PROTOCOL_VERSION });
    } catch (error) {
      this.scene.start('MenuScene', { notice: joinErrorNotice(error, 'roomId' in this.target) });
      return;
    }
    if (!this.sys.isActive()) return void this.room.leave();
    // Retry for about the server's 20 s reconnection window, then give up; and allow it
    // even right after joining (the SDK's default refuses during the first 5 s).
    Object.assign(this.room.reconnection, { minUptime: 1000, delay: 500, minDelay: 500, maxDelay: 2000, maxRetries: 12 });
    const room = this.room;
    this.me = room.sessionId;
    this.predict = Predict.get(room, { mode: 'lerp', delay: LERP_DELAY_MS });
    this.predict.attachAll('players', { mode: 'lerp', fields: ['x', 'y'], snap: SNAP_PX } as never);
    this.predict.attachAll('bullets', { mode: 'lerp', fields: ['x', 'y'] });
    this.wire = room.input() as unknown as { data: Input; send(): void };

    const callbacks = Callbacks.get(room);
    callbacks.onAdd('players', (p: any, key: unknown) => {
      const id = String(key);
      this.addFighter(id, p);
      if (id === this.me) {
        this.facingLeft = p.x > WORLD_W / 2;
        this.meCtl = this.predict!.reconciler(p, {
          input: this.wire as never,
          fields: ['x', 'y'],
          snap: SNAP_PX,
          // Same pillars as the server, so prediction never walks through one.
          step: (_ctx: unknown, s: { x: number; y: number }, cmd: Input) => applyMove(s, cmd, p.speed, arenaFor((this.room?.state as any)?.seed ?? 0)),
        } as never) as unknown as { reset(): void };
      }
    });
    callbacks.onRemove('players', (_p: unknown, key: unknown) => this.removeFighter(String(key)));
    callbacks.onAdd('bullets', (b: any, key: unknown) => {
      play(b.owner === this.me ? 'shoot' : 'enemyShoot');
      // Each fighter's shots look like their items; the rival's are outlined in purple (they hurt).
      const mine = b.owner === this.me;
      const owner = (this.room?.state as any)?.players?.get(b.owner);
      const look = shotLook([...(owner?.items ?? [])]);
      const view = makeShot(this, mine || look !== 'default' ? look : 'enemy', !mine, (o) => { this.world.add(o); return o; });
      this.bullets.set(String(key), { view, scale: orbScale(b.radius) });
    });
    // Beams arrive once and fade by themselves.
    callbacks.onAdd('beams', (b: any, key: unknown) => showBeam(this, this.world, b, ROOM_OFFSET_X, Number(key)));
    callbacks.onRemove('bullets', (_b: unknown, key: unknown) => {
      const shot = this.bullets.get(String(key));
      if (shot) destroyShot(shot.view);
      this.bullets.delete(String(key));
    });
    room.onDrop(() => {
      this.setNetNotice('Reconectando...');
      this.shareBtn.setVisible(false);
    });
    room.onReconnect(() => {
      this.setNetNotice('');
      this.shareBtn.setVisible(this.shownPhase === 'waiting' && this.invite);
    });
    room.onLeave((code: number) => {
      this.closeCode = code;
      if (this.leaving) return;
      this.stopFloor();
      this.endForGood(code === CloseCode.FAILED_TO_RECONNECT ? 'Conexão perdida' : 'Desconectado');
    });
  }

  private addFighter(id: string, p: { x: number; y: number; name: string; hp: number }) {
    const mine = id === this.me;
    const sprite = this.add.sprite(0, 0, TEX.atlas).setOrigin(0.5, 1).setScale(artScale()).play(mine ? ANIM.playerIdle : ANIM.rivalIdle);
    const shadow = this.add.ellipse(0, 0, 12, 4, 0x000000, 0.35).setDepth(50);
    const bubble = this.add.circle(0, 0, 9).setFillStyle(0x8fd3ff, 0.15).setStrokeStyle(1, 0x8fd3ff, 0.9).setDepth(450).setVisible(false);
    this.world.add([shadow, sprite, bubble]);
    const tag = this.toUi(this.add.text(0, 0, p.name, uiText(22, mine ? '#ffe08a' : '#ffffff')).setOrigin(0.5, 1));
    this.fighters.set(id, {
      sprite, shadow, tag, bubble, charge: makeChargeGlow(this, this.world), lastCharge: 0, lastX: p.x, lastHp: p.hp, lastArmor: 0, lastShield: false,
      stats: DEFAULT_STATS, statsFor: -1,
    });
  }

  private removeFighter(id: string) {
    const f = this.fighters.get(id);
    if (!f) return;
    f.sprite.destroy();
    f.shadow.destroy();
    f.tag.destroy();
    f.bubble.destroy();
    f.charge.destroy();
    this.fx.forget(id);
    this.fighters.delete(id);
    for (const h of [...(id === this.me ? this.myHearts : this.rivalHearts), ...(id === this.me ? this.myArmor : this.rivalArmor)]) h.destroy();
    if (id === this.me) {
      this.myHearts = [];
      this.myArmor = [];
    } else {
      this.rivalHearts = [];
      this.rivalArmor = [];
    }
  }

  private currentInput(): Input {
    return this.touch.active ? this.touch.read() : readKeyboard(this.keys);
  }

  update(time: number) {
    this.rotateNotice.setVisible(askToRotate(this.sys.game.device.os, window.innerWidth, window.innerHeight));
    const room = this.room;
    if (!room || !this.predict || !this.wire || this.terminal) return;
    const state = room.state as any;
    // The room exists a moment before its first state snapshot arrives. Drawing then
    // would throw, and an exception in Phaser's frame callback stops the game loop.
    if (!state?.players || !state?.bullets) return;
    if (state.phase !== this.shownPhase || state.seed !== this.shownSeed) this.enterPhase(state);

    let command = this.currentInput();
    if (state.phase === 'fight') {
      const players = [...(state.players as Map<string, any>).entries()];
      const mine = players.find(([id]) => id === this.me)?.[1], rival = players.find(([id]) => id !== this.me)?.[1];
      // The gas beam fires on release, so it never gets auto-aim.
      if (mine && rival && rival.hp > 0 && !([...(mine.items ?? [])] as string[]).includes('botijao')) {
        command = withAutoAim(command, mine, [rival], settings().autoAim, this.touch.active);
      }
    }
    // Send before reading: predict.tick() says how many fixed steps are due this frame.
    const steps = this.predict.tick(time);
    if (state.phase === 'fight') {
      for (let i = 0; i < steps; i++) {
        Object.assign(this.wire.data, command);
        this.wire.send();
      }
    }
    for (const [id, p] of state.players as Map<string, any>) this.drawFighter(id, p, command, state);
    for (const [id, b] of state.bullets as Map<string, any>) {
      const shot = this.bullets.get(id);
      if (shot) placeShot(shot.view, ROOM_OFFSET_X + this.predict.value(b, 'x'), this.predict.value(b, 'y'), shot.scale, this.time.now);
    }
    this.drawHearts(state);
    this.refreshTexts(state);
  }

  /** Lays the screen out once for each phase (and each new round). */
  private enterPhase(state: any) {
    const previous = this.shownPhase;
    this.shownPhase = state.phase;
    if (DUEL_MUSIC.has(state.phase)) setMood('duel');
    else if (state.phase !== 'floor') setMood('calm');
    this.shownSeed = state.seed;
    if (state.seed !== this.pillarSeed) {
      for (const obj of this.pillars) obj.destroy();
      const phase = phaseFor(state.mode, state.round, state.seed);
      this.themeRoom(phase);
      this.pillars = drawPillars(this, this.world, arenaFor(state.seed), ROOM_OFFSET_X, phase);
      this.pillarSeed = state.seed;
    }
    this.results?.destroy();
    this.results = undefined;
    // Waiting for a rival (closes the room) or for the rival's floor (ends the match, a draw):
    // nobody can be held on a screen with no way out.
    const floorWait = state.phase === 'floor' && this.doneSeed === state.seed;
    if (!floorWait || this.cancel.text === 'Voltar') this.cancel.setText(floorWait ? 'Sair da partida' : 'Voltar');
    this.cancel.setVisible(state.phase === 'waiting' || floorWait);
    this.shareBtn.setVisible(state.phase === 'waiting' && this.invite);
    if (state.phase !== 'floor' || this.doneSeed === state.seed) this.stopFloor();
    // Whoever finishes first practises on a dummy in this round's arena (local only) until
    // the rival is done; the duel screen comes back with the countdown.
    const rival = [...(state.players as Map<string, any>).entries()].find(([id]) => id !== this.me)?.[1];
    const practise = practising(state.phase, state.seed, this.doneSeed, rival?.floorDone === true);
    if (practise) this.startPractice(state.seed, phaseFor(state.mode, state.round, state.seed));
    else this.stopPractice();
    // The second to finish waits on the overlay for the countdown, as before practice existed.
    const duelVisible = state.phase !== 'floor' || (floorWait && !practise);
    this.world.setVisible(duelVisible);
    this.ui.setVisible(duelVisible);
    this.overlay.setVisible(state.phase !== 'fight');
    this.banner.setText('').setY(VIEW_H / 2 - 40);
    this.sub.setText('').setY(VIEW_H / 2 + 40);

    if (state.phase === 'waiting') {
      this.banner.setText('Esperando oponente...');
      this.sub.setText(this.invite ? 'Mande o convite para um amigo' : 'A sala aparece na lista para todos');
    } else if (state.phase === 'floor' && this.doneSeed !== state.seed) {
      // Each player has their own floor; state.seed only tells rounds apart.
      const mine = state.players.get(this.me);
      this.scene.launch('GameScene', { seed: mine?.seed, online: true, phase: phaseFor(state.mode, state.round, state.seed) });
      this.scene.bringToTop('GameScene');
    } else if (state.phase === 'countdown') {
      this.meCtl?.reset();
      this.lastCountdown = 0;
    } else if (state.phase === 'fight') {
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
    } else if (state.phase === 'roundOver') {
      this.banner.setText(roundTitle(state.roundWinner, this.me));
      if (state.roundWinner) play(state.roundWinner === this.me ? 'win' : 'lose');
    } else if (state.phase === 'over') {
      if (shouldCount(previous, state.phase)) this.countResult(outcomeOf(state.winner || null, this.me));
      this.showResults(state);
      // A knockout already played its jingle at the round result.
      if (previous !== 'roundOver' && state.winner) play(state.winner === this.me ? 'win' : 'lose');
    }
  }

  /** Per-frame text: countdown digit, waiting progress, score, rematch status. */
  private refreshTexts(state: any) {
    const players = [...(state.players as Map<string, any>).entries()];
    const mine = players.find(([id]) => id === this.me)?.[1];
    const rival = players.find(([id]) => id !== this.me)?.[1];
    this.registry.set('rival', rival ? rivalProgressLine(rival.cleared, rival.floorDone) : '');
    if (this.floorReport && floorDoneResendDue({
      phase: state.phase, doneSeed: this.doneSeed, seed: state.seed,
      serverDone: mine?.floorDone === true, now: this.time.now, lastSent: this.floorReportAt,
    })) {
      this.room?.send('floorDone', this.floorReport);
      this.floorReportAt = this.time.now;
    }
    const nextScore = state.phase === 'waiting' ? '' : scoreLine(state.mode, state.round, mine?.wins ?? 0, rival?.wins ?? 0);
    if (this.score.text !== nextScore) {
      this.score.setText(nextScore);
      this.scorePlate.clear();
      if (nextScore) {
        const w = Math.ceil(this.score.width) + 34, h = 34;
        panel(this.scorePlate, VIEW_W / 2 - w / 2, 7, w, h, { fill: PAL.plateLo, edge: PAL.brass, alpha: 0.9, shadow: false });
      }
    }
    if (state.phase === 'floor' && this.doneSeed === state.seed) {
      this.banner.setText('Esperando o oponente...');
      this.sub.setText(rival ? rivalProgressLine(rival.cleared, rival.floorDone) : '');
    } else if (state.phase === 'countdown') {
      if (state.countdown !== this.lastCountdown && state.countdown > 0) {
        play('beep');
        this.banner.setText(String(state.countdown)).setAlpha(1).setScale(1.55);
        this.tweens.killTweensOf(this.banner);
        this.tweens.add({ targets: this.banner, scale: 1, duration: 240, ease: 'Back.Out' });
      }
      this.lastCountdown = state.countdown;
      if (!state.countdown) this.banner.setText('');
    } else if (state.phase === 'roundOver') {
      this.sub.setText(scoreLine(state.mode, state.round, mine?.wins ?? 0, rival?.wins ?? 0));
    } else if (state.phase === 'over' && this.rematchBtn) {
      if (!rival || rival.left) {
        this.rematchBtn.setVisible(false);
        // A forfeit already says it in the results; only a leave after the match needs saying.
        this.sub.setText(state.reason === 'saiu' || state.reason === 'conexao' ? '' : 'O oponente saiu');
      } else if (mine?.rematch) {
        this.rematchBtn.setVisible(false);
        this.sub.setText('Esperando o oponente aceitar...');
      } else if (rival.rematch) {
        this.rematchBtn.setText('Aceitar revanche');
        this.sub.setText('O oponente quer revanche!');
      }
    }
  }

  private showResults(state: any) {
    const players = [...(state.players as Map<string, any>).entries()];
    const mine = players.find(([id]) => id === this.me)?.[1];
    const rival = players.find(([id]) => id !== this.me)?.[1];
    const won = state.winner === this.me;
    this.banner.setText('');
    const reason = reasonLine(state.reason, won, rival?.left === true);
    const lines = [
      reason,
      scoreLine(state.mode, state.round, mine?.wins ?? 0, rival?.wins ?? 0).replace(/^Rodada \d+ · /, 'Placar: '),
      roomScoreLine(mine?.series ?? 0, rival?.series ?? 0),
    ].filter(Boolean);
    const card = resultCard(this, this.ui, {
      title: state.winner === '' ? 'Empate' : won ? 'Você venceu!' : 'Você perdeu',
      accent: state.winner === '' ? PAL.brass : won ? PAL.good : PAL.hurt,
      lines,
      rows: [
        { label: 'Você', items: [...(mine?.items ?? [])] },
        ...(rival ? [{ label: String(rival.name).slice(0, 12), items: [...rival.items] }] : []),
      ],
      top: 18,
    });
    this.rematchBtn = new FramedButton(this, VIEW_W / 2 - 160, VIEW_H - 86, 'Revanche', () => this.room?.send('rematch'), PAL.primary).setDepth(92);
    const back = new FramedButton(this, VIEW_W / 2 + 160, VIEW_H - 86, 'Voltar ao menu', () => this.scene.start('MenuScene')).setDepth(92);
    this.results = this.toUi(this.add.container(0, 0, [card.container, this.rematchBtn, back]).setDepth(92));
    this.sub.setY(VIEW_H - 154);
  }

  /** The phone finished (or died on) this round's floor: report it and wait for the rival. */
  private floorDone(msg: { items: string[]; died: boolean }) {
    const state = this.room?.state as any;
    if (!state || state.phase !== 'floor' || this.doneSeed === state.seed) return;
    this.doneSeed = state.seed;
    this.floorReport = msg;
    this.floorReportAt = this.time.now;
    this.room!.send('floorDone', msg);
    this.shownPhase = '';
  }

  /** (Re)draws the room's tiles in a phase's look: each round of a best of 3 is a new place. */
  private themeRoom(phase: Phase) {
    if (phase === this.roomPhase && this.roomTiles.length > 0) return;
    for (const t of this.roomTiles) t.destroy();
    for (const t of this.backdrop) t.destroy();
    this.backdrop = drawBackdrop(this, this.world, phase);
    this.roomPhase = phase;
    const rng = new Phaser.Math.RandomDataGenerator(['arena']);
    this.roomTiles = [];
    roomTiles(ROOM_COLS, ROOM_ROWS, () => rng.frac(), {}, phase).forEach((row, r) => row.forEach((frame, c) => {
      const img = this.add.image(ROOM_OFFSET_X + c * TILE, r * TILE, TEX.atlas, frame).setOrigin(0).setScale(artScale());
      this.world.add(img);
      this.roomTiles.push(img);
    }));
  }

  private startPractice(seed: number, phase: Phase) {
    if (this.scene.isActive('SoloScene')) return;
    this.scene.launch('SoloScene', { items: this.floorReport?.items ?? [], phase, practice: { seed } });
    this.scene.bringToTop('SoloScene');
  }

  private stopPractice() {
    if (this.scene.isActive('SoloScene') || this.scene.isPaused('SoloScene')) this.scene.stop('SoloScene');
  }

  private stopFloor() {
    if (this.scene.isActive('GameScene') || this.scene.isPaused('GameScene')) this.scene.stop('GameScene');
  }

  private drawFighter(id: string, p: any, command: Input, state: any) {
    const f = this.fighters.get(id);
    if (!f || !this.predict) return;
    const mine = id === this.me;
    const x = this.predict.value(p, 'x');
    const y = this.predict.value(p, 'y');
    const feetY = y + PLAYER_RADIUS;
    const moving = mine ? isMoving(command) && p.hp > 0 : Math.abs(x - f.lastX) > MOVE_EPSILON;
    if (mine) this.facingLeft = facesLeft(command, this.facingLeft);
    const facingLeft = mine ? this.facingLeft : x > f.lastX + MOVE_EPSILON ? false : x < f.lastX - MOVE_EPSILON ? true : f.sprite.flipX;
    f.lastX = x;
    const items = [...(p.items ?? [])] as ItemId[];
    if (f.statsFor !== items.length) {
      f.stats = computeStats(DEFAULT_STATS, items);
      f.statsFor = items.length;
    }
    if (mine) {
      const room = this.room?.state as any;
      placeReticle(this.reticle, room?.phase === 'fight' && p.hp > 0 ? { x, y } : null, command.aimX, command.aimY, f.stats, arenaFor(room?.seed ?? 0), ROOM_OFFSET_X);
    }
    if (p.hp > 0) {
      const anim = moving ? (mine ? ANIM.playerRun : ANIM.rivalRun) : (mine ? ANIM.playerIdle : ANIM.rivalIdle);
      if (f.sprite.anims.currentAnim?.key !== anim || !f.sprite.anims.isPlaying) f.sprite.play(anim);
    } else {
      f.sprite.stop().setFrame(mine ? FRAME.playerHit : FRAME.rivalHit);
    }
    // Health also drops when the duel is set up (a floor death halves it): only real hits
    // get the hit feedback. The knockout arrives together with 'roundOver'.
    const phase = (this.room?.state as any)?.phase;
    const armor = p.armor ?? 0;
    const hit = p.hp < f.lastHp && (phase === 'fight' || phase === 'roundOver');
    const soaked = !hit && armor < f.lastArmor && (phase === 'fight' || phase === 'roundOver');
    if (hit && mine) {
      this.cameras.main.shake(80, 0.004).flash(110, 255, 40, 40);
      play('hurt');
      if (p.hp > 0) buzz('hurt');
    }
    if (soaked && mine) {
      this.cameras.main.shake(60, 0.003).flash(90, 90, 160, 255);
      play('clang');
    }
    if ((hit || soaked) && !mine) play('hit');
    f.lastArmor = armor;
    if (p.hp <= 0 && f.lastHp > 0) buzz('knockout');
    if (p.hp <= 0 && f.lastHp > 0) puff(this, this.world, ROOM_OFFSET_X + x, feetY - 8, mine ? 0xffe08a : 0xb0d8ff, 10, 14);
    const flashing = p.hp > 0 && (p.hp < f.lastHp || soaked || p.invuln > 30 - FLASH_TICKS);
    if (flashing && !mine) f.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else f.sprite.clearTint();
    f.lastHp = p.hp;
    const blinkOff = p.invuln > 0 && Math.floor(p.invuln / 3) % 2 === 1;
    f.sprite.setPosition(ROOM_OFFSET_X + x, feetY + 1).setDepth(100 + feetY).setFlipX(facingLeft)
      .setAlpha(p.connected === false ? 0.4 : blinkOff ? 0.3 : 1);
    f.shadow.setPosition(ROOM_OFFSET_X + x, feetY);
    // The shield only means something in the arena (it is left over in the state between rounds).
    const shieldUp = p.shield === true && (phase === 'countdown' || phase === 'fight' || phase === 'roundOver');
    f.bubble.setPosition(ROOM_OFFSET_X + x, feetY - 7).setVisible(shieldUp && p.hp > 0);
    f.lastCharge = placeChargeGlow(f.charge, ROOM_OFFSET_X + x, feetY - 7, phase === 'fight' && p.hp > 0 ? p.charge ?? 0 : 0, this.time.now, f.lastCharge);
    if (f.lastShield && !shieldUp && phase === 'fight') play('shield');
    f.lastShield = shieldUp;
    // Circling bodies and statuses only matter in the arena.
    const arena = phase === 'fight' || phase === 'roundOver';
    const marks = arena && p.hp > 0 ? statusesOfMask(p.fx ?? 0) : [];
    // The rival is drawn LERP_DELAY_MS in the past (so are the bullets): its bodies must be too, or they run ahead of it.
    const shownTick = this.tickNow(state.tick) - (mine ? 0 : (LERP_DELAY_MS * TICK_RATE) / 1000);
    const lift = this.fx.show(id, x, y, feetY, shownTick, f.stats, phase === 'fight' && p.hp > 0, marks, this.time.now);
    f.tag.setPosition((ROOM_OFFSET_X + x) * ZOOM, (feetY - 30 - lift) * ZOOM);
  }

  /** The server's tick as of this frame: its last one plus the time since it arrived, so the bodies turn smoothly between patches. */
  private tickNow(serverTick: number): number {
    const now = this.time.now;
    if (serverTick !== this.lastTick) {
      this.lastTick = serverTick;
      this.lastTickAt = now;
    }
    return serverTick + Math.min(MAX_TICK_LEAD, ((now - this.lastTickAt) * TICK_RATE) / 1000);
  }

  /** Own hearts top-left, the rival's top-right; rebuilt when max health changes. */
  private drawHearts(state: any) {
    for (const [id, p] of state.players as Map<string, any>) {
      const mine = id === this.me;
      const count = Math.ceil(p.maxHp / 2);
      let hearts = mine ? this.myHearts : this.rivalHearts;
      let blues = mine ? this.myArmor : this.rivalArmor;
      if (hearts.length !== count) {
        // Blue hearts follow the red ones, so they are laid out again whenever the red ones are.
        for (const h of [...hearts, ...blues]) h.destroy();
        hearts = [];
        blues = [];
        for (let i = 0; i < count; i++) {
          const x = mine ? ROOM_OFFSET_X + 3 + i * 14 : WORLD_W - ROOM_OFFSET_X - 16 - i * 14;
          const heart = this.add.image(x, 2, TEX.atlas, FRAME.heartFull).setOrigin(0).setScale(artScale()).setDepth(500);
          this.world.add(heart);
          hearts.push(heart);
        }
        if (mine) this.myHearts = hearts;
        else this.rivalHearts = hearts;
      }
      hearts.forEach((heart, i) => {
        const left = p.hp - i * 2;
        heart.setFrame(left >= 2 ? FRAME.heartFull : left >= 1 ? FRAME.heartHalf : FRAME.heartEmpty);
      });
      const at = (slot: number, step: number) => (mine ? ROOM_OFFSET_X + 3 + slot * step : WORLD_W - ROOM_OFFSET_X - 16 - slot * step);
      syncArmorRow(this, (o) => { this.world.add(o); return o; }, blues, p.armor ?? 0, count, (slot) => at(slot, HEART_STEP));
      layoutHearts(hearts, blues, at);
      if (mine) this.myArmor = blues;
      else this.rivalArmor = blues;
    }
  }

  /** Connection notice, shown on the duel screens and (through the registry) on the floor. */
  private setNetNotice(text: string) {
    this.netNotice.setText(text);
    this.registry.set('netNotice', text);
  }

  /** The match is unreachable: say why and only offer the way back. */
  private endForGood(title: string) {
    if (this.terminal) return;
    this.terminal = true;
    setMood('calm');
    this.shareBtn.setVisible(false);
    this.stopPractice();
    this.setNetNotice('');
    this.world.setVisible(true);
    this.ui.setVisible(true);
    this.results?.destroy();
    this.cancel.setVisible(false);
    this.overlay.setVisible(true);
    this.banner.setText(title).setY(VIEW_H / 2 - 40);
    this.sub.setText('Toque para voltar').setY(VIEW_H / 2 + 40);
    this.time.delayedCall(600, () => {
      const back = () => this.scene.start('MenuScene');
      this.input.once('pointerdown', back);
      this.input.once('pointerdownoutside', back);
      this.input.keyboard!.once('keydown', back);
    });
  }

  private countResult(result: Outcome) {
    const storage = localStore();
    saveRecord(storage, addResult(readRecord(storage), result));
  }

  /**
   * Leaving (or a lost connection) before the results screen: the server settles the match
   * without this phone seeing it, so it is counted here by the same rule.
   */
  private countLeave() {
    const state = this.room?.state as any;
    if (!state || !this.me || !countsOnLeave(this.closeCode)) return;
    const players = [...(state.players as Map<string, any>).entries()]
      .map(([id, p]) => ({ id, wins: p.wins, floorDone: p.floorDone }));
    const result = leaveOutcome({ phase: state.phase, mode: state.mode, round: state.round, roundWinner: state.roundWinner, me: this.me, players });
    if (result) this.countResult(result);
  }

  private leave() {
    this.leaving = true;
    this.predict?.dispose();
    void this.room?.leave();
  }
}
