import Phaser from 'phaser';
import { Callbacks, CloseCode, Predict, type Room } from '@colyseus/sdk';
import { applyMove, PLAYER_RADIUS, ROOM_COLS, ROOM_ROWS, TILE, type Input } from '@simplegame/shared';
import { ANIM, FRAME, TEX } from './BootScene';
import { readKeyboard, type KeyState } from '../input/keyboard';
import { TouchSticks } from '../input/TouchSticks';
import { isPortrait } from '../orientation';
import { roomTiles } from '../room';
import { facesLeft, isMoving } from '../facing';
import { getClient } from '../net';
import { VIEW_H, VIEW_W, WORLD_H, WORLD_W, ZOOM, uiText } from '../view';

const ROOM_OFFSET_X = 8;
const LERP_DELAY_MS = 100;
const ORB_RADIUS = 3.5;
const BULLET_RADIUS_PX = 2;
const MOVE_EPSILON = 0.2;
const REASON: Record<string, (iWon: boolean) => string> = {
  ko: () => '',
  saiu: (won) => (won ? 'O oponente saiu' : 'Você saiu'),
  conexao: (won) => (won ? 'O oponente perdeu a conexão' : 'Você perdeu a conexão'),
  inativo: (won) => (won ? 'Oponente inativo' : 'Você ficou inativo'),
};

type Target = { mode: 'single' | 'bo3' } | { roomId: string };

interface Fighter {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  tag: Phaser.GameObjects.Text;
  lastX: number;
  lastHp: number;
}

/** A real-time 1v1 on the server. Own movement is predicted; the rival and bullets are smoothed. */
export class DuelScene extends Phaser.Scene {
  private target!: Target;
  private nick = '';
  private room?: Room;
  private predict?: Predict<any>;
  /** The Colyseus input handle (named to avoid Phaser's Scene.input). */
  private wire?: { data: Input; send(): void };
  private me = '';
  private keys!: KeyState;
  private touch!: TouchSticks;
  private world!: Phaser.GameObjects.Layer;
  private ui!: Phaser.GameObjects.Layer;
  private fighters = new Map<string, Fighter>();
  private bullets = new Map<string, Phaser.GameObjects.Image>();
  private myHearts: Phaser.GameObjects.Image[] = [];
  private rivalHearts: Phaser.GameObjects.Image[] = [];
  private banner!: Phaser.GameObjects.Text;
  private sub!: Phaser.GameObjects.Text;
  private overlay!: Phaser.GameObjects.Rectangle;
  private cancel!: Phaser.GameObjects.Text;
  private rotateNotice!: Phaser.GameObjects.Container;
  private facingLeft = false;
  private finished = false;
  private leaving = false;

  constructor() {
    super('DuelScene');
  }

  init(data: Target & { nick: string }) {
    this.target = 'roomId' in data ? { roomId: data.roomId } : { mode: data.mode };
    this.nick = data.nick;
    this.room = undefined;
    this.predict = undefined;
    this.wire = undefined;
    this.fighters = new Map();
    this.bullets = new Map();
    this.myHearts = [];
    this.rivalHearts = [];
    this.facingLeft = false;
    this.finished = false;
    this.leaving = false;
  }

