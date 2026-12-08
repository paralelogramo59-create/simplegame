import Phaser from 'phaser';
import { FAMILIES, ITEMS, type ItemId } from '@simplegame/shared';
import { ITEM_FRAME } from '../frames';
import { onTap } from '../press';
import { play } from '../sfx';
import { TEX } from '../scenes/BootScene';
import { uiText } from '../view';

/** The look of every framed piece of interface: one palette, one panel, one chip, one item plate. */
export const PAL = {
  ink: 0x1b1420,
  plate: 0x2a1f35,
  plateHi: 0x4a3a5e,
  plateLo: 0x150f1a,
  gold: 0xf2c14e,
  goldHi: 0xffe08a,
  good: 0x6fe0a0,
  bad: 0xd860a8,
  hurt: 0xd04848,
  armor: 0x6fb4ff,
  coin: 0xffd24a,
  text: '#ffffff',
  soft: '#d8cfc2',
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
  alpha?: number;
  /** A soft shadow under it (on unless false). */
  shadow?: boolean;
}

/** A panel with cut corners, a light top edge and a dark bottom edge, drawn once. */
export function panel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, s: PanelStyle = {}): void {
  const edge = s.edge ?? PAL.ink, fill = s.fill ?? PAL.plate, a = s.alpha ?? 0.94;
  if (s.shadow !== false) g.fillStyle(0x000000, 0.3).fillRect(x + U, y + U + 3, w - 2 * U, h - U);
  g.fillStyle(edge, 1).fillRect(x + U, y, w - 2 * U, h).fillRect(x, y + U, w, h - 2 * U);
  g.fillStyle(fill, a).fillRect(x + U, y + U, w - 2 * U, h - 2 * U);
  g.fillStyle(PAL.plateHi, a).fillRect(x + U, y + U, w - 2 * U, 2);
  g.fillStyle(PAL.plateLo, a).fillRect(x + U, y + h - U - 2, w - 2 * U, 2);
  if (s.accent !== undefined) g.fillStyle(s.accent, 1).fillRect(x + U, y + U + 2, 6, h - 2 * U - 4);
}

export interface Chip { obj: Phaser.GameObjects.Container; w: number; h: number }

/** A small coloured pill with a word in it. Its top-left corner is at (x, y). */
export function chip(scene: Phaser.Scene, x: number, y: number, label: string, color: number, textColor: string = PAL.text, size = 15): Chip {
  const t = scene.add.text(0, 0, label, { ...uiText(size, textColor), strokeThickness: 0 }).setOrigin(0.5);
  const w = Math.ceil(t.width) + 20, h = Math.ceil(t.height) + 6;
  const g = scene.add.graphics();
  g.fillStyle(PAL.ink, 1).fillRoundedRect(0, 0, w, h, h / 2);
  g.fillStyle(color, 1).fillRoundedRect(2, 2, w - 4, h - 4, (h - 4) / 2);
  t.setPosition(w / 2, h / 2 + 1);
  return { obj: scene.add.container(x, y, [g, t]), w, h };
}

/** The plate an item icon sits on: its family's colour, a gold edge when it is rare. `cx, cy` is the centre. */
export function iconPlate(scene: Phaser.Scene, id: ItemId, cx: number, cy: number, size = 80): Phaser.GameObjects.Container {
  const def = ITEMS[id];
  const fam = FAMILIES[def.fam].color;
  const g = scene.add.graphics();
  panel(g, -size / 2, -size / 2, size, size, { fill: shade(fam, 0.38), edge: def.rare ? PAL.gold : PAL.ink, shadow: false });
  g.fillStyle(fam, 1).fillRect(-size / 2 + U * 2, size / 2 - U * 3, size - U * 4, U);
  const icon = scene.add.image(0, -2, TEX.atlas, ITEM_FRAME[id]).setScale((size - 16) / 64);
  return scene.add.container(cx, cy, [g, icon]);
}

/** A tappable rectangle over a button, with a pointer-up that only counts if the press began on it. */
export function hitZone(scene: Phaser.Scene, x: number, y: number, w: number, h: number): Phaser.GameObjects.Zone {
  return scene.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
}

export interface ButtonOptions {
  fill?: number;
  /** Label size in px (22 unless said). */
  size?: number;
  /** Draws a small picture left of the label, centred on (cx, cy). */
  icon?: (g: Phaser.GameObjects.Graphics, cx: number, cy: number) => void;
}

/** A framed button with a label. `press` runs on a tap that began on it. Its top-left corner is at (x, y). */
export function labelButton(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, x: number, y: number, w: number, h: number, label: string, press: () => void, o: ButtonOptions = {}): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  panel(g, 0, 0, w, h, { fill: o.fill ?? PAL.plate, alpha: 0.88, shadow: false });
  let tx = w / 2;
  if (o.icon) {
    o.icon(g, 30, h / 2);
    tx = 30 + (w - 30) / 2;
  }
  const t = scene.add.text(tx, h / 2 + 1, label, uiText(o.size ?? 22, PAL.text)).setOrigin(0.5);
  const zone = hitZone(scene, w / 2, h / 2, w, h);
  onTap(zone, press);
  const c = scene.add.container(x, y, [g, t, zone]);
  layer.add(c);
  return c;
}

/** A little backpack. */
export function backpackIcon(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
  g.fillStyle(PAL.ink, 1).fillRoundedRect(cx - 13, cy - 13, 26, 28, 7);
  g.fillStyle(0xd08a3a, 1).fillRoundedRect(cx - 10, cy - 10, 20, 22, 5);
  g.fillStyle(0x9a5f22, 1).fillRect(cx - 10, cy - 2, 20, 3);
  g.fillStyle(PAL.ink, 1).fillRect(cx - 5, cy + 3, 10, 7);
  g.fillStyle(PAL.gold, 1).fillRect(cx - 3, cy + 5, 6, 3);
}

/** A big framed button that grows with its label (and can be relabelled). `fill` marks the one to press. Centred on (cx, cy). */
export class FramedButton extends Phaser.GameObjects.Container {
  private plate: Phaser.GameObjects.Graphics;
  private caption: Phaser.GameObjects.Text;
  private zone: Phaser.GameObjects.Zone;

  constructor(scene: Phaser.Scene, cx: number, cy: number, label: string, press: () => void, private fill: number = PAL.plate, private minWidth = 220) {
    super(scene, cx, cy);
    this.plate = scene.add.graphics();
    this.caption = scene.add.text(0, 1, label, uiText(28, PAL.text)).setOrigin(0.5);
    this.zone = hitZone(scene, 0, 0, 10, 10);
    this.add([this.plate, this.caption, this.zone]);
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

  private fit(): void {
    const w = Math.max(this.minWidth, Math.ceil(this.caption.width) + 60), h = 58;
    this.plate.clear();
    panel(this.plate, -w / 2, -h / 2, w, h, { fill: this.fill, alpha: 0.92, shadow: false });
    this.zone.setSize(w, h);
  }
}

/** A big centred button on a layer, for the end-of-run screens. */
export function bigButton(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, cx: number, cy: number, label: string, press: () => void, fill?: number): FramedButton {
  const b = new FramedButton(scene, cx, cy, label, press, fill).setDepth(92);
  layer.add(b);
  return b;
}
