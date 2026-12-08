import Phaser from 'phaser';
import { FLOOR_GRID, type ItemId } from '@simplegame/shared';
import { artScale } from '../art';
import { bossBarFill } from '../damageView';
import { COIN_FRAME } from '../frames';
import { TEX } from '../scenes/BootScene';
import { heartStep, type MinimapCell, type MinimapLink } from '../hud';
import { VIEW_H, VIEW_W, uiText } from '../view';
import { PAL, css, iconPlate, panel, shade } from './skin';

/** Frame keys of the blue hearts: the red ones with red and blue swapped, made once at start-up. */
export const ARMOR_HEART = { full: 'armor-full', half: 'armor-half' } as const;

export function makeArmorHearts(scene: Phaser.Scene): void {
  for (const [key, frameName] of [[ARMOR_HEART.full, 'ui_heart_full'], [ARMOR_HEART.half, 'ui_heart_half']] as const) {
    if (scene.textures.exists(key)) continue;
    const frame = scene.textures.getFrame(TEX.atlas, frameName);
    const tex = scene.textures.createCanvas(key, frame.cutWidth, frame.cutHeight);
    if (!tex) continue;
    const ctx = tex.getContext();
    ctx.drawImage(frame.source.image as CanvasImageSource, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, 0, 0, frame.cutWidth, frame.cutHeight);
    const data = ctx.getImageData(0, 0, frame.cutWidth, frame.cutHeight);
    for (let i = 0; i < data.data.length; i += 4) {
      const r = data.data[i];
      data.data[i] = data.data[i + 2];
      data.data[i + 2] = r;
    }
    ctx.putImageData(data, 0, 0);
    tex.refresh();
  }
}

/** Lays a row of hearts out again, red ones then blue ones: `xOf(slot, step)` says where a slot goes (see heartStep). */
export function layoutHearts(red: readonly Phaser.GameObjects.Image[], blue: readonly Phaser.GameObjects.Image[], xOf: (slot: number, step: number) => number): void {
  const step = heartStep(red.length + blue.length);
  [...red, ...blue].forEach((heart, slot) => heart.setX(xOf(slot, step)));
}

/**
 * Keeps a row of blue hearts in step with `armor` (in half hearts): one per two, the last a half one
 * when it is odd. `xOf(slot)` says where a heart goes, `firstSlot` is the slot after the red hearts.
 * When the red hearts are laid out again, empty the row (`row.splice(0).forEach((h) => h.destroy())`) so it is too.
 */
export function syncArmorRow(
  scene: Phaser.Scene,
  place: <T extends Phaser.GameObjects.GameObject>(obj: T) => T,
  row: Phaser.GameObjects.Image[],
  armor: number,
  firstSlot: number,
  xOf: (slot: number) => number,
): void {
  const blue = Math.ceil(armor / 2);
  while (row.length > blue) row.pop()!.destroy();
  while (row.length < blue) {
    row.push(place(scene.add.image(xOf(firstSlot + row.length), 2, ARMOR_HEART.full).setOrigin(0).setScale(artScale()).setDepth(500)));
  }
  row.forEach((heart, i) => heart.setTexture(armor - i * 2 >= 2 ? ARMOR_HEART.full : ARMOR_HEART.half));
}

// ---- Coins ----

const PILL_W = 168;
const PILL_H = 48;

/** The coin counter: a framed pill with a coin and the number. */
export class CoinPill {
  private text: Phaser.GameObjects.Text;
  private box: Phaser.GameObjects.Container;
  private last = -1;

  constructor(private scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    const x = VIEW_W - 22 - PILL_W, y = 8;
    const g = scene.add.graphics();
    panel(g, 0, 0, PILL_W, PILL_H, { alpha: 0.9, shadow: false });
    const coin = scene.add.image(30, PILL_H / 2, TEX.atlas, COIN_FRAME);
    this.text = scene.add.text(PILL_W - 18, PILL_H / 2 + 1, '0', uiText(28, css(PAL.coin))).setOrigin(1, 0.5);
    this.box = scene.add.container(x, y, [g, coin, this.text]).setDepth(60);
    layer.add(this.box);
  }

  set(coins: number): void {
    if (coins === this.last) return;
    const first = this.last < 0;
    this.last = coins;
    this.text.setText(String(coins));
    if (first) return;
    this.scene.tweens.add({ targets: this.text, scale: { from: 1.35, to: 1 }, duration: 220, ease: 'Back.Out' });
  }

