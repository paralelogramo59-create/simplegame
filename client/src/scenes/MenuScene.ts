import Phaser from 'phaser';
import { ANIM, TEX } from './BootScene';
import { artScale } from '../art';
import { invitedRoom } from '../invite';
import { localStore, readRecord, recordLine } from '../record';
import { makeNickname, openRooms, roomLabel, type ListedRoom } from '../lobby';
import { watchLobby } from '../net';
import { isMuted, play, setMuted } from '../sfx';
import { isMusicOn, setMood, setMusicOn } from '../music';
import { onTap as onPress } from '../press';
import { BLEED, VIEW_H, VIEW_W, fitCameras, uiText } from '../view';
import { DESCENT_FLOORS, RUSH_LEVELS, type ItemId } from '@simplegame/shared';
import { ACHIEVEMENTS, readUnlocked } from '../achievements';
import { STICK_SIZES, VOLUMES, nextIn, settings, updateSettings } from '../settings';
import { FramedButton, PAL, chip, css, hitZone, iconPlate, panel } from '../ui/skin';

const NICK_KEY = 'simplegame.nick';
const MAX_LISTED = 5;
const ROW_H = 64;
const LOBBY_RETRY_MS = 3000;
/** After this long without a room list, say that connecting can be slow (a sleeping free server takes up to a minute to wake). */
const SLOW_LOBBY_MS = 4000;
const SEARCHING = 'Procurando salas...';

/** Reads the stored nickname, or makes and stores a new one. Storage can be unavailable. */
export function loadNickname(): string {
  try {
    const saved = localStorage.getItem(NICK_KEY);
    if (saved) return saved;
  } catch { /* private mode or blocked storage */ }
  return saveNickname(makeNickname(Math.random));
}

function saveNickname(nick: string): string {
  try { localStorage.setItem(NICK_KEY, nick); } catch { /* not persisted */ }
  return nick;
}

/** Title screen: who you are, create a room, the live list of open rooms, or train alone. */
export class MenuScene extends Phaser.Scene {
  private nick = '';
  private notice?: string;
  private list!: Phaser.GameObjects.Container;
  private status!: Phaser.GameObjects.Text;
  private onlinePanel!: Phaser.GameObjects.Container;
  private soloPanel!: Phaser.GameObjects.Container;
  private stopLobby: () => void = () => {};

  constructor() {
    super('MenuScene');
  }

  init(data: { notice?: string } = {}) {
    this.notice = data.notice;
  }

  create() {
    setMood('calm');
    this.nick = loadNickname();
    const invited = invitedRoom(location.search);
    // Followed once: the address forgets the room, so a failed join (or a reload) lands
    // on the plain menu instead of trying again.
    if (invited) history.replaceState(null, '', location.pathname);
    fitCameras(this, null, this.cameras.main);
    this.drawHall();
    // The two big choices: a door each, with a sign (and an icon) above it.
    this.door(270, 'Jogar online', 'menu_swords', () => this.onlinePanel.setVisible(true));
    this.door(754, 'Jogar sozinho', 'menu_skull', () => this.soloPanel.setVisible(true));
    this.add.sprite(VIEW_W / 2, 470, TEX.atlas).setScale(artScale(4)).play(ANIM.playerIdle).setDepth(5);
    this.drawBanner();
    this.drawCard();
    this.drawIcons();
    this.button(VIEW_W - 130, VIEW_H - 40, 'Como jogar', 24, () => this.showHelp()).setDepth(6);
    this.button(VIEW_W - 130, VIEW_H - 92, 'Opções', 24, () => this.showOptions()).setDepth(6);
    this.button(VIEW_W - 320, VIEW_H - 40, 'Conquistas', 24, () => this.showAchievements()).setDepth(6);

    this.onlinePanel = this.buildOnlinePanel();
    this.soloPanel = this.buildSoloPanel();
    if (this.notice) {
      this.add.text(VIEW_W / 2, 150, this.notice, uiText(26, '#ff9f8a')).setOrigin(0.5).setPadding(14, 6).setBackgroundColor('#1b1420').setDepth(10);
    }

    this.connectLobby();
    this.events.once('shutdown', () => this.stopLobby());
    if (invited) this.showInvited(invited);
  }

