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
    this.door(270, 'Jogar online', 'menu_swords', () => this.openPanel(this.onlinePanel));
    this.door(754, 'Jogar sozinho', 'menu_skull', () => this.openPanel(this.soloPanel));
    this.add.sprite(VIEW_W / 2, 470, TEX.atlas).setScale(artScale(4)).play(ANIM.playerIdle).setDepth(5);
    this.drawBanner();
    this.drawCard();
    this.drawIcons();
    this.button(VIEW_W - 130, VIEW_H - 40, 'Como jogar', 24, () => this.showHelp()).setDepth(6);

    this.onlinePanel = this.buildOnlinePanel();
    this.soloPanel = this.buildSoloPanel();
    if (this.notice) {
      this.add.text(VIEW_W / 2, 150, this.notice, uiText(26, '#ff9f8a')).setOrigin(0.5).setDepth(6);
    }

    this.connectLobby();
    this.events.once('shutdown', () => this.stopLobby());
    if (invited) this.showInvited(invited);
  }

  /**
   * Opened from an invite link: one tap to go in. The tap lets a phone go fullscreen (and
   * lock landscape) before the floor starts, which the menu's "Tela cheia" would otherwise
   * be the only way to do.
   */
  private showInvited(roomId: string) {
    const shade = this.add.rectangle(-BLEED, -BLEED, VIEW_W + 2 * BLEED, VIEW_H + 2 * BLEED, 0x1b1420, 0.94)
      .setOrigin(0).setInteractive();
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

  /** How to play: controls and how a match goes, on a panel over the menu. */
  private showHelp() {
    const lines = [
      'Controles: polegar esquerdo move, polegar direito mira e atira.',
      'No computador: WASD move, setas miram e atiram.',
      '',
      'Partida: os dois jogam o mesmo andar da masmorra.',
      'Limpe as salas, pegue itens e vença o chefe para descer a escada.',
      'Depois vem o duelo 1x1 com os itens que você encontrou.',
      'Morreu no andar? Você duela com metade da vida.',
      'Melhor de 3: um andar novo a cada rodada, cada uma numa fase mais funda.',
      'Boss rush: sozinho, os 6 chefes em sequência, com um item entre eles.',
    ];
    const shade = this.add.rectangle(-BLEED, -BLEED, VIEW_W + 2 * BLEED, VIEW_H + 2 * BLEED, 0x1b1420, 0.94)
      .setOrigin(0).setInteractive();
    const title = this.add.text(VIEW_W / 2, 70, 'Como jogar', uiText(48)).setOrigin(0.5);
    const body = this.add.text(VIEW_W / 2, 280, lines.join('\n'), uiText(24, '#ffffff'))
      .setOrigin(0.5).setAlign('center').setLineSpacing(8);
    const panel = this.add.container(0, 0, [shade, title, body]).setDepth(200);
    const close = this.button(VIEW_W / 2, VIEW_H - 60, 'Fechar', 28, () => {
      panel.destroy();
      close.destroy();
    });
    close.setDepth(201);
  }

  /** Invite a friend: pick the match type; the room stays out of the list and is shared by link. */
  private showInvite() {
    const shade = this.add.rectangle(-BLEED, -BLEED, VIEW_W + 2 * BLEED, VIEW_H + 2 * BLEED, 0x1b1420, 0.94)
      .setOrigin(0).setInteractive();
    const title = this.add.text(VIEW_W / 2, 110, 'Convidar amigo', uiText(48)).setOrigin(0.5);
    const body = this.add.text(VIEW_W / 2, 180, 'A sala não aparece na lista: só entra quem tiver o link.', uiText(24, '#ffffff'))
      .setOrigin(0.5);
    const panel = this.add.container(0, 0, [shade, title, body]).setDepth(200);
    const buttons = [
      this.button(VIEW_W / 2 - 170, 290, '1 rodada', 30, () => this.startDuel({ mode: 'single', invite: true })),
      this.button(VIEW_W / 2 + 170, 290, 'Melhor de 3', 30, () => this.startDuel({ mode: 'bo3', invite: true })),
      this.button(VIEW_W / 2, 420, 'Cancelar', 28, () => {
        panel.destroy();
        buttons.forEach((b) => b.destroy());
      }),
    ];
    buttons.forEach((b) => b.setDepth(201));
  }

  private startDuel(target: { mode: 'single' | 'bo3'; invite?: boolean } | { roomId: string }) {
    this.scene.start('DuelScene', { ...target, nick: this.nick });
  }

  /** The dim brick hall: walls, a stone floor, flickering torches and two monsters in the dark corners. */
  private drawHall() {
    const cols = VIEW_W / 64, rows = VIEW_H / 64;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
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
    const door = this.add.image(x, 352, TEX.atlas, 'menu_door').setDepth(2).setInteractive({ useHandCursor: true });
    door.setScale(260 / door.width);
    door.on('pointerdown', () => door.setTint(0xcccccc));
    door.on('pointerout', () => door.clearTint());
    door.on('pointerup', () => door.clearTint());
    onPress(door, () => {
      play('click');
      onTap();
    });
    this.add.image(x, 160, TEX.atlas, icon).setScale(0.8).setDepth(3);
    this.add.nineslice(x, 206, TEX.atlas, 'menu_panel', 290, 58, 20, 20, 20, 20).setDepth(3);
    this.add.text(x, 206, label, uiText(30)).setOrigin(0.5).setDepth(4);
  }

  /** Who you are and how you are doing online (solo matches don't count). */
  private drawCard() {
    this.add.nineslice(20, VIEW_H - 94, TEX.atlas, 'menu_panel', 360, 84, 20, 20, 20, 20).setOrigin(0).setDepth(6);
    const nickText = this.add.text(40, VIEW_H - 76, `Você: ${this.nick}`, uiText(26, '#ffffff')).setOrigin(0, 0.5).setDepth(7);
    this.add.text(40, VIEW_H - 44, recordLine(readRecord(localStore())), uiText(20, '#cfc6b8')).setOrigin(0, 0.5).setDepth(7);
    this.button(300, VIEW_H - 76, 'trocar', 20, () => {
      this.nick = saveNickname(makeNickname(Math.random));
      nickText.setText(`Você: ${this.nick}`);
    }, 0.5).setDepth(8);
  }

  /** Sound, music and fullscreen as little square buttons in the top-right corner. */
  private drawIcons() {
    const make = (x: number, icon: string, isOff: () => boolean, onTap: () => void) => {
      this.add.nineslice(x, 40, TEX.atlas, 'menu_panel', 60, 60, 20, 20, 20, 20).setDepth(6);
      this.add.image(x, 40, TEX.atlas, icon).setScale(0.62).setDepth(7);
      const slash = this.add.rectangle(x, 40, 52, 5, 0xe04a3a).setAngle(-45).setDepth(8).setVisible(isOff());
      const hit = this.add.rectangle(x, 40, 60, 60, 0xffffff, 0).setDepth(9).setInteractive({ useHandCursor: true });
      onPress(hit, () => {
        play('click');
        onTap();
        slash.setVisible(isOff());
      });
    };
    // "Som" silences everything (music included); "Música" only the music.
    make(VIEW_W - 40, 'menu_sound', () => isMuted(), () => setMuted(!isMuted()));
    make(VIEW_W - 108, 'menu_music', () => !isMusicOn(), () => setMusicOn(!isMusicOn()));
    // Fullscreen hides the browser bars on Android; must start from a tap (pointerup).
    if (this.sys.game.device.fullscreen.available) make(VIEW_W - 176, 'menu_full', () => false, () => this.scale.toggleFullscreen());
  }

  private openPanel(panel: Phaser.GameObjects.Container) {
    panel.setVisible(true);
  }

  /** Dims the screen behind a panel and swallows taps. */
  private shade(): Phaser.GameObjects.Rectangle {
    return this.add.rectangle(-BLEED, -BLEED, VIEW_W + 2 * BLEED, VIEW_H + 2 * BLEED, 0x1b1420, 0.94).setOrigin(0).setInteractive();
  }

  /** "Jogar online": make a room, invite a friend, or join one from the live list of open rooms. */
  private buildOnlinePanel(): Phaser.GameObjects.Container {
    const panel = this.add.container(0, 0).setDepth(200).setVisible(false);
    panel.add(this.shade());
    panel.add(this.add.text(VIEW_W / 2, 56, 'Jogar online', uiText(52)).setOrigin(0.5));
    panel.add(this.button(260, 170, 'Criar sala · 1 rodada', 26, () => this.startDuel({ mode: 'single' })));
    panel.add(this.button(260, 245, 'Criar sala · Melhor de 3', 26, () => this.startDuel({ mode: 'bo3' })));
    panel.add(this.button(260, 320, 'Convidar amigo', 26, () => this.showInvite()));
    panel.add(this.add.text(520, 150, 'Salas abertas', uiText(36)).setOrigin(0, 0.5));
    this.list = this.add.container(520, 200);
    this.status = this.add.text(520, 200, SEARCHING, uiText(26, '#cfc6b8'));
    panel.add([this.list, this.status]);
    this.time.delayedCall(SLOW_LOBBY_MS, () => {
      if (this.status.text === SEARCHING) this.status.setText('Conectando ao servidor...\npode levar até 1 minuto');
    });
    panel.add(this.button(VIEW_W / 2, VIEW_H - 60, 'Voltar', 28, () => panel.setVisible(false)));
    return panel;
  }

  /** "Jogar sozinho": train on a floor, or run the six bosses. */
  private buildSoloPanel(): Phaser.GameObjects.Container {
    const panel = this.add.container(0, 0).setDepth(200).setVisible(false);
    panel.add(this.shade());
    panel.add(this.add.text(VIEW_W / 2, 70, 'Jogar sozinho', uiText(52)).setOrigin(0.5));
    panel.add(this.button(VIEW_W / 2, 200, 'Treinar sozinho', 32, () => this.scene.start('GameScene', { online: false })));
    panel.add(this.add.text(VIEW_W / 2, 252, 'Um andar, depois um duelo contra o computador', uiText(22, '#cfc6b8')).setOrigin(0.5));
    panel.add(this.button(VIEW_W / 2, 330, 'Boss rush', 32, () => this.scene.start('GameScene', { online: false, rush: true })));
    panel.add(this.add.text(VIEW_W / 2, 382, 'Os 6 chefes em sequência, com um item entre eles', uiText(22, '#cfc6b8')).setOrigin(0.5));
    panel.add(this.button(VIEW_W / 2, VIEW_H - 60, 'Voltar', 28, () => panel.setVisible(false)));
    return panel;
  }

  private showRooms(all: ListedRoom[]) {
    this.list.removeAll(true);
    const rooms = openRooms(all).slice(0, MAX_LISTED);
    this.status.setText('Nenhuma sala aberta. Crie uma!').setVisible(rooms.length === 0);
    rooms.forEach((r, i) => {
      const y = i * ROW_H;
      this.list.add(this.add.text(0, y, roomLabel(r), uiText(24, '#ffffff')).setOrigin(0, 0.5));
      this.list.add(this.button(370, y, 'Entrar', 24, () => this.startDuel({ roomId: r.roomId }), 0));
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