  setVisible(on: boolean): void {
    this.box.setVisible(on);
  }
}

// ---- Items ----

const STRIP_PLATE = 48;
const STRIP_GAP = 4;
const STRIP_MAX = 9;

/** The items picked up so far, as small plates along the bottom wall (the newest nine). */
export class ItemStrip {
  private row: Phaser.GameObjects.Container;
  private count = -1;

  constructor(private scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    this.row = scene.add.container(0, 0).setDepth(60);
    layer.add(this.row);
  }

  set(items: ItemId[]): void {
    if (items.length === this.count) return;
    const grew = this.count >= 0 && items.length > this.count;
    this.count = items.length;
    this.row.removeAll(true);
    const shown = items.slice(-STRIP_MAX);
    const over = items.length - shown.length;
    const w = shown.length * (STRIP_PLATE + STRIP_GAP) - STRIP_GAP;
    let x = VIEW_W / 2 - w / 2 + STRIP_PLATE / 2;
    const y = VIEW_H - 8 - STRIP_PLATE / 2;
    shown.forEach((id, i) => {
      const plate = iconPlate(this.scene, id, x, y, STRIP_PLATE);
      this.row.add(plate);
      if (grew && i === shown.length - 1) this.scene.tweens.add({ targets: plate, scale: { from: 1.7, to: 1 }, duration: 320, ease: 'Back.Out' });
      x += STRIP_PLATE + STRIP_GAP;
    });
    if (over > 0) this.row.add(this.scene.add.text(VIEW_W / 2 - w / 2 - 12, y, `+${over}`, uiText(22, PAL.soft)).setOrigin(1, 0.5));
  }
}

// ---- Boss ----

const BOSS_W = 460;
const BOSS_X = (VIEW_W - BOSS_W) / 2;
const BOSS_Y = 70;
const BOSS_BAR_H = 14;

export interface BossView {
  name: string;
  hp: number;
  max: number;
  /** 1, 2 or 3: the stage it is in. */
  stage: number;
}

const STAGE_COLOUR = [0xc83a3a, 0xff7a3a, 0xffe08a];

/** The boss's frame under the hearts: its name, a health bar with tick marks where its stages change, and a pip per stage reached. */
export class BossFrame {
  private plate: Phaser.GameObjects.Graphics;
  private bar: Phaser.GameObjects.Graphics;
  private name: Phaser.GameObjects.Text;
  private shown?: string;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, private marks: readonly number[]) {
    this.plate = scene.add.graphics().setDepth(72);
    this.bar = scene.add.graphics().setDepth(73);
    this.name = scene.add.text(VIEW_W / 2, BOSS_Y + 6, '', uiText(24, PAL.text)).setOrigin(0.5, 0).setDepth(74);
    layer.add([this.plate, this.bar, this.name]);
  }

  update(boss: BossView | undefined): void {
    this.bar.clear();
    if (!boss) {
      if (this.shown !== undefined) { this.plate.clear(); this.name.setText(''); this.shown = undefined; }
      return;
    }
    if (this.shown !== boss.name) {
      this.shown = boss.name;
      this.name.setText(boss.name);
      this.plate.clear();
      panel(this.plate, BOSS_X, BOSS_Y, BOSS_W, 62, { alpha: 0.88 });
    }
    const x = BOSS_X + 14, y = BOSS_Y + 40, w = BOSS_W - 28 - 64;
    const fill = bossBarFill(boss.hp, boss.max);
    const colour = STAGE_COLOUR[Math.min(boss.stage, 3) - 1];
    this.bar.fillStyle(PAL.ink, 1).fillRect(x - 3, y - 3, w + 6, BOSS_BAR_H + 6);
    this.bar.fillStyle(shade(colour, 0.35), 1).fillRect(x, y, w, BOSS_BAR_H);
    this.bar.fillStyle(colour, 1).fillRect(x, y, w * fill, BOSS_BAR_H);
    this.bar.fillStyle(shade(colour, 1.3), 1).fillRect(x, y, w * fill, 3);
    for (const m of this.marks) this.bar.fillStyle(PAL.ink, 1).fillRect(x + w * m - 1, y - 3, 3, BOSS_BAR_H + 6);
    for (let i = 0; i < 3; i++) {
      this.bar.fillStyle(i < boss.stage ? STAGE_COLOUR[i] : PAL.plateHi, 1).fillCircle(x + w + 22 + i * 18, y + BOSS_BAR_H / 2, 6);
    }
  }
}

