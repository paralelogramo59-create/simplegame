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
import { BLEED, VIEW_H, VIEW_W, bodyText, fitCameras, uiText } from '../view';
import { DESCENT_FLOORS, RUSH_LEVELS, type ItemId } from '@simplegame/shared';
import { ACHIEVEMENTS, readUnlocked } from '../achievements';
import { STICK_SIZES, VOLUMES, nextIn, settings, updateSettings } from '../settings';
import { FramedButton, PAL, chip, css, divider, hitZone, iconPlate, panel, popInModal, shade } from '../ui/skin';

const NICK_KEY = 'simplegame.nick';
const MAX_LISTED = 5;
const ROW_H = 60;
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

/** Title screen: who you are, create a room, the live list of open rooms, or play solo. */
export class MenuScene extends Phaser.Scene {
  private nick = '';
  private notice?: string;
  private list!: Phaser.GameObjects.Container;
  private status!: Phaser.GameObjects.Text;
  private onlinePanel!: Phaser.GameObjects.Container;
  private soloPanel!: Phaser.GameObjects.Container;
  private activeDialog?: Phaser.GameObjects.Container;
  private stopLobby: () => void = () => {};

  constructor() {
    super('MenuScene');
  }

  init(data: { notice?: string } = {}) {
    this.notice = data.notice;
    this.activeDialog = undefined;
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

    // The two main choices: dungeon doors with clear subtitles and hover glow.
    this.door(276, 'Jogar online', 'Duelo 1×1', 'menu_swords', PAL.good, () => this.openPanel(this.onlinePanel));
    this.door(748, 'Jogar sozinho', 'Treino, Descida e Chefes', 'menu_skull', PAL.gold, () => this.openPanel(this.soloPanel));

    // Hero standing cleanly between the doors, above the bottom bar.
    this.add.ellipse(VIEW_W / 2, 444, 56, 16, 0x09060d, 0.5).setDepth(4);
    this.add.sprite(VIEW_W / 2, 434, TEX.atlas).setScale(artScale(4)).play(ANIM.playerIdle).setDepth(5);

    this.drawBanner();
    this.drawCard();
    this.drawIcons();
    this.drawBottomActions();

    this.onlinePanel = this.buildOnlinePanel();
    this.soloPanel = this.buildSoloPanel();
    if (this.notice) this.drawNotice(this.notice);

    this.input.keyboard?.on('keydown-ESC', () => this.closeTopModal());
    this.connectLobby();
    this.events.once('shutdown', () => this.stopLobby());
    if (invited) this.showInvited(invited);
  }

  private openPanel(p: Phaser.GameObjects.Container) {
    p.setVisible(true);
    popInModal(this, p);
  }

  private closeTopModal() {
    if (this.activeDialog) {
      this.activeDialog.destroy();
      this.activeDialog = undefined;
      return;
    }
    if (this.onlinePanel.visible) this.onlinePanel.setVisible(false);
    else if (this.soloPanel.visible) this.soloPanel.setVisible(false);
  }

  private openDialog(box: Phaser.GameObjects.Container) {
    this.activeDialog?.destroy();
    this.activeDialog = box;
    popInModal(this, box);
  }

  private closeDialog(box: Phaser.GameObjects.Container) {
    box.destroy();
    if (this.activeDialog === box) this.activeDialog = undefined;
  }

  /** Framed ruby warning banner when returning from a failed join / disconnect. */
  private drawNotice(message: string) {
    const t = this.add.text(0, 0, message, uiText(21, '#ffd4cc')).setOrigin(0.5);
    const w = Math.max(320, Math.ceil(t.width) + 56), h = 44;
    const g = this.add.graphics();
    panel(g, -w / 2, -h / 2, w, h, { fill: PAL.danger, edge: PAL.hurt, accent: PAL.hurt, alpha: 0.96 });
    const box = this.add.container(VIEW_W / 2, 134, [g, t]).setDepth(12);
    popInModal(this, box);
  }

