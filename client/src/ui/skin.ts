import Phaser from 'phaser';
import { FAMILIES, ITEMS, type ItemId } from '@simplegame/shared';
import { ITEM_FRAME } from '../frames';
import { onTap } from '../press';
import { play } from '../sfx';
import { TEX } from '../scenes/BootScene';
import { uiText } from '../view';

/** The look of every framed piece of interface: torchlit dungeon stone & tarnished brass. */
export const PAL = {
  ink: 0x16101c,
  plate: 0x261d31,
  plateHi: 0x48385c,
  plateLo: 0x150f1d,
  brass: 0xc9963b,
  primary: 0x7c5420,
  danger: 0x622430,
  gold: 0xf2c14e,
  goldHi: 0xffe394,
  good: 0x5fe098,
  bad: 0xe0589c,
  hurt: 0xd84646,
  armor: 0x68b8ff,
  coin: 0xffd24a,
  text: '#fff6e6',
  soft: '#d4c8ba',
  dim: '#9a8fa8',
} as const;

/** One interface pixel (the art is drawn four to a world pixel, the screen is zoomed 4x). */
export const U = 4;

export const css = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/** A colour made darker (k < 1) or lighter (k > 1). */
export function shade(n: number, k: number): number {
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (ch((n >> 16) & 255) << 16) | (ch((n >> 8) & 255) << 8) | ch(n & 255);
}

export interface PanelStyle {
  fill?: number;
  edge?: number;
  /** A coloured strip down the left side. */
  accent?: number;
  /** A thin coloured trim along the inner top edge. */
  topAccent?: number;
  /** Brass corner studs & subtle inner rim for hero modals, boss frames and cards. */
  ornate?: boolean;
  alpha?: number;
  /** A soft drop shadow under it (on unless false). */
  shadow?: boolean;
}

/** A dungeon-stone panel with pixel-chamfered corners, crisp inner bevel and optional brass studs. */
export function panel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, s: PanelStyle = {}): void {
  const edge = s.edge ?? PAL.ink;
  const fill = s.fill ?? PAL.plate;
  const a = s.alpha ?? 0.95;
  const hi = s.fill !== undefined ? shade(fill, 1.38) : PAL.plateHi;
  const lo = s.fill !== undefined ? shade(fill, 0.55) : PAL.plateLo;

  if (s.shadow !== false) {
    g.fillStyle(0x09060d, 0.45).fillRect(x + U, y + U + 4, w - 2 * U, h - U);
  }
  // Outer pixel-chamfered border
  g.fillStyle(edge, 1).fillRect(x + U, y, w - 2 * U, h).fillRect(x, y + U, w, h - 2 * U);
  // Inner fill
  g.fillStyle(fill, a).fillRect(x + U, y + U, w - 2 * U, h - 2 * U);
  // Subtle top/left highlight & bottom/right shadow bevel
  g.fillStyle(hi, Math.min(1, a * 0.9)).fillRect(x + U, y + U, w - 2 * U, 2);
  g.fillStyle(hi, Math.min(1, a * 0.45)).fillRect(x + U, y + U, 2, h - 2 * U);
  g.fillStyle(lo, a).fillRect(x + U, y + h - U - 3, w - 2 * U, 3);
  g.fillStyle(lo, Math.min(1, a * 0.6)).fillRect(x + w - U - 2, y + U, 2, h - 2 * U);

  if (s.topAccent !== undefined) {
    g.fillStyle(s.topAccent, 1).fillRect(x + U + 2, y + U, w - 2 * U - 4, 3);
  }
  if (s.accent !== undefined) {
    g.fillStyle(s.accent, 1).fillRect(x + U, y + U + 2, 6, h - 2 * U - 4);
    g.fillStyle(shade(s.accent, 1.35), 0.7).fillRect(x + U, y + U + 2, 2, h - 2 * U - 4);
  }
  if (s.ornate) {
    const stud = s.edge && s.edge !== PAL.ink ? s.edge : PAL.brass;
    const inset = U + 5;
    // Inner hairline frame
    g.lineStyle(1, stud, 0.25).strokeRect(x + U + 3, y + U + 3, w - 2 * U - 6, h - 2 * U - 6);
    // Four tiny brass rivets at the corners
    for (const [rx, ry] of [
      [x + inset, y + inset],
      [x + w - inset - 4, y + inset],
      [x + inset, y + h - inset - 4],
      [x + w - inset - 4, y + h - inset - 4],
    ]) {
      g.fillStyle(PAL.ink, 0.85).fillRect(rx - 1, ry - 1, 6, 6);
      g.fillStyle(stud, 1).fillRect(rx, ry, 4, 4);
      g.fillStyle(PAL.goldHi, 0.85).fillRect(rx, ry, 2, 2);
    }
  }
}