  /**
   * Opened from an invite link: one tap to go in. The tap lets a phone go fullscreen (and
   * lock landscape) before the floor starts, which the fullscreen icon would otherwise
   * be the only way to do.
   */
  private showInvited(roomId: string) {
    const shade = this.shade();
    const title = this.add.text(VIEW_W / 2, 150, 'Você foi convidado para um duelo!', uiText(48)).setOrigin(0.5);
    const panel = this.add.container(0, 0, [shade, title]).setDepth(200);
    const os = this.sys.game.device.os;
    const phone = os.android || os.iOS;
    const enter = this.button(VIEW_W / 2, 300, 'Entrar', 40, () => {
      if (phone && this.sys.game.device.fullscreen.available && !this.scale.isFullscreen) this.scale.startFullscreen();
      this.startDuel({ roomId });
    }).setDepth(201);
    const cancel = this.button(VIEW_W / 2, 430, 'Agora não', 26, () => {
      panel.destroy();
      enter.destroy();
      cancel.destroy();
    }).setDepth(201);
  }

  private connectLobby() {
    void watchLobby((rooms) => this.showRooms(rooms), () => this.lobbyOffline()).then((stop) => {
      if (this.sys.isActive()) this.stopLobby = stop;
      else stop();
    });
  }

  /** Clears the stale list and tries again shortly: a phone lock or a server restart drops the lobby. */
  private lobbyOffline() {
    if (!this.sys.isActive()) return;
    this.list.removeAll(true);
    this.status.setText('Servidor offline · tentando de novo...').setVisible(true);
    this.time.delayedCall(LOBBY_RETRY_MS, () => this.connectLobby());
  }

  /** A framed card with a coloured edge, a heading and bullet lines. */
  private textCard(box: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number, accent: number, title: string, lines: string[]) {
    const g = this.add.graphics();
    panel(g, x, y, w, h, { accent, alpha: 0.97 });
    box.add(g);
    box.add(this.add.text(x + 28, y + 40, title, uiText(32, css(PAL.goldHi))).setOrigin(0, 0.5));
    let ty = y + 84;
    for (const line of lines) {
      g.fillStyle(accent, 1).fillRect(x + 28, ty + 8, 6, 6);
      const t = this.add.text(x + 46, ty, line, { ...uiText(19, PAL.soft), strokeThickness: 2 }).setWordWrapWidth(w - 70);
      box.add(t);
      ty += t.height + 12;
    }
  }

  /** How to play: three cards over the menu. */
  private showHelp() {
    const box = this.add.container(0, 0).setDepth(200);
    box.add(this.shade());
    box.add(this.add.text(VIEW_W / 2, 42, 'Como jogar', uiText(52)).setOrigin(0.5));
    const sections: [string, number, string[]][] = [
      ['Controles', PAL.gold, [
        'Celular: o polegar esquerdo move; o direito mira e atira.',
        'Computador: WASD move, as setas miram e atiram.',
        'O botão Mochila (tecla [I]) mostra seus itens e as combinações que eles formam.',
      ]],
      ['Online', PAL.good, [
        'Cada um joga o seu andar: limpe as salas e vença o chefe.',
        'Depois, duelo 1x1 com os itens que você achou.',
        'Morreu no andar? Você duela com metade da vida.',
        'Melhor de 3: um andar novo a cada rodada.',
      ]],
      ['Sozinho', PAL.hurt, [
        'Treino: um andar e um duelo contra o computador.',
        `Descida: ${DESCENT_FLOORS} andares seguidos; itens, moedas e vida descem com você.`,
        'Boss rush: seis chefes e o Rei, com um item entre eles.',
      ]],
    ];
    const w = 296, h = 400, gap = 24, left = (VIEW_W - (3 * w + 2 * gap)) / 2;
    sections.forEach(([title, accent, lines], i) => this.textCard(box, left + i * (w + gap), 80, w, h, accent, title, lines));
    box.add(new FramedButton(this, VIEW_W / 2, VIEW_H - 50, 'Fechar', () => box.destroy()));
  }