// ---- Minimap ----

const MAP_CELL_W = 22;
const MAP_CELL_H = 15;
const MAP_GAP = 7;

const MAP_COLOUR: Record<string, number> = {
  start: 0xcfc6b8, normal: 0xb8aebd, item: 0xf2c14e, boss: 0xd04848, challenge: 0xb070e0, rush: 0xd04848,
  shop: 0x5fc88a, sacrifice: 0xd06090,
};

/** Top-left of the cell grid, in UI pixels: the whole floor's grid sits in the top-right corner, so rooms never shift as new ones show up. */
const MAP_ORIGIN = { x: VIEW_W - 26 - (FLOOR_GRID * (MAP_CELL_W + MAP_GAP) - MAP_GAP), y: 76 };

/** The floor so far: linked rooms in their kind's colour, a small picture on the special ones, the player's room ringed. */
export function drawMinimap(g: Phaser.GameObjects.Graphics, cells: MinimapCell[], links: MinimapLink[]): void {
  g.clear();
  const at = (gx: number, gy: number) => ({ x: MAP_ORIGIN.x + gx * (MAP_CELL_W + MAP_GAP), y: MAP_ORIGIN.y + gy * (MAP_CELL_H + MAP_GAP) });
  for (const l of links) {
    const a = at(l.gx, l.gy);
    g.fillStyle(PAL.ink, 1);
    if (l.dir === 'right') g.fillRect(a.x + MAP_CELL_W, a.y + MAP_CELL_H / 2 - 3, MAP_GAP, 6);
    else g.fillRect(a.x + MAP_CELL_W / 2 - 3, a.y + MAP_CELL_H, 6, MAP_GAP);
  }
  for (const c of cells) {
    const p = at(c.gx, c.gy);
    const a = c.visited ? 1 : 0.45;
    g.fillStyle(PAL.ink, 1).fillRect(p.x - 3, p.y - 3, MAP_CELL_W + 6, MAP_CELL_H + 6);
    g.fillStyle(MAP_COLOUR[c.kind], a).fillRect(p.x, p.y, MAP_CELL_W, MAP_CELL_H);
    if (c.visited) g.fillStyle(0xffffff, 0.25).fillRect(p.x, p.y, MAP_CELL_W, 3);
    roomIcon(g, c.kind, p.x + MAP_CELL_W / 2, p.y + MAP_CELL_H / 2, a);
    if (c.current) {
      g.lineStyle(3, 0xffffff, 1).strokeRect(p.x - 4, p.y - 4, MAP_CELL_W + 8, MAP_CELL_H + 8);
      g.fillStyle(0xffffff, 1).fillCircle(p.x + MAP_CELL_W / 2, p.y + MAP_CELL_H / 2, 3);
    }
  }
}

/** A few pixels that say what a special room is (shop: coin, item: star, boss: skull, challenge: !, sacrifice: drop). */
function roomIcon(g: Phaser.GameObjects.Graphics, kind: string, cx: number, cy: number, a: number): void {
  const dark = PAL.ink;
  switch (kind) {
    case 'item':
      g.fillStyle(dark, a).fillRect(cx - 1, cy - 6, 3, 12).fillRect(cx - 6, cy - 1, 12, 3);
      break;
    case 'shop':
      g.fillStyle(dark, a).fillCircle(cx, cy, 5);
      g.fillStyle(PAL.coin, a).fillCircle(cx, cy, 3);
      break;
    case 'boss': case 'rush':
      g.fillStyle(0xffffff, a).fillCircle(cx, cy - 1, 5).fillRect(cx - 3, cy + 2, 6, 4);
      g.fillStyle(dark, a).fillCircle(cx - 2, cy - 1, 1.5).fillCircle(cx + 2, cy - 1, 1.5);
      break;
    case 'challenge':
      g.fillStyle(dark, a).fillRect(cx - 1, cy - 6, 3, 8).fillRect(cx - 1, cy + 4, 3, 3);
      break;
    case 'sacrifice':
      g.fillStyle(dark, a).fillTriangle(cx, cy - 6, cx - 5, cy + 5, cx + 5, cy + 5);
      g.fillStyle(0xffd0e0, a).fillTriangle(cx, cy - 2, cx - 2, cy + 3, cx + 2, cy + 3);
      break;
    default:
  }
}