  /**
   * Opened from an invite link: one tap to go in. The tap lets a phone go fullscreen (and
   * lock landscape) before the floor starts.
   */
  private showInvited(roomId: string) {
    const box = this.add.container(0, 0).setDepth(200);
    box.add(this.shade());
    const w = 640, h = 328, x = (VIEW_W - w) / 2, y = 124;
    const g = this.add.graphics();
    panel(g, x, y, w, h, { edge: PAL.gold, ornate: true, alpha: 0.98 });
    divider(g, x + 56, y + 84, w - 112, PAL.gold, 0.85);
    const os = this.sys.game.device.os;
    const phone = os.android || os.iOS;
    box.add([
      g,
      this.add.text(VIEW_W / 2, y + 48, 'Convite de duelo!', uiText(42, css(PAL.goldHi))).setOrigin(0.5),
      this.add.text(VIEW_W / 2, y + 124, 'Um amigo chamou você para um duelo na masmorra.', bodyText(20, PAL.soft)).setOrigin(0.5).setWordWrapWidth(w - 70).setAlign('center'),
      new FramedButton(this, VIEW_W / 2, y + 196, 'Entrar na sala', () => {
        if (phone && this.sys.game.device.fullscreen.available && !this.scale.isFullscreen) this.scale.startFullscreen();
        this.startDuel({ roomId });
      }, PAL.primary, 280),
      new FramedButton(this, VIEW_W / 2, y + 268, 'Agora não', () => this.closeDialog(box), PAL.plate, 200, 22, 48),
    ]);
    this.openDialog(box);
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
    this.status.setText('Servidor offline\nTentando conectar de novo...').setVisible(true);
    this.time.delayedCall(LOBBY_RETRY_MS, () => this.connectLobby());
  }

  /** A framed info card with a coloured edge, ornamental divider and crisp body bullets. */
  private textCard(box: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number, accent: number, title: string, lines: string[]) {
    const g = this.add.graphics();
    panel(g, x, y, w, h, { accent, edge: PAL.brass, alpha: 0.97 });
    divider(g, x + 28, y + 66, w - 56, accent, 0.75);
    box.add(g);
    box.add(this.add.text(x + 28, y + 38, title, uiText(30, css(PAL.goldHi))).setOrigin(0, 0.5));
    let ty = y + 84;
    for (const line of lines) {
      g.fillStyle(accent, 1).fillRect(x + 28, ty + 8, 6, 6);
      const t = this.add.text(x + 44, ty, line, bodyText(17, PAL.soft)).setWordWrapWidth(w - 68);
      box.add(t);
      ty += t.height + 14;
    }
  }

  /** How to play: three clear dungeon cards over the menu. */
  private showHelp() {
    const box = this.add.container(0, 0).setDepth(200);
    box.add(this.shade());
    box.add(this.add.text(VIEW_W / 2, 40, 'Como jogar', uiText(48, css(PAL.goldHi))).setOrigin(0.5));
    const sections: [string, number, string[]][] = [
      ['Controles', PAL.gold, [
        'Celular: polegar esquerdo move, direito mira e atira.',
        'PC: WASD move e as setas miram e atiram.',
        'Abra a Mochila [I] para ver efeitos dos itens e combos ativos.',
      ]],
      ['Online', PAL.good, [
        'Cada jogador limpa seu andar e enfrenta o chefe.',
        'Depois, duelo 1×1 usando os itens coletados.',
        'Caiu no andar? Entra no duelo com metade da vida.',
        'Melhor de 3: um novo andar a cada rodada.',
      ]],
      ['Sozinho', PAL.hurt, [
        'Treino: um andar completo seguido de duelo contra o robô.',
        `Descida: ${DESCENT_FLOORS} andares seguidos mantendo itens, moedas e vida.`,
        'Boss Rush: seis chefes e o Rei, com um item entre lutas.',
      ]],
    ];
    const w = 296, h = 398, gap = 24, left = (VIEW_W - (3 * w + 2 * gap)) / 2;
    sections.forEach(([title, accent, lines], i) => this.textCard(box, left + i * (w + gap), 78, w, h, accent, title, lines));
    box.add(new FramedButton(this, VIEW_W / 2, VIEW_H - 48, 'Fechar', () => this.closeDialog(box)));
    this.openDialog(box);
  }