  /** The local achievements: a medal for each, gold with a tick when earned. */
  private showAchievements() {
    const have = readUnlocked(localStore());
    const box = this.add.container(0, 0).setDepth(200);
    box.add(this.shade());
    box.add(this.add.text(VIEW_W / 2, 42, `Conquistas ${have.size}/${ACHIEVEMENTS.length}`, uiText(52)).setOrigin(0.5));
    const rows = Math.ceil(ACHIEVEMENTS.length / 2), w = 452, h = 66, gap = 14, colGap = 24;
    const left = (VIEW_W - (2 * w + colGap)) / 2;
    ACHIEVEMENTS.forEach((a, i) => {
      const x = left + Math.floor(i / rows) * (w + colGap), y = 92 + (i % rows) * (h + gap);
      const got = have.has(a.id);
      const g = this.add.graphics();
      panel(g, x, y, w, h, { accent: got ? PAL.good : PAL.plateHi, alpha: 0.97 });
      const mx = x + 42, my = y + h / 2;
      if (got) {
        g.fillStyle(PAL.ink, 1).fillCircle(mx, my, 18).fillStyle(PAL.gold, 1).fillCircle(mx, my, 15);
        g.lineStyle(4, PAL.ink, 1).beginPath().moveTo(mx - 7, my).lineTo(mx - 2, my + 6).lineTo(mx + 8, my - 6).strokePath();
      } else {
        g.lineStyle(3, PAL.plateHi, 1).strokeCircle(mx, my, 15);
      }
      box.add([
        g,
        this.add.text(x + 74, y + 21, a.name, uiText(22, got ? css(PAL.goldHi) : PAL.dim)).setOrigin(0, 0.5),
        this.add.text(x + 74, y + 46, a.text, { ...uiText(15, got ? PAL.soft : PAL.dim), strokeThickness: 2 }).setOrigin(0, 0.5),
      ]);
    });
    box.add(new FramedButton(this, VIEW_W / 2, VIEW_H - 50, 'Fechar', () => box.destroy()));
  }

  /** Options: effects and music volume, touch stick size, auto-aim; each value button cycles it and saves it. */
  private showOptions() {
    const box = this.add.container(0, 0).setDepth(200);
    box.add(this.shade());
    box.add(this.add.text(VIEW_W / 2, 48, 'Opções', uiText(52)).setOrigin(0.5));
    const pct = (v: number) => (v === 0 ? 'desligado' : `${Math.round(v * 100)}%`);
    const size = () => STICK_SIZES.find((x) => x.scale === settings().stick) ?? STICK_SIZES[1];
    const rows: { label: string; value: () => string; change: () => void }[] = [
      { label: 'Efeitos', value: () => pct(settings().sfx), change: () => updateSettings({ sfx: nextIn(VOLUMES, settings().sfx) }) },
      { label: 'Música', value: () => pct(settings().music), change: () => updateSettings({ music: nextIn(VOLUMES, settings().music) }) },
      { label: 'Botões do toque', value: () => size().name, change: () => updateSettings({ stick: nextIn(STICK_SIZES, size()).scale }) },
      { label: 'Mira automática', value: () => (settings().autoAim ? 'ligada' : 'desligada'), change: () => updateSettings({ autoAim: !settings().autoAim }) },
    ];
    const w = 700, h = 70, left = (VIEW_W - w) / 2;
    const buttons: FramedButton[] = [];
    rows.forEach((r, i) => {
      const y = 104 + i * 84;
      const g = this.add.graphics();
      panel(g, left, y, w, h, { accent: PAL.gold, alpha: 0.97 });
      box.add([g, this.add.text(left + 34, y + h / 2, r.label, uiText(28)).setOrigin(0, 0.5)]);
      const b = new FramedButton(this, left + w - 34 - 120, y + h / 2, r.value(), () => {
        r.change();
        b.setText(r.value());
      });
      buttons.push(b);
      box.add(b);
    });
    box.add(this.add.text(VIEW_W / 2, 462, 'Mira automática: no celular, com o polegar da mira parado, atira no inimigo mais perto.', { ...uiText(19, PAL.soft), strokeThickness: 2 }).setOrigin(0.5));
    box.add(new FramedButton(this, VIEW_W / 2, VIEW_H - 50, 'Fechar', () => box.destroy()));
  }

  /** Invite a friend: pick the match type; the room stays out of the list and is shared by link. */
  private showInvite() {
    const box = this.add.container(0, 0).setDepth(200);
    // The online panel under it is hidden so it does not show through.
    this.onlinePanel.setVisible(false);
    box.add(this.shade());
    const w = 640, h = 340, x = (VIEW_W - w) / 2, y = 120;
    const g = this.add.graphics();
    panel(g, x, y, w, h, { accent: PAL.gold, alpha: 0.97 });
    box.add([
      g,
      this.add.text(VIEW_W / 2, y + 50, 'Convidar amigo', uiText(44, css(PAL.goldHi))).setOrigin(0.5),
      this.add.text(VIEW_W / 2, y + 108, 'A sala não aparece na lista: só entra quem tiver o link.', { ...uiText(20, PAL.soft), strokeThickness: 2 }).setOrigin(0.5),
      new FramedButton(this, VIEW_W / 2 - 150, y + 190, '1 rodada', () => this.startDuel({ mode: 'single', invite: true }), PAL.plate, 240),
      new FramedButton(this, VIEW_W / 2 + 150, y + 190, 'Melhor de 3', () => this.startDuel({ mode: 'bo3', invite: true }), PAL.plate, 240),
      new FramedButton(this, VIEW_W / 2, y + 276, 'Cancelar', () => {
        box.destroy();
        this.onlinePanel.setVisible(true);
      }),
    ]);
  }