  create() {
    this.world = this.add.layer();
    this.ui = this.add.layer();
    this.cameras.main.setZoom(ZOOM).centerOn(WORLD_W / 2, WORLD_H / 2).ignore(this.ui);
    this.cameras.add(0, 0, VIEW_W, VIEW_H).ignore(this.world);
    const rng = new Phaser.Math.RandomDataGenerator(['arena']);
    roomTiles(ROOM_COLS, ROOM_ROWS, () => rng.frac()).forEach((row, r) => row.forEach((frame, c) => {
      this.world.add(this.add.image(ROOM_OFFSET_X + c * TILE, r * TILE, TEX.atlas, frame).setOrigin(0));
    }));
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as KeyState;
    this.touch = new TouchSticks(this, this.ui);
    this.overlay = this.toUi(this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x1b1420, 0.6).setOrigin(0).setDepth(90));
    this.banner = this.toUi(this.add.text(VIEW_W / 2, VIEW_H / 2 - 30, 'Conectando...', uiText(64)).setOrigin(0.5).setDepth(91));
    this.sub = this.toUi(this.add.text(VIEW_W / 2, VIEW_H / 2 + 50, '', uiText(30, '#ffffff')).setOrigin(0.5).setAlign('center').setDepth(91));
    // Leaving the scene leaves the room (shutdown), which closes a room that is still waiting.
    this.cancel = this.toUi(this.add.text(VIEW_W / 2, VIEW_H - 70, 'Voltar', uiText(36, '#ffe08a'))
      .setOrigin(0.5).setDepth(92).setPadding(24, 12).setBackgroundColor('#3b2a3a')
      .setInteractive({ useHandCursor: true }).on('pointerup', () => this.scene.start('MenuScene')));
    const shade = this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x1b1420, 0.92).setOrigin(0);
    const text = this.add.text(VIEW_W / 2, VIEW_H / 2, 'Gire o celular', uiText(64)).setOrigin(0.5);
    this.rotateNotice = this.toUi(this.add.container(0, 0, [shade, text]).setDepth(100).setVisible(false));
    this.events.once('shutdown', () => this.leave());
    void this.connect();
  }

  private toUi<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.ui.add(obj);
    return obj;
  }

  private async connect() {
    const client = getClient();
    try {
      this.room = 'roomId' in this.target
        ? await client.joinById(this.target.roomId, { name: this.nick })
        : await client.create('duel', { name: this.nick, mode: this.target.mode });
    } catch {
      const notice = 'roomId' in this.target ? 'Sala cheia ou fechada' : 'Servidor offline';
      this.scene.start('MenuScene', { notice });
      return;
    }
    if (!this.sys.isActive()) return void this.room.leave();
    const room = this.room;
    this.me = room.sessionId;
    this.predict = Predict.get(room, { mode: 'lerp', delay: LERP_DELAY_MS });
    this.predict.attachAll('players', { mode: 'lerp', fields: ['x', 'y'] });
    this.predict.attachAll('bullets', { mode: 'lerp', fields: ['x', 'y'] });
    this.wire = room.input() as unknown as { data: Input; send(): void };

    const callbacks = Callbacks.get(room);
    callbacks.onAdd('players', (p: any, key: unknown) => {
      const id = String(key);
      this.addFighter(id, p);
      if (id === this.me) {
        this.facingLeft = p.x > WORLD_W / 2;
        this.predict!.reconciler(p, {
          input: this.wire as never,
          fields: ['x', 'y'],
          step: (_ctx: unknown, s: { x: number; y: number }, cmd: Input) => applyMove(s, cmd, p.speed),
        } as never);
      }
    });
    callbacks.onRemove('players', (_p: unknown, key: unknown) => this.removeFighter(String(key)));
    callbacks.onAdd('bullets', (b: any, key: unknown) => {
      const id = String(key);
      const sprite = this.add.image(0, 0, b.owner === this.me ? TEX.bullet : TEX.enemyBullet).setDepth(400);
      sprite.setScale((BULLET_RADIUS_PX + 1.5) / ORB_RADIUS);
      this.world.add(sprite);
      this.bullets.set(id, sprite);
    });
    callbacks.onRemove('bullets', (_b: unknown, key: unknown) => {
      this.bullets.get(String(key))?.destroy();
      this.bullets.delete(String(key));
    });
    room.onDrop(() => this.sub.setText('Reconectando...'));
    room.onReconnect(() => this.sub.setText(''));
    room.onLeave((code: number) => {
      if (this.leaving || this.finished) return;
      if (code === CloseCode.FAILED_TO_RECONNECT) this.showResult('Conexão perdida', '');
      else this.showResult('Desconectado', '');
    });
  }

  private addFighter(id: string, p: { x: number; y: number; name: string; hp: number }) {
    const mine = id === this.me;
    const sprite = this.add.sprite(0, 0, TEX.atlas).setOrigin(0.5, 1).play(mine ? ANIM.playerIdle : ANIM.rivalIdle);
    const shadow = this.add.ellipse(0, 0, 12, 4, 0x000000, 0.35).setDepth(50);
    this.world.add([shadow, sprite]);
    const tag = this.toUi(this.add.text(0, 0, p.name, uiText(22, mine ? '#ffe08a' : '#ffffff')).setOrigin(0.5, 1));
    this.fighters.set(id, { sprite, shadow, tag, lastX: p.x, lastHp: p.hp });
  }

  private removeFighter(id: string) {
    const f = this.fighters.get(id);
    if (!f) return;
    f.sprite.destroy();
    f.shadow.destroy();
    f.tag.destroy();
    this.fighters.delete(id);
  }

  private currentInput(): Input {
    return this.touch.active ? this.touch.read() : readKeyboard(this.keys);
  }

  update(time: number) {
    this.rotateNotice.setVisible(isPortrait(window.innerWidth, window.innerHeight));
    const room = this.room;
    if (!room || !this.predict || !this.wire) return;
    const state = room.state as any;
    // The room exists a moment before its first state snapshot arrives. Drawing then
    // would throw, and an exception in Phaser's frame callback stops the game loop.
    if (!state?.players || !state?.bullets) return;
    const command = this.currentInput();

    // Send before reading: predict.tick() says how many fixed steps are due this frame.
    const steps = this.predict.tick(time);
    if (state.phase === 'fight') {
      for (let i = 0; i < steps; i++) {
        Object.assign(this.wire.data, command);
        this.wire.send();
      }
    }

    this.showPhase(state);
    for (const [id, p] of state.players as Map<string, any>) this.drawFighter(id, p, command);
    for (const [id, b] of state.bullets as Map<string, any>) {
      this.bullets.get(id)?.setPosition(ROOM_OFFSET_X + this.predict.value(b, 'x'), this.predict.value(b, 'y'));
    }
    this.drawHearts(state);
  }

  private showPhase(state: any) {
    this.cancel.setVisible(!this.finished && state.phase === 'waiting');
    if (this.finished) return;
    if (state.phase === 'waiting') {
      this.banner.setText('Esperando oponente...');
      this.sub.setText(this.sub.text === 'Reconectando...' ? this.sub.text : 'A sala aparece na lista para todos');
      this.overlay.setVisible(true);
    } else if (state.phase === 'countdown') {
      this.banner.setText(String(state.countdown || ''));
      this.sub.setText('');
      this.overlay.setVisible(true);
    } else if (state.phase === 'fight') {
      this.banner.setText('');
      if (this.sub.text !== 'Reconectando...') this.sub.setText('');
      this.overlay.setVisible(false);
    } else if (state.phase === 'over') {
      const won = state.winner === this.me;
      const title = state.winner === '' ? 'Empate' : won ? 'Você venceu!' : 'Você perdeu';
      this.showResult(title, REASON[state.reason]?.(won) ?? '');
    }
  }

  private drawFighter(id: string, p: any, command: Input) {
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
    if (p.hp > 0) {
      const anim = moving ? (mine ? ANIM.playerRun : ANIM.rivalRun) : (mine ? ANIM.playerIdle : ANIM.rivalIdle);
      if (f.sprite.anims.currentAnim?.key !== anim) f.sprite.play(anim);
    } else {
      f.sprite.stop().setFrame(mine ? FRAME.playerHit : FRAME.rivalHit);
    }
    if (p.hp < f.lastHp && mine) this.cameras.main.shake(80, 0.004);
    if (p.hp < f.lastHp && !mine) f.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else if (p.invuln < 27) f.sprite.clearTint();
    f.lastHp = p.hp;
    const blinkOff = p.invuln > 0 && Math.floor(p.invuln / 3) % 2 === 1;
    f.sprite.setPosition(ROOM_OFFSET_X + x, feetY + 1).setDepth(100 + feetY).setFlipX(facingLeft)
      .setAlpha(p.connected === false ? 0.4 : blinkOff ? 0.3 : 1);
    f.shadow.setPosition(ROOM_OFFSET_X + x, feetY);
    f.tag.setPosition((ROOM_OFFSET_X + x) * ZOOM, (feetY - 30) * ZOOM);
  }

  /** Own hearts top-left, the rival's top-right. */
  private drawHearts(state: any) {
    for (const [id, p] of state.players as Map<string, any>) {
      const mine = id === this.me;
      const hearts = mine ? this.myHearts : this.rivalHearts;
      const count = Math.ceil(p.maxHp / 2);
      while (hearts.length < count) {
        const i = hearts.length;
        const x = mine ? ROOM_OFFSET_X + 3 + i * 14 : WORLD_W - ROOM_OFFSET_X - 16 - i * 14;
        const heart = this.add.image(x, 2, TEX.atlas, FRAME.heartFull).setOrigin(0).setDepth(500);
        this.world.add(heart);
        hearts.push(heart);
      }
      hearts.forEach((heart, i) => {
        const left = p.hp - i * 2;
        heart.setFrame(left >= 2 ? FRAME.heartFull : left >= 1 ? FRAME.heartHalf : FRAME.heartEmpty);
      });
    }
  }

  private showResult(title: string, reason: string) {
    if (this.finished) return;
    this.finished = true;
    this.overlay.setVisible(true);
    this.banner.setText(title);
    this.sub.setText(reason ? `${reason}\n\ntoque para voltar` : 'toque para voltar');
    this.time.delayedCall(600, () => {
      const back = () => this.scene.start('MenuScene');
      this.input.once('pointerdown', back);
      this.input.once('pointerdownoutside', back);
      this.input.keyboard!.once('keydown', back);
    });
  }

  private leave() {
    this.leaving = true;
    this.predict?.dispose();
    void this.room?.leave();
  }
}