  /** Local achievements with a progress bar and clear earned/locked medals. */
  private showAchievements() {
    const have = readUnlocked(localStore());
    const box = this.add.container(0, 0).setDepth(200);
    box.add(this.shade());
    box.add(this.add.text(VIEW_W / 2, 34, `Conquistas  ${have.size}/${ACHIEVEMENTS.length}`, uiText(44, css(PAL.goldHi))).setOrigin(0.5));

    // Compact brass-framed progress bar under heading
    const barW = 360, barH = 12, barX = (VIEW_W - barW) / 2, barY = 66;
    const pg = this.add.graphics();
    const frac = ACHIEVEMENTS.length > 0 ? have.size / ACHIEVEMENTS.length : 0;
    pg.fillStyle(PAL.ink, 1).fillRect(barX - 3, barY - 3, barW + 6, barH + 6);
    pg.fillStyle(PAL.plate, 1).fillRect(barX, barY, barW, barH);
    pg.lineStyle(1.5, PAL.brass, 0.75).strokeRect(barX - 1, barY - 1, barW + 2, barH + 2);
    if (frac > 0) {
      pg.fillStyle(PAL.gold, 1).fillRect(barX, barY, barW * frac, barH);
      pg.fillStyle(PAL.goldHi, 0.85).fillRect(barX, barY, barW * frac, 3);
    }
    box.add(pg);

    const rows = Math.ceil(ACHIEVEMENTS.length / 2), w = 452, h = 64, gap = 12, colGap = 24;
    const left = (VIEW_W - (2 * w + colGap)) / 2;
    ACHIEVEMENTS.forEach((a, i) => {
      const x = left + Math.floor(i / rows) * (w + colGap), y = 92 + (i % rows) * (h + gap);
      const got = have.has(a.id);
      const g = this.add.graphics();
      panel(g, x, y, w, h, {
        fill: got ? shade(PAL.plate, 1.08) : PAL.plateLo,
        accent: got ? PAL.gold : PAL.plateHi,
        edge: got ? PAL.brass : PAL.ink,
        alpha: 0.96,
      });
      const mx = x + 40, my = y + h / 2;
      if (got) {
        g.fillStyle(PAL.ink, 1).fillCircle(mx, my, 18).fillStyle(PAL.gold, 1).fillCircle(mx, my, 15);
        g.fillStyle(PAL.goldHi, 0.7).fillCircle(mx - 4, my - 5, 4);
        g.lineStyle(4, PAL.ink, 1).beginPath().moveTo(mx - 7, my).lineTo(mx - 2, my + 6).lineTo(mx + 8, my - 6).strokePath();
      } else {
        g.fillStyle(PAL.ink, 0.6).fillCircle(mx, my, 15);
        g.lineStyle(2.5, PAL.plateHi, 0.9).strokeCircle(mx, my, 15);
      }
      box.add([
        g,
        this.add.text(x + 70, y + 20, a.name, uiText(21, got ? css(PAL.goldHi) : PAL.dim)).setOrigin(0, 0.5),
        this.add.text(x + 70, y + 44, a.text, bodyText(14, got ? PAL.soft : PAL.dim)).setOrigin(0, 0.5),
      ]);
    });
    box.add(new FramedButton(this, VIEW_W / 2, VIEW_H - 46, 'Fechar', () => this.closeDialog(box)));
    this.openDialog(box);
  }