  private startDuel(target: { mode: 'single' | 'bo3'; invite?: boolean } | { roomId: string }) {
    this.scene.start('DuelScene', { ...target, nick: this.nick });
  }

  /** The dim brick hall: walls, a stone floor, flickering torches and two monsters in the dark corners. */
  private drawHall() {
    const cols = VIEW_W / 64, rows = VIEW_H / 64;
    // Past the canvas edge too, so a wider or taller screen shows more hall, not bars.
    for (let r = -3; r < rows + 3; r++) {
      for (let c = -4; c < cols + 4; c++) {
        const floor = r >= rows - 2;
        this.add.image(c * 64, r * 64, TEX.atlas, floor ? 'floor_1' : 'wall_mid').setOrigin(0).setTint(floor ? 0x8a7a88 : 0x6a5a68).setDepth(-2);
      }
    }
    for (const x of [232, 792]) {
      const glow = this.add.circle(x, 110, 80, 0xff9a30, 0.16).setDepth(-1);
      this.tweens.add({ targets: glow, alpha: 0.28, scale: 1.12, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const torch = this.add.image(x, 110, TEX.atlas, 'menu_torch').setDepth(1);
      this.tweens.add({ targets: torch, scaleY: 1.05, duration: 260, yoyo: true, repeat: -1 });
    }
    // Two monsters waiting in the dark, in the corners.
    this.add.sprite(66, 330, TEX.atlas).setScale(artScale(4)).setTint(0x9a8aa8).setAlpha(0.9).setDepth(0).play('skeleton');
    this.add.sprite(VIEW_W - 66, 330, TEX.atlas).setScale(artScale(4)).setFlipX(true).setTint(0x9a8aa8).setAlpha(0.9).setDepth(0).play('pumpkin');
  }

  /** The hanging banner with the game's name. */
  private drawBanner() {
    const banner = this.add.image(VIEW_W / 2, 66, TEX.atlas, 'menu_banner').setDepth(3);
    banner.setScale(440 / banner.width);
    this.add.text(VIEW_W / 2, 58, 'Duelo na Masmorra', uiText(40)).setOrigin(0.5).setDepth(4);
  }

  /** A door with its sign: tap it to go through. */
  private door(x: number, label: string, icon: string, onTap: () => void) {
    const door = this.add.image(x, 352, TEX.atlas, 'menu_door').setDepth(2);
    door.setScale(260 / door.width);
    // The whole door, its sign and its icon are one big button.
    const hit = this.add.rectangle(x, 306, 300, 352, 0xffffff, 0).setDepth(5).setInteractive({ useHandCursor: true });
    hit.on('pointerdown', () => door.setTint(0xcccccc));
    hit.on('pointerout', () => door.clearTint());
    hit.on('pointerup', () => door.clearTint());
    onPress(hit, () => {
      play('click');
      onTap();
    });
    this.add.image(x, 160, TEX.atlas, icon).setScale(0.8).setDepth(3);
    this.add.nineslice(x, 206, TEX.atlas, 'menu_panel', 290, 58, 20, 20, 20, 20).setDepth(3);
    this.add.text(x, 206, label, uiText(30)).setOrigin(0.5).setDepth(4);
  }

  /** Who you are and how you are doing online (solo matches don't count). */
  private drawCard() {
    this.add.nineslice(20, VIEW_H - 92, TEX.atlas, 'menu_panel', 410, 84, 20, 20, 20, 20).setOrigin(0).setDepth(6);
    const nickText = this.add.text(40, VIEW_H - 72, `Você: ${this.nick}`, uiText(26, '#ffffff')).setOrigin(0, 0.5).setDepth(7);
    this.add.text(40, VIEW_H - 40, recordLine(readRecord(localStore())), uiText(20, '#cfc6b8')).setOrigin(0, 0.5).setDepth(7);
    this.button(352, VIEW_H - 70, 'trocar', 20, () => {
      this.nick = saveNickname(makeNickname(Math.random));
      nickText.setText(`Você: ${this.nick}`);
    }, 0.5).setDepth(8);
  }

  /** Sound, music and fullscreen as little square buttons in the top-right corner. */
  private drawIcons() {
    const make = (x: number, icon: string, isOff: () => boolean, onTap: () => void) => {
      this.add.nineslice(x, 42, TEX.atlas, 'menu_panel', 60, 60, 20, 20, 20, 20).setDepth(6);
      this.add.image(x, 42, TEX.atlas, icon).setScale(0.62).setDepth(7);
      const slash = this.add.rectangle(x, 42, 52, 5, 0xe04a3a).setAngle(-45).setDepth(8).setVisible(isOff());
      // A bigger target than the button looks: thumbs miss small icons.
      const hit = this.add.rectangle(x, 42, 80, 84, 0xffffff, 0).setDepth(9).setInteractive({ useHandCursor: true });
      onPress(hit, () => {
        play('click');
        onTap();
        slash.setVisible(isOff());
      });
    };
    // "Som" silences everything (music included); "Música" only the music.
    make(VIEW_W - 46, 'menu_sound', () => isMuted(), () => setMuted(!isMuted()));
    make(VIEW_W - 130, 'menu_music', () => !isMusicOn(), () => setMusicOn(!isMusicOn()));
    // Fullscreen hides the browser bars on Android; must start from a tap (pointerup).
    if (this.sys.game.device.fullscreen.available) make(VIEW_W - 214, 'menu_full', () => false, () => this.scale.toggleFullscreen());
  }

  /** Dims the screen behind a panel and swallows taps. */
  private shade(): Phaser.GameObjects.Rectangle {
    return this.add.rectangle(-BLEED, -BLEED, VIEW_W + 2 * BLEED, VIEW_H + 2 * BLEED, 0x1b1420, 0.94).setOrigin(0).setInteractive();
  }

  /** "Jogar online": a card to make a room or invite a friend, and a card with the live list of open rooms. */
  private buildOnlinePanel(): Phaser.GameObjects.Container {
    const box = this.add.container(0, 0).setDepth(200).setVisible(false);
    box.add(this.shade());
    box.add(this.add.text(VIEW_W / 2, 42, 'Jogar online', uiText(52)).setOrigin(0.5));
    const top = 92, h = 400, make = { x: 44, w: 340 }, open = { x: 408, w: 572 };
    const card = (x: number, w: number, accent: number, title: string) => {
      const g = this.add.graphics();
      panel(g, x, top, w, h, { accent, alpha: 0.97 });
      box.add([g, this.add.text(x + 28, top + 40, title, uiText(32, css(PAL.goldHi))).setOrigin(0, 0.5)]);
    };
    card(make.x, make.w, PAL.gold, 'Criar sala');
    const cx = make.x + make.w / 2;
    box.add([
      new FramedButton(this, cx, top + 118, '1 rodada', () => this.startDuel({ mode: 'single' }), PAL.plate, 280),
      new FramedButton(this, cx, top + 190, 'Melhor de 3', () => this.startDuel({ mode: 'bo3' }), PAL.plate, 280),
      this.add.text(cx, top + 262, 'Sala fechada: só entra quem tiver o link.', { ...uiText(18, PAL.soft), strokeThickness: 2 }).setOrigin(0.5).setWordWrapWidth(make.w - 56).setAlign('center'),
      new FramedButton(this, cx, top + 332, 'Convidar amigo', () => this.showInvite(), PAL.plate, 280),
    ]);
    card(open.x, open.w, PAL.good, 'Salas abertas');
    this.list = this.add.container(0, 0);
    this.status = this.add.text(open.x + open.w / 2, top + h / 2, SEARCHING, uiText(26, PAL.soft)).setOrigin(0.5).setAlign('center');
    box.add([this.list, this.status]);
    this.time.delayedCall(SLOW_LOBBY_MS, () => {
      if (this.status.text === SEARCHING) this.status.setText('Conectando ao servidor...\npode levar até 1 minuto');
    });
    box.add(new FramedButton(this, VIEW_W / 2, VIEW_H - 40, 'Voltar', () => box.setVisible(false)));
    return box;
  }

  /** "Jogar sozinho": one card for each way to play alone. */
  private buildSoloPanel(): Phaser.GameObjects.Container {
    const box = this.add.container(0, 0).setDepth(200).setVisible(false);
    box.add(this.shade());
    box.add(this.add.text(VIEW_W / 2, 42, 'Jogar sozinho', uiText(52)).setOrigin(0.5));
    const start = (data: object) => () => this.scene.start('GameScene', data);
    const cards: { icon: ItemId; title: string; accent: number; text: string; buttons: [string, () => void][] }[] = [
      { icon: 'cafe', title: 'Treino', accent: PAL.gold, text: 'Um andar e, no fim, um duelo contra o computador.', buttons: [['Treinar', start({ online: false })]] },
      {
        icon: 'bota', title: 'Descida', accent: PAL.good, text: `${DESCENT_FLOORS} andares seguidos: itens, moedas e vida descem com você.`,
        buttons: [['Descer', () => this.scene.start('GameScene', { descent: { seed: Date.now() >>> 0, n: 1, ticks: 0 } })]],
      },
      {
        icon: 'coroa', title: 'Boss rush', accent: PAL.hurt, text: 'Seis chefes e o Rei, com um item entre eles.',
        buttons: RUSH_LEVELS.map((l, level): [string, () => void] => [l.name, start({ online: false, rush: true, level })]),
      },
    ];
    const w = 296, h = 400, gap = 24, top = 80, left = (VIEW_W - (3 * w + 2 * gap)) / 2;
    cards.forEach((c, i) => {
      const x = left + i * (w + gap);
      const g = this.add.graphics();
      panel(g, x, top, w, h, { accent: c.accent, alpha: 0.97 });
      box.add(g);
      box.add(iconPlate(this, c.icon, x + 62, top + 56, 64));
      box.add(this.add.text(x + 104, top + 56, c.title, uiText(32, css(PAL.goldHi))).setOrigin(0, 0.5));
      box.add(this.add.text(x + 28, top + 108, c.text, { ...uiText(20, PAL.soft), strokeThickness: 2 }).setWordWrapWidth(w - 52));
      c.buttons.forEach(([label, press], k) => {
        const fromBottom = c.buttons.length - 1 - k;
        box.add(new FramedButton(this, x + w / 2, top + h - 49 - fromBottom * 66, label, press));
      });
    });
    box.add(new FramedButton(this, VIEW_W / 2, VIEW_H - 50, 'Voltar', () => box.setVisible(false)));
    return box;
  }

  /** One framed strip for each open room; the whole strip is the button. */
  private showRooms(all: ListedRoom[]) {
    this.list.removeAll(true);
    const rooms = openRooms(all).slice(0, MAX_LISTED);
    this.status.setText('Nenhuma sala aberta.\nCrie uma!').setVisible(rooms.length === 0);
    const x = 408 + 20, w = 572 - 40, h = ROW_H - 10;
    rooms.forEach((r, i) => {
      const y = 92 + 84 + i * ROW_H;
      const g = this.add.graphics();
      panel(g, x, y, w, h, { accent: PAL.good, alpha: 0.97, shadow: false });
      const join = chip(this, 0, 0, 'Entrar', PAL.gold, css(PAL.ink), 18);
      join.obj.setPosition(x + w - join.w - 18, y + (h - join.h) / 2);
      const zone = hitZone(this, x + w / 2, y + h / 2, w, h);
      onPress(zone, () => {
        play('click');
        this.startDuel({ roomId: r.roomId });
      });
      this.list.add([g, this.add.text(x + 24, y + h / 2, roomLabel(r), uiText(24)).setOrigin(0, 0.5), join.obj, zone]);
    });
  }

  /** A tappable label on a dark panel. Fires on release so a drag off the button cancels. */
  private button(x: number, y: number, label: string, size: number, onTap: () => void, originX = 0.5) {
    const text = this.add.text(0, 0, label, uiText(size, '#ffe08a')).setOrigin(originX, 0.5);
    const padX = 20, padY = 12;
    const w = text.width + padX * 2, h = text.height + padY * 2;
    // The panel wraps the text wherever its origin puts it (left, centre or right aligned).
    const left = -text.width * originX - padX;
    const bg = this.add.rectangle(left, -h / 2, w, h, 0x3b2a3a).setOrigin(0).setStrokeStyle(3, 0xffe08a, 0.6);
    // The panel itself takes the taps: a Container's hit area is offset by half its size.
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerdown', () => bg.setFillStyle(0x5a4060));
    bg.on('pointerout', () => bg.setFillStyle(0x3b2a3a));
    bg.on('pointerup', () => bg.setFillStyle(0x3b2a3a));
    onPress(bg, () => {
      play('click');
      onTap();
    });
    return this.add.container(x, y, [bg, text]);
  }
}