/** A crisp ornamental divider line with a central brass diamond. */
export function divider(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, color: number = PAL.brass, alpha = 0.7): void {
  const cx = x + w / 2;
  g.fillStyle(color, alpha * 0.45).fillRect(x, y, w, 2);
  g.fillStyle(color, alpha).fillRect(cx - w * 0.28, y, w * 0.56, 2);
  // Central pixel diamond
  g.fillStyle(PAL.ink, 1).fillRect(cx - 5, y - 4, 10, 10);
  g.fillStyle(color, 1).fillRect(cx - 3, y - 2, 6, 6);
  g.fillStyle(PAL.goldHi, 0.9).fillRect(cx - 2, y - 1, 2, 2);
}

/** Subtle modal pop-in animation (quick, tactile, zero sluggishness). */
export function popInModal(scene: Phaser.Scene, target: Phaser.GameObjects.Container, fromAlpha = 0): void {
  scene.tweens.killTweensOf(target);
  target.setAlpha(fromAlpha).setY(10);
  scene.tweens.add({
    targets: target,
    alpha: 1,
    y: 0,
    duration: 165,
    ease: 'Cubic.easeOut',
  });
}

export interface Chip { obj: Phaser.GameObjects.Container; w: number; h: number }

/** A small pixel-bevelled badge with a word in it. Its top-left corner is at (x, y). */
export function chip(scene: Phaser.Scene, x: number, y: number, label: string, color: number, textColor: string = PAL.text, size = 15): Chip {
  const t = scene.add.text(0, 0, label, { ...uiText(size, textColor), strokeThickness: 0, shadow: { offsetX: 0, offsetY: 0, color: '#000', blur: 0, stroke: false, fill: false } }).setOrigin(0.5);
  const w = Math.ceil(t.width) + 20, h = Math.ceil(t.height) + 8;
  const g = scene.add.graphics();
  g.fillStyle(PAL.ink, 1).fillRoundedRect(0, 0, w, h, 6);
  g.fillStyle(color, 1).fillRoundedRect(2, 2, w - 4, h - 4, 4);
  g.fillStyle(shade(color, 1.3), 0.7).fillRect(4, 2, w - 8, 2);
  g.fillStyle(shade(color, 0.72), 0.7).fillRect(4, h - 4, w - 8, 2);
  t.setPosition(w / 2, h / 2);
  return { obj: scene.add.container(x, y, [g, t]), w, h };
}

/** The socket an item icon sits on: its family's colour, a gold edge and corner sparkles when rare. `cx, cy` is the centre. */
export function iconPlate(scene: Phaser.Scene, id: ItemId, cx: number, cy: number, size = 80): Phaser.GameObjects.Container {
  const def = ITEMS[id];
  const fam = FAMILIES[def.fam].color;
  const g = scene.add.graphics();
  panel(g, -size / 2, -size / 2, size, size, {
    fill: shade(fam, 0.34),
    edge: def.rare ? PAL.gold : PAL.ink,
    shadow: false,
  });
  // Recessed inner well
  g.fillStyle(PAL.ink, 0.32).fillRect(-size / 2 + U + 3, -size / 2 + U + 3, size - 2 * U - 6, size - 2 * U - 10);
  // Family colour bar along bottom
  g.fillStyle(fam, 1).fillRect(-size / 2 + U * 2, size / 2 - U * 2 - 2, size - U * 4, 4);
  g.fillStyle(shade(fam, 1.35), 0.8).fillRect(-size / 2 + U * 2, size / 2 - U * 2 - 2, size - U * 4, 1);
  if (def.rare) {
    // Tiny golden corner glints for rare relics
    const r = size / 2 - U - 3;
    g.fillStyle(PAL.goldHi, 0.95).fillRect(-r, -r, 4, 4).fillRect(r - 4, -r, 4, 4);
  }
  const icon = scene.add.image(0, -2, TEX.atlas, ITEM_FRAME[id]).setScale((size - 16) / 64);
  return scene.add.container(cx, cy, [g, icon]);
}