  /** Options: visual volume pips, touch stick size and auto-aim toggle. */
  private showOptions() {
    const box = this.add.container(0, 0).setDepth(200);
    box.add(this.shade());
    box.add(this.add.text(VIEW_W / 2, 44, 'Opções', uiText(48, css(PAL.goldHi))).setOrigin(0.5));
    const pct = (v: number) => (v === 0 ? 'Desligado' : `${Math.round(v * 100)}%`);
    const size = () => STICK_SIZES.find((x) => x.scale === settings().stick) ?? STICK_SIZES[1];
    const rows: {
      label: string;
      value: () => string;
      fill: () => number;
      pips?: () => number;
      change: () => void;
    }[] = [
      {
        label: 'Efeitos sonoros',
        value: () => pct(settings().sfx),
        fill: () => (settings().sfx > 0 ? PAL.primary : PAL.plateLo),
        pips: () => Math.round(settings().sfx * 4),
        change: () => updateSettings({ sfx: nextIn(VOLUMES, settings().sfx) }),
      },
      {
        label: 'Música',
        value: () => pct(settings().music),
        fill: () => (settings().music > 0 ? PAL.primary : PAL.plateLo),
        pips: () => Math.round(settings().music * 4),
        change: () => updateSettings({ music: nextIn(VOLUMES, settings().music) }),
      },
      {
        label: 'Controles de toque',
        value: () => size().name,
        fill: () => PAL.plate,
        change: () => updateSettings({ stick: nextIn(STICK_SIZES, size()).scale }),
      },
      {
        label: 'Mira automática',
        value: () => (settings().autoAim ? 'Ligada' : 'Desligada'),
        fill: () => (settings().autoAim ? shade(PAL.good, 0.45) : PAL.plateLo),
        change: () => updateSettings({ autoAim: !settings().autoAim }),
      },
    ];
    const w = 720, h = 70, left = (VIEW_W - w) / 2;
    rows.forEach((r, i) => {
      const y = 98 + i * 84;
      const g = this.add.graphics();
      panel(g, left, y, w, h, { accent: PAL.gold, edge: PAL.brass, alpha: 0.96 });
      const pipGfx = this.add.graphics();
      const drawPips = () => {
        pipGfx.clear();
        if (!r.pips) return;
        const lit = r.pips();
        for (let k = 0; k < 4; k++) {
          const px = left + 320 + k * 24, py = y + h / 2 - 9;
          pipGfx.fillStyle(PAL.ink, 1).fillRect(px - 2, py - 2, 18, 22);
          pipGfx.fillStyle(k < lit ? PAL.gold : PAL.plateLo, 1).fillRect(px, py, 14, 18);
          if (k < lit) pipGfx.fillStyle(PAL.goldHi, 0.8).fillRect(px, py, 14, 4);
        }
      };
      drawPips();
      box.add([g, pipGfx, this.add.text(left + 32, y + h / 2, r.label, uiText(25, PAL.text)).setOrigin(0, 0.5)]);
      const b = new FramedButton(this, left + w - 122, y + h / 2, r.value(), () => {
        r.change();
        b.setText(r.value()).setFill(r.fill());
        drawPips();
      }, r.fill(), 188, 23, 48);
      box.add(b);
    });
    box.add(this.add.text(VIEW_W / 2, 456, 'Mira automática: no celular, mira no inimigo mais perto quando o polegar direito está parado.', bodyText(16, PAL.soft)).setOrigin(0.5));
    box.add(new FramedButton(this, VIEW_W / 2, VIEW_H - 48, 'Fechar', () => this.closeDialog(box)));
    this.openDialog(box);
  }

  /** Invite a friend: pick the match type; the room stays out of the list and is shared by link. */
  private showInvite() {
    const box = this.add.container(0, 0).setDepth(200);
    this.onlinePanel.setVisible(false);
    box.add(this.shade());
    const w = 640, h = 340, x = (VIEW_W - w) / 2, y = 118;
    const g = this.add.graphics();
    panel(g, x, y, w, h, { edge: PAL.gold, ornate: true, alpha: 0.98 });
    divider(g, x + 56, y + 80, w - 112, PAL.gold, 0.85);
    box.add([
      g,
      this.add.text(VIEW_W / 2, y + 46, 'Convidar amigo', uiText(42, css(PAL.goldHi))).setOrigin(0.5),
      this.add.text(VIEW_W / 2, y + 112, 'Sala fechada: só entra quem abrir o link do convite.', bodyText(18, PAL.soft)).setOrigin(0.5),
      new FramedButton(this, VIEW_W / 2 - 146, y + 190, '1 rodada', () => this.startDuel({ mode: 'single', invite: true }), PAL.primary, 240),
      new FramedButton(this, VIEW_W / 2 + 146, y + 190, 'Melhor de 3', () => this.startDuel({ mode: 'bo3', invite: true }), PAL.primary, 240),
      new FramedButton(this, VIEW_W / 2, y + 276, 'Cancelar', () => {
        this.closeDialog(box);
        this.openPanel(this.onlinePanel);
      }, PAL.plate, 200, 22, 48),
    ]);
    this.openDialog(box);
  }

  private startDuel(target: { mode: 'single' | 'bo3'; invite?: boolean } | { roomId: string }) {
    this.scene.start('DuelScene', { ...target, nick: this.nick });
  }

