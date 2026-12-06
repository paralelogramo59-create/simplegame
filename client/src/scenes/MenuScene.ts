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
    this.add.text(VIEW_W / 2, 52, 'Duelo na Masmorra', uiText(64)).setOrigin(0.5);
    this.add.sprite(70, 470, TEX.atlas).setScale(artScale(4)).play(ANIM.playerIdle);

    const nickText = this.add.text(48, 110, `Você: ${this.nick}`, uiText(30, '#ffffff')).setOrigin(0, 0.5);
    // Online results on this phone (solo matches don't count).
    this.add.text(48, 150, recordLine(readRecord(localStore())), uiText(22, '#cfc6b8')).setOrigin(0, 0.5);
    this.button(48 + nickText.width + 24, 110, 'trocar', 22, () => {
      this.nick = saveNickname(makeNickname(Math.random));
      nickText.setText(`Você: ${this.nick}`);
    }, 0);

    this.button(260, 195, 'Criar sala · 1 rodada', 30, () => this.startDuel({ mode: 'single' }));
    this.button(260, 260, 'Criar sala · Melhor de 3', 30, () => this.startDuel({ mode: 'bo3' }));
    this.button(260, 325, 'Convidar amigo', 30, () => this.showInvite());
    this.button(260, 390, 'Treinar sozinho', 30, () => this.scene.start('GameScene', { online: false }));
    this.button(260, 455, 'Boss rush', 30, () => this.scene.start('GameScene', { online: false, rush: true }));
    this.button(260, 520, 'Como jogar', 26, () => this.showHelp());
    if (this.sys.game.device.fullscreen.available) {
      // Fullscreen hides the browser bars on Android; must start from a tap (pointerup).
      this.button(VIEW_W - 48, 172, 'Tela cheia', 22, () => this.scale.toggleFullscreen(), 1);
    }
    // "Som" silences everything (music included); "Música" only the music.
    const musicLabel = () => (isMusicOn() ? 'Música: ligada' : 'Música: desligada');
    const music = this.button(VIEW_W - 48, 112, musicLabel(), 22, () => {
      setMusicOn(!isMusicOn());
      (music.list[1] as Phaser.GameObjects.Text).setText(musicLabel());
    }, 1);
    const soundLabel = () => (isMuted() ? 'Som: desligado' : 'Som: ligado');
    const sound = this.button(VIEW_W - 48, 52, soundLabel(), 22, () => {
      setMuted(!isMuted());
      (sound.list[1] as Phaser.GameObjects.Text).setText(soundLabel());
    }, 1);

    this.add.text(520, 170, 'Salas abertas', uiText(36)).setOrigin(0, 0.5);
    this.list = this.add.container(520, 220);
    this.status = this.add.text(520, 220, SEARCHING, uiText(26, '#cfc6b8'));
    this.time.delayedCall(SLOW_LOBBY_MS, () => {
      if (this.status.text === SEARCHING) this.status.setText('Conectando ao servidor...\npode levar até 1 minuto');
    });
    if (this.notice) {
      this.add.text(VIEW_W / 2, VIEW_H - 36, this.notice, uiText(28, '#ff9f8a')).setOrigin(0.5);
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