/** A tappable rectangle over a button, with a pointer-up that only counts if the press began on it. */
export function hitZone(scene: Phaser.Scene, x: number, y: number, w: number, h: number): Phaser.GameObjects.Zone {
  return scene.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
}

export interface ButtonOptions {
  fill?: number;
  edge?: number;
  /** Label size in px (22 unless said). */
  size?: number;
  /** Draws a small picture left of the label, centred on (cx, cy). */
  icon?: (g: Phaser.GameObjects.Graphics, cx: number, cy: number) => void;
  /** Optional small keycap hint on the right (e.g. "I"). */
  hotkey?: string;
}

/** A tactile framed button with hover & press feedback. `press` runs on a tap that began on it. Its top-left corner is at (x, y). */
export function labelButton(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, x: number, y: number, w: number, h: number, label: string, press: () => void, o: ButtonOptions = {}): Phaser.GameObjects.Container {
  const baseFill = o.fill ?? PAL.plate;
  const baseEdge = o.edge ?? PAL.ink;
  const g = scene.add.graphics();
  let tx = w / 2;
  if (o.icon) tx = 30 + (w - 30 - (o.hotkey ? 26 : 0)) / 2;
  else if (o.hotkey) tx = (w - 24) / 2;
  const t = scene.add.text(tx, h / 2, label, uiText(o.size ?? 22, PAL.text)).setOrigin(0.5);
  const parts: Phaser.GameObjects.GameObject[] = [g, t];
  let keyBadge: Phaser.GameObjects.Text | undefined;
  if (o.hotkey) {
    keyBadge = scene.add.text(w - 18, h / 2, o.hotkey, { ...uiText(14, PAL.soft), strokeThickness: 2 }).setOrigin(0.5);
    parts.push(keyBadge);
  }
  const draw = (state: 'idle' | 'hover' | 'down') => {
    g.clear();
    const fill = state === 'down' ? shade(baseFill, 0.78) : state === 'hover' ? shade(baseFill, 1.24) : baseFill;
    const edge = state === 'hover' ? PAL.gold : state === 'down' ? PAL.brass : baseEdge;
    const dy = state === 'down' ? 2 : 0;
    panel(g, 0, dy, w, h, { fill, edge, alpha: 0.92, shadow: false });
    if (o.icon) o.icon(g, 28, h / 2 + dy);
    if (o.hotkey) {
      g.fillStyle(PAL.ink, 0.85).fillRoundedRect(w - 30, h / 2 - 12 + dy, 24, 24, 4);
      g.lineStyle(1.5, PAL.plateHi, 0.9).strokeRoundedRect(w - 30, h / 2 - 12 + dy, 24, 24, 4);
      keyBadge?.setY(h / 2 + dy);
    }
    t.setY(h / 2 + dy);
    t.setColor(state === 'hover' ? css(PAL.goldHi) : PAL.text);
  };
  draw('idle');
  const zone = hitZone(scene, w / 2, h / 2, w, h);
  let hovering = false;
  zone.on('pointerover', () => { hovering = true; draw('hover'); });
  zone.on('pointerout', () => { hovering = false; draw('idle'); });
  zone.on('pointerdown', () => draw('down'));
  zone.on('pointerup', () => draw(hovering ? 'hover' : 'idle'));
  onTap(zone, () => { play('click'); press(); });
  parts.push(zone);
  const c = scene.add.container(x, y, parts);
  layer.add(c);
  return c;
}