  /** The torchlit stone hall: walls, floor, flickering torches, gentle embers and two lurking monsters. */
  private drawHall() {
    const cols = VIEW_W / 64, rows = VIEW_H / 64;
    for (let r = -3; r < rows + 3; r++) {
      for (let c = -4; c < cols + 4; c++) {
        const floor = r >= rows - 2;
        this.add.image(c * 64, r * 64, TEX.atlas, floor ? 'floor_1' : 'wall_mid').setOrigin(0).setTint(floor ? 0x847486 : 0x605064).setDepth(-2);
      }
    }
    // Subtle dark floor vignette framing the hall edges
    const edgeFade = this.add.graphics().setDepth(-1);
    edgeFade.fillStyle(PAL.ink, 0.32).fillRect(-BLEED, VIEW_H - 110, VIEW_W + 2 * BLEED, 110 + BLEED);
    edgeFade.fillStyle(PAL.ink, 0.28).fillRect(-BLEED, -BLEED, VIEW_W + 2 * BLEED, 108 + BLEED);

    for (const x of [232, 792]) {
      const glow = this.add.circle(x, 110, 92, 0xff9a30, 0.16).setDepth(-1);
      this.tweens.add({ targets: glow, alpha: 0.28, scale: 1.14, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const torch = this.add.image(x, 110, TEX.atlas, 'menu_torch').setDepth(1);
      this.tweens.add({ targets: torch, scaleY: 1.05, duration: 260, yoyo: true, repeat: -1 });
      // Subtle floating ember sparks rising from each torch
      this.time.addEvent({
        delay: 460,
        loop: true,
        callback: () => {
          const sx = x + (Math.random() - 0.5) * 18;
          const sy = 96;
          const ember = this.add.rectangle(sx, sy, 4, 4, Math.random() < 0.5 ? 0xffd24a : 0xff7a2a, 0.85).setDepth(2);
          this.tweens.add({
            targets: ember,
            x: sx + (Math.random() - 0.5) * 26,
            y: sy - 44 - Math.random() * 24,
            alpha: 0,
            scale: 0.25,
            duration: 950 + Math.random() * 450,
            ease: 'Sine.easeOut',
            onComplete: () => ember.destroy(),
          });
        },
      });
    }
    // Two monsters waiting in the shadows.
    this.add.sprite(66, 330, TEX.atlas).setScale(artScale(4)).setTint(0x9a8aa8).setAlpha(0.88).setDepth(0).play('skeleton');
    this.add.sprite(VIEW_W - 66, 330, TEX.atlas).setScale(artScale(4)).setFlipX(true).setTint(0x9a8aa8).setAlpha(0.88).setDepth(0).play('pumpkin');
  }

  /** The hanging banner with the game's title. */
  private drawBanner() {
    const banner = this.add.image(VIEW_W / 2, 64, TEX.atlas, 'menu_banner').setDepth(3);
    banner.setScale(460 / banner.width);
    const title = this.add.text(VIEW_W / 2, 56, 'Duelo na Masmorra', uiText(38, css(PAL.goldHi))).setOrigin(0.5).setDepth(4);
    this.tweens.add({ targets: [banner, title], y: '+=3', duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** A dungeon door with a unified bevelled plaque, subtitle and crisp hover glow. */
  private door(x: number, label: string, sub: string, icon: string, accent: number, onTap: () => void) {
    const aura = this.add.ellipse(x, 352, 232, 270, accent, 0).setDepth(1);
    const door = this.add.image(x, 354, TEX.atlas, 'menu_door').setDepth(2);
    door.setScale(258 / door.width);
    const emblem = this.add.image(x, 150, TEX.atlas, icon).setScale(0.78).setDepth(4);

    const plaqueW = 304, plaqueH = 68, py = 210;
    const plaqueG = this.add.graphics().setDepth(3);
    const titleText = this.add.text(x, py - 10, label, uiText(28, PAL.text)).setOrigin(0.5).setDepth(4);
    const subText = this.add.text(x, py + 17, sub, bodyText(14, PAL.soft)).setOrigin(0.5).setDepth(4);

    const drawPlaque = (state: 'idle' | 'hover' | 'down') => {
      plaqueG.clear();
      const dy = state === 'down' ? 2 : 0;
      const fill = state === 'down' ? shade(PAL.plate, 0.8) : state === 'hover' ? shade(PAL.plate, 1.2) : PAL.plate;
      const edge = state === 'hover' ? PAL.goldHi : accent;
      panel(plaqueG, x - plaqueW / 2, py - plaqueH / 2 + dy, plaqueW, plaqueH, {
        fill,
        edge,
        topAccent: accent,
        alpha: 0.96,
      });
      titleText.setY(py - 10 + dy).setColor(state === 'hover' ? css(PAL.goldHi) : PAL.text);
      subText.setY(py + 17 + dy);
      emblem.setY(150 + (state === 'hover' ? -3 : dy));
      aura.setAlpha(state === 'hover' ? 0.16 : 0);
      if (state === 'down') door.setTint(0xc8c0d0);
      else if (state === 'hover') door.setTint(0xfff4e0);
      else door.clearTint();
    };
    drawPlaque('idle');

    const hit = this.add.rectangle(x, 312, 316, 356, 0xffffff, 0).setDepth(5).setInteractive({ useHandCursor: true });
    let hovering = false;
    hit.on('pointerover', () => { hovering = true; drawPlaque('hover'); });
    hit.on('pointerout', () => { hovering = false; drawPlaque('idle'); });
    hit.on('pointerdown', () => drawPlaque('down'));
    hit.on('pointerup', () => drawPlaque(hovering ? 'hover' : 'idle'));
    onPress(hit, () => {
      play('click');
      onTap();
    });
  }

  /** Bottom-left player badge with nickname swap and online record. */
  private drawCard() {
    const x = 20, y = VIEW_H - 90, w = 420, h = 76;
    const g = this.add.graphics().setDepth(6);
    panel(g, x, y, w, h, { fill: PAL.plate, edge: PAL.brass, accent: PAL.gold, alpha: 0.95 });
    const nickText = this.add.text(x + 22, y + 24, `Você: ${this.nick}`, uiText(23, PAL.text)).setOrigin(0, 0.5).setDepth(7);
    const rec = recordLine(readRecord(localStore()));
    this.add.text(x + 22, y + 53, rec || 'Sem duelos online ainda', bodyText(15, rec ? PAL.soft : PAL.dim)).setOrigin(0, 0.5).setDepth(7);
    new FramedButton(this, x + w - 66, y + h / 2, 'Trocar', () => {
      this.nick = saveNickname(makeNickname(Math.random));
      nickText.setText(`Você: ${this.nick}`);
    }, PAL.plateLo, 102, 18, 40).setDepth(8);
  }

  /** Bottom-right utility row: single clean horizontal line matching the player card. */
  private drawBottomActions() {
    const y = VIEW_H - 52;
    new FramedButton(this, VIEW_W - 418, y, 'Conquistas', () => this.showAchievements(), PAL.plate, 168, 20, 48).setDepth(6);
    new FramedButton(this, VIEW_W - 252, y, 'Opções', () => this.showOptions(), PAL.plate, 140, 20, 48).setDepth(6);
    new FramedButton(this, VIEW_W - 96, y, 'Como jogar', () => this.showHelp(), PAL.plate, 152, 20, 48).setDepth(6);
  }

  /** Sound, music and fullscreen as unified bevelled dungeon icon buttons in the top-right corner. */
  private drawIcons() {
    const make = (x: number, icon: string, isOff: () => boolean, onTap: () => void) => {
      const s = 54, y = 40;
      const g = this.add.graphics().setDepth(6);
      const img = this.add.image(x, y, TEX.atlas, icon).setScale(0.58).setDepth(7);
      const slash = this.add.rectangle(x, y, 44, 5, PAL.hurt).setAngle(-45).setDepth(8);
      const paint = (hover: boolean, down: boolean) => {
        const off = isOff();
        const dy = down ? 2 : 0;
        g.clear();
        panel(g, x - s / 2, y - s / 2 + dy, s, s, {
          fill: down ? shade(PAL.plate, 0.78) : hover ? shade(PAL.plate, 1.24) : PAL.plate,
          edge: hover ? PAL.goldHi : off ? PAL.hurt : PAL.brass,
          alpha: 0.94,
          shadow: !down,
        });
        img.setY(y + dy).setAlpha(off ? 0.5 : 1);
        slash.setY(y + dy).setVisible(off);
      };
      paint(false, false);
      const hit = this.add.rectangle(x, y, 72, 74, 0xffffff, 0).setDepth(9).setInteractive({ useHandCursor: true });
      let hovering = false;
      hit.on('pointerover', () => { hovering = true; paint(true, false); });
      hit.on('pointerout', () => { hovering = false; paint(false, false); });
      hit.on('pointerdown', () => paint(hovering, true));
      hit.on('pointerup', () => paint(hovering, false));
      onPress(hit, () => {
        play('click');
        onTap();
        paint(hovering, false);
      });
    };
    make(VIEW_W - 44, 'menu_sound', () => isMuted(), () => setMuted(!isMuted()));
    make(VIEW_W - 114, 'menu_music', () => !isMusicOn(), () => setMusicOn(!isMusicOn()));
    if (this.sys.game.device.fullscreen.available) make(VIEW_W - 184, 'menu_full', () => false, () => this.scale.toggleFullscreen());
  }

  /** Dims the screen behind a panel and swallows taps. */
  private shade(): Phaser.GameObjects.Rectangle {
    return this.add.rectangle(-BLEED, -BLEED, VIEW_W + 2 * BLEED, VIEW_H + 2 * BLEED, PAL.ink, 0.92).setOrigin(0).setInteractive();
  }

  /** "Jogar online": create a public/private room or join an open room live. */
  private buildOnlinePanel(): Phaser.GameObjects.Container {
    const box = this.add.container(0, 0).setDepth(200).setVisible(false);
    box.add(this.shade());
    box.add(this.add.text(VIEW_W / 2, 42, 'Jogar online', uiText(48, css(PAL.goldHi))).setOrigin(0.5));
    const top = 86, h = 406, make = { x: 44, w: 344 }, open = { x: 412, w: 568 };
    const card = (x: number, w: number, accent: number, title: string) => {
      const g = this.add.graphics();
      panel(g, x, top, w, h, { accent, edge: PAL.brass, alpha: 0.97 });
      divider(g, x + 28, top + 66, w - 56, accent, 0.75);
      box.add([g, this.add.text(x + 28, top + 38, title, uiText(30, css(PAL.goldHi))).setOrigin(0, 0.5)]);
    };
    card(make.x, make.w, PAL.gold, 'Criar sala');
    const cx = make.x + make.w / 2;
    box.add([
      new FramedButton(this, cx, top + 118, '1 rodada', () => this.startDuel({ mode: 'single' }), PAL.primary, 276),
      new FramedButton(this, cx, top + 188, 'Melhor de 3', () => this.startDuel({ mode: 'bo3' }), PAL.primary, 276),
      this.add.text(cx, top + 260, 'Sala fechada: só entra quem tiver o link.', bodyText(16, PAL.soft)).setOrigin(0.5).setWordWrapWidth(make.w - 56).setAlign('center'),
      new FramedButton(this, cx, top + 332, 'Convidar amigo', () => this.showInvite(), PAL.plate, 276),
    ]);
    card(open.x, open.w, PAL.good, 'Salas abertas');
    const liveDot = this.add.circle(open.x + open.w - 30, top + 38, 6, PAL.good, 1);
    this.tweens.add({ targets: liveDot, alpha: 0.3, scale: 0.85, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.list = this.add.container(0, 0);
    this.status = this.add.text(open.x + open.w / 2, top + h / 2 + 16, SEARCHING, bodyText(22, PAL.soft)).setOrigin(0.5).setAlign('center');
    box.add([liveDot, this.list, this.status]);
    this.time.delayedCall(SLOW_LOBBY_MS, () => {
      if (this.status.text === SEARCHING) this.status.setText('Acordando o servidor...\nPode levar até 1 minuto.');
    });
    box.add(new FramedButton(this, VIEW_W / 2, VIEW_H - 44, 'Voltar', () => box.setVisible(false)));
    return box;
  }

  /** "Jogar sozinho": three clear mode cards with distinct visual CTAs. */
  private buildSoloPanel(): Phaser.GameObjects.Container {
    const box = this.add.container(0, 0).setDepth(200).setVisible(false);
    box.add(this.shade());
    box.add(this.add.text(VIEW_W / 2, 42, 'Jogar sozinho', uiText(48, css(PAL.goldHi))).setOrigin(0.5));
    const start = (data: object) => () => this.scene.start('GameScene', data);
    const rushFills = [PAL.plate, PAL.primary, PAL.danger];
    const cards: { icon: ItemId; title: string; accent: number; text: string; buttons: [string, () => void, number][] }[] = [
      {
        icon: 'cafe',
        title: 'Treino',
        accent: PAL.gold,
        text: 'Limpe um andar e duele contra o computador com sua build.',
        buttons: [['Treinar', start({ online: false }), PAL.primary]],
      },
      {
        icon: 'bota',
        title: 'Descida',
        accent: PAL.good,
        text: `${DESCENT_FLOORS} andares seguidos: itens, moedas e vida descem com você.`,
        buttons: [['Descer', () => this.scene.start('GameScene', { descent: { seed: Date.now() >>> 0, n: 1, ticks: 0 } }), PAL.primary]],
      },
      {
        icon: 'coroa',
        title: 'Boss Rush',
        accent: PAL.hurt,
        text: 'Seis chefes e o Rei, com um item entre cada luta.',
        buttons: RUSH_LEVELS.map((l, level): [string, () => void, number] => [l.name, start({ online: false, rush: true, level }), rushFills[level] ?? PAL.plate]),
      },
    ];
    const w = 296, h = 404, gap = 24, top = 80, left = (VIEW_W - (3 * w + 2 * gap)) / 2;
    cards.forEach((c, i) => {
      const x = left + i * (w + gap);
      const g = this.add.graphics();
      panel(g, x, top, w, h, { accent: c.accent, edge: PAL.brass, ornate: false, alpha: 0.97 });
      divider(g, x + 24, top + 98, w - 48, c.accent, 0.75);
      box.add(g);
      box.add(iconPlate(this, c.icon, x + 56, top + 52, 60));
      box.add(this.add.text(x + 96, top + 52, c.title, uiText(30, css(PAL.goldHi))).setOrigin(0, 0.5));
      box.add(this.add.text(x + 26, top + 114, c.text, bodyText(18, PAL.soft)).setWordWrapWidth(w - 50));
      c.buttons.forEach(([label, press, fill], k) => {
        const fromBottom = c.buttons.length - 1 - k;
        box.add(new FramedButton(this, x + w / 2, top + h - 46 - fromBottom * 64, label, press, fill, 224, 24, 52));
      });
    });
    box.add(new FramedButton(this, VIEW_W / 2, VIEW_H - 46, 'Voltar', () => box.setVisible(false)));
    return box;
  }

  /** One interactive framed strip for each open room; the whole strip highlights on hover. */
  private showRooms(all: ListedRoom[]) {
    this.list.removeAll(true);
    const rooms = openRooms(all).slice(0, MAX_LISTED);
    this.status.setText('Nenhuma sala aberta.\nCrie uma sala ao lado!').setVisible(rooms.length === 0);
    const x = 412 + 20, w = 568 - 40, h = ROW_H - 8;
    rooms.forEach((r, i) => {
      const y = 86 + 82 + i * ROW_H;
      const g = this.add.graphics();
      const paint = (hover: boolean) => {
        g.clear();
        panel(g, x, y, w, h, {
          fill: hover ? shade(PAL.plate, 1.2) : PAL.plateLo,
          accent: PAL.good,
          edge: hover ? PAL.goldHi : PAL.brass,
          alpha: 0.97,
          shadow: false,
        });
      };
      paint(false);
      const join = chip(this, 0, 0, 'Entrar', PAL.gold, css(PAL.ink), 16);
      join.obj.setPosition(x + w - join.w - 16, y + (h - join.h) / 2);
      const zone = hitZone(this, x + w / 2, y + h / 2, w, h);
      zone.on('pointerover', () => paint(true));
      zone.on('pointerout', () => paint(false));
      onPress(zone, () => {
        play('click');
        this.startDuel({ roomId: r.roomId });
      });
      this.list.add([g, this.add.text(x + 24, y + h / 2, roomLabel(r), uiText(21, PAL.text)).setOrigin(0, 0.5), join.obj, zone]);
    });
  }
}