/** A little dungeon leather backpack with brass clasp. */
export function backpackIcon(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
  g.fillStyle(PAL.ink, 1).fillRoundedRect(cx - 13, cy - 13, 26, 28, 6);
  g.fillStyle(0xd08a3a, 1).fillRoundedRect(cx - 10, cy - 10, 20, 22, 4);
  g.fillStyle(0xe8a858, 0.8).fillRect(cx - 8, cy - 9, 16, 3);
  g.fillStyle(0x9a5f22, 1).fillRect(cx - 10, cy - 2, 20, 3);
  g.fillStyle(PAL.ink, 1).fillRect(cx - 5, cy + 3, 10, 7);
  g.fillStyle(PAL.goldHi, 1).fillRect(cx - 3, cy + 5, 6, 3);
}

/** A big framed button with hover glow, tactile press shift and dynamic width. Centred on (cx, cy). */
export class FramedButton extends Phaser.GameObjects.Container {
  private plate: Phaser.GameObjects.Graphics;
  private caption: Phaser.GameObjects.Text;
  private zone: Phaser.GameObjects.Zone;
  private btnState: 'idle' | 'hover' | 'down' = 'idle';
  private hovering = false;
  private btnW = 220;
  private readonly btnH: number;

  constructor(
    scene: Phaser.Scene,
    cx: number,
    cy: number,
    label: string,
    press: () => void,
    private fill: number = PAL.plate,
    private minWidth = 220,
    fontSize = 26,
    height = 56,
  ) {
    super(scene, cx, cy);
    this.btnH = height;
    this.plate = scene.add.graphics();
    this.caption = scene.add.text(0, 0, label, uiText(fontSize, PAL.text)).setOrigin(0.5);
    this.zone = hitZone(scene, 0, 0, 10, 10);
    this.add([this.plate, this.caption, this.zone]);

    this.zone.on('pointerover', () => {
      this.hovering = true;
      this.setBtnState('hover');
    });
    this.zone.on('pointerout', () => {
      this.hovering = false;
      this.setBtnState('idle');
    });
    this.zone.on('pointerdown', () => this.setBtnState('down'));
    this.zone.on('pointerup', () => this.setBtnState(this.hovering ? 'hover' : 'idle'));
    onTap(this.zone, () => { play('click'); press(); });
    scene.add.existing(this);
    this.fit();
  }

  get text(): string {
    return this.caption.text;
  }

  setText(label: string): this {
    this.caption.setText(label);
    this.fit();
    return this;
  }

  setFill(fill: number): this {
    this.fill = fill;
    this.redraw();
    return this;
  }

  private setBtnState(next: 'idle' | 'hover' | 'down'): void {
    if (this.btnState === next) return;
    this.btnState = next;
    this.redraw();
  }

  private fit(): void {
    this.btnW = Math.max(this.minWidth, Math.ceil(this.caption.width) + 56);
    this.zone.setSize(this.btnW, this.btnH);
    this.redraw();
  }

  private redraw(): void {
    const w = this.btnW, h = this.btnH;
    const isPrimary = this.fill === PAL.primary || this.fill === 0x7a5a2a;
    const baseFill = this.fill;
    const fill = this.btnState === 'down'
      ? shade(baseFill, 0.78)
      : this.btnState === 'hover'
        ? shade(baseFill, 1.24)
        : baseFill;
    const edge = this.btnState === 'hover'
      ? PAL.goldHi
      : this.btnState === 'down'
        ? PAL.brass
        : isPrimary
          ? PAL.gold
          : PAL.ink;
    const dy = this.btnState === 'down' ? 2 : 0;

    this.plate.clear();
    panel(this.plate, -w / 2, -h / 2 + dy, w, h, {
      fill,
      edge,
      alpha: 0.96,
      shadow: this.btnState !== 'down',
    });
    // Subtle gold sheen along top inside primary buttons
    if (isPrimary) {
      this.plate.fillStyle(PAL.goldHi, this.btnState === 'hover' ? 0.55 : 0.3).fillRect(-w / 2 + U + 4, -h / 2 + U + dy, w - 2 * U - 8, 2);
    }
    this.caption.setY(dy);
    this.caption.setColor(this.btnState === 'hover' || isPrimary ? css(PAL.goldHi) : PAL.text);
  }
}

/** A big centred button on a layer, for the end-of-run screens. */
export function bigButton(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, cx: number, cy: number, label: string, press: () => void, fill?: number): FramedButton {
  const b = new FramedButton(scene, cx, cy, label, press, fill).setDepth(92);
  layer.add(b);
  return b;
}
