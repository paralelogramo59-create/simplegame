import Phaser from 'phaser';
import { FLOOR_GRID, type ItemId } from '@simplegame/shared';
import { artScale } from '../art';
import { bossBarFill, stepBossLag, type BossLagState } from '../damageView';
import { COIN_FRAME } from '../frames';
import { TEX } from '../scenes/BootScene';
import { heartStep, type MinimapCell, type MinimapLink } from '../hud';
import { VIEW_H, VIEW_W, uiText } from '../view';
import { PAL, U, css, iconPlate, panel, shade } from './skin';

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

const PILL_W = 152;
const PILL_H = 44;

/** The coin counter: a dungeon-bevelled brass pill with a coin icon and crisp counter. */
export class CoinPill {
  private text: Phaser.GameObjects.Text;
  private coin: Phaser.GameObjects.Image;
  private box: Phaser.GameObjects.Container;
  private last = -1;

  constructor(private scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    const x = VIEW_W - 22 - PILL_W, y = 10;
    const g = scene.add.graphics();
    panel(g, 0, 0, PILL_W, PILL_H, { fill: PAL.plate, edge: PAL.brass, alpha: 0.92, shadow: true });
    g.fillStyle(PAL.ink, 0.35).fillRect(U + 2, U + 2, 42, PILL_H - 2 * U - 4);
    this.coin = scene.add.image(27, PILL_H / 2, TEX.atlas, COIN_FRAME).setScale(0.95);
    this.text = scene.add.text(PILL_W - 16, PILL_H / 2, '0', uiText(26, css(PAL.coin))).setOrigin(1, 0.5);
    this.box = scene.add.container(x, y, [g, this.coin, this.text]).setDepth(60);
    layer.add(this.box);
  }

  set(coins: number): void {
    if (coins === this.last) return;
    const first = this.last < 0;
    const gained = coins > this.last;
    this.last = coins;
    this.text.setText(String(coins));
    if (first) return;
    this.scene.tweens.killTweensOf([this.text, this.coin]);
    this.text.setColor(gained ? css(PAL.goldHi) : '#ff9f8a');
    this.scene.tweens.add({
      targets: this.text,
      scale: { from: gained ? 1.38 : 0.85, to: 1 },
      duration: 220,
      ease: 'Back.Out',
      onComplete: () => { if (this.text.active) this.text.setColor(css(PAL.coin)); },
    });
    if (gained) {
      this.scene.tweens.add({ targets: this.coin, scale: { from: 1.28, to: 0.95 }, duration: 220, ease: 'Back.Out' });
    }
  }

  setVisible(on: boolean): void {
    this.box.setVisible(on);
  }
}

// ---- Items ----

const STRIP_PLATE = 46;
const STRIP_GAP = 4;
const STRIP_MAX = 9;

/** The items picked up so far, seated inside a slim dungeon tray along the bottom wall. */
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
    if (items.length === 0) return;
    const shown = items.slice(-STRIP_MAX);
    const over = items.length - shown.length;
    const w = shown.length * (STRIP_PLATE + STRIP_GAP) - STRIP_GAP;
    const overW = over > 0 ? 44 : 0;
    const trayW = w + overW + 20;
    const trayH = STRIP_PLATE + 12;
    const trayX = VIEW_W / 2 - trayW / 2;
    const y = VIEW_H - 10 - STRIP_PLATE / 2;
    const tray = this.scene.add.graphics();
    panel(tray, trayX, y - trayH / 2, trayW, trayH, { fill: PAL.plateLo, edge: PAL.ink, alpha: 0.82, shadow: false });
    this.row.add(tray);

    let x = trayX + 10 + overW + STRIP_PLATE / 2;
    if (over > 0) {
      this.row.add(this.scene.add.text(trayX + 10 + overW - 8, y, `+${over}`, uiText(20, css(PAL.goldHi))).setOrigin(1, 0.5));
    }
    shown.forEach((id, i) => {
      const plate = iconPlate(this.scene, id, x, y, STRIP_PLATE);
      this.row.add(plate);
      if (grew && i === shown.length - 1) {
        this.scene.tweens.add({ targets: plate, scale: { from: 1.65, to: 1 }, duration: 300, ease: 'Back.Out' });
      }
      x += STRIP_PLATE + STRIP_GAP;
    });
  }
}

// ---- Boss ----

const BOSS_W = 440;
const BOSS_H = 54;
const BOSS_BAR_H = 14;

export interface BossView {
  name: string;
  hp: number;
  max: number;
  /** 1, 2 or 3: the stage it is in. */
  stage: number;
}

const STAGE_COLOUR = [0xd43c3c, 0xff7b36, 0xffd85a];

/**
 * Ornate boss health frame tucked cleanly along the top wall:
 * features a trailing damage-lag ghost bar (Gungeon / Hades style), hit flash + micro-shake,
 * notched stage dividers and glowing diamond stage gems.
 */
export class BossFrame {
  private root: Phaser.GameObjects.Container;
  private plate: Phaser.GameObjects.Graphics;
  private bar: Phaser.GameObjects.Graphics;
  private name: Phaser.GameObjects.Text;
  private shown?: string;
  private lastFill = 1;
  private lastStage = 1;
  private lagState: BossLagState = { lag: 1, holdMs: 0, flash: 0 };
  private baseX: number;
  private baseY: number;

  constructor(private scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, private marks: readonly number[], y = 8) {
    this.baseX = VIEW_W / 2;
    this.baseY = y;
    this.plate = scene.add.graphics();
    this.bar = scene.add.graphics();
    this.name = scene.add.text(0, 6, '', uiText(22, PAL.text)).setOrigin(0.5, 0);
    this.root = scene.add.container(this.baseX, this.baseY, [this.plate, this.bar, this.name]).setDepth(72).setVisible(false);
    layer.add(this.root);
  }

  update(boss: BossView | undefined, deltaMs = 16.67): void {
    this.bar.clear();
    if (!boss) {
      if (this.shown !== undefined) {
        this.plate.clear();
        this.name.setText('');
        this.shown = undefined;
        this.root.setVisible(false);
      }
      return;
    }
    const fill = bossBarFill(boss.hp, boss.max);
    if (this.shown !== boss.name) {
      this.shown = boss.name;
      this.lastFill = fill;
      this.lastStage = boss.stage;
      this.lagState = { lag: fill, holdMs: 0, flash: 0 };
      this.name.setText(boss.name);
      this.plate.clear();
      panel(this.plate, -BOSS_W / 2, 0, BOSS_W, BOSS_H, { fill: PAL.plate, edge: PAL.brass, ornate: true, alpha: 0.94 });
      // Tiny skull badge left of the boss name
      const sx = -Math.min(BOSS_W / 2 - 26, this.name.width / 2 + 18), sy = 17;
      this.plate.fillStyle(PAL.text === '#fff6e6' ? 0xfff6e6 : 0xffffff, 0.9).fillCircle(sx, sy - 1, 6).fillRect(sx - 4, sy + 2, 8, 4);
      this.plate.fillStyle(PAL.ink, 1).fillCircle(sx - 2, sy - 1, 1.5).fillCircle(sx + 2, sy - 1, 1.5);
      this.root.setVisible(true).setAlpha(0).setY(this.baseY - 12);
      this.scene.tweens.killTweensOf(this.root);
      this.scene.tweens.add({ targets: this.root, alpha: 1, y: this.baseY, duration: 240, ease: 'Back.Out' });
    }

    if (fill < this.lastFill - 0.001) {
      const drop = this.lastFill - fill;
      this.lagState = { lag: Math.max(this.lagState.lag, this.lastFill), holdMs: 240, flash: Math.min(1, 0.55 + drop * 4) };
      if (drop >= 0.04 || boss.stage > this.lastStage) {
        const amp = boss.stage > this.lastStage ? 5 : 2.5;
        this.scene.tweens.add({
          targets: this.root,
          x: { from: this.baseX - amp, to: this.baseX + amp },
          duration: 38,
          yoyo: true,
          repeat: 2,
          onComplete: () => { if (this.root.active) this.root.setX(this.baseX); },
        });
      }
    }
    this.lastFill = fill;
    this.lastStage = boss.stage;
    this.lagState = stepBossLag(this.lagState, fill, deltaMs);

    const x = -BOSS_W / 2 + 16, y = 32, w = BOSS_W - 32 - 64;
    const colour = STAGE_COLOUR[Math.min(boss.stage, 3) - 1];
    // Outer well
    this.bar.fillStyle(PAL.ink, 1).fillRect(x - 3, y - 3, w + 6, BOSS_BAR_H + 6);
    this.bar.fillStyle(shade(colour, 0.28), 1).fillRect(x, y, w, BOSS_BAR_H);
    // Trailing damage ghost bar (warm white-gold)
    if (this.lagState.lag > fill) {
      this.bar.fillStyle(0xfff0c4, 0.92).fillRect(x, y, w * this.lagState.lag, BOSS_BAR_H);
    }
    // Live HP fill + crisp top specular sheen
    this.bar.fillStyle(colour, 1).fillRect(x, y, w * fill, BOSS_BAR_H);
    this.bar.fillStyle(shade(colour, 1.38), 0.9).fillRect(x, y, w * fill, 3);
    this.bar.fillStyle(shade(colour, 0.65), 0.85).fillRect(x, y + BOSS_BAR_H - 3, w * fill, 3);
    // Brief white flash overlay when hit
    if (this.lagState.flash > 0.05) {
      this.bar.fillStyle(0xffffff, this.lagState.flash * 0.45).fillRect(x, y, w * fill, BOSS_BAR_H);
    }
    // Stage divider notches
    for (const m of this.marks) {
      this.bar.fillStyle(PAL.ink, 1).fillRect(x + w * m - 1.5, y - 3, 3, BOSS_BAR_H + 6);
      this.bar.fillStyle(PAL.brass, 0.8).fillRect(x + w * m - 0.5, y - 3, 1, 3);
    }
    // Diamond stage gems on the right
    const diamond = (cx: number, cy: number, r: number, col: number) => {
      this.bar.fillStyle(col, 1).beginPath()
        .moveTo(cx, cy - r).lineTo(cx + r, cy).lineTo(cx, cy + r).lineTo(cx - r, cy)
        .closePath().fillPath();
    };
    for (let i = 0; i < 3; i++) {
      const gx = x + w + 20 + i * 18, gy = y + BOSS_BAR_H / 2;
      const lit = i < boss.stage;
      diamond(gx, gy, 8, PAL.ink);
      diamond(gx, gy, 5, lit ? STAGE_COLOUR[i] : PAL.plateHi);
      if (lit) this.bar.fillStyle(0xffffff, 0.75).fillRect(gx - 1.5, gy - 3, 3, 2);
    }
  }
}

// ---- Minimap ----

const MAP_CELL_W = 22;
const MAP_CELL_H = 15;
const MAP_GAP = 7;

const MAP_COLOUR: Record<string, number> = {
  start: 0xd2c9b8, normal: 0xb6acc0, item: 0xf2c14e, boss: 0xd84646, challenge: 0xb070e0, rush: 0xd84646,
  shop: 0x5fe098, sacrifice: 0xd66094, ambush: 0xeb7e38,
};

/** Top-left of the cell grid, in UI pixels: the whole floor's grid sits in the top-right corner, so rooms never shift as new ones show up. */
const MAP_ORIGIN = { x: VIEW_W - 28 - (FLOOR_GRID * (MAP_CELL_W + MAP_GAP) - MAP_GAP), y: 66 };

/** The floor so far: framed in a snug dungeon bezel, linked rooms by type, current room crisply ringed. */
export function drawMinimap(g: Phaser.GameObjects.Graphics, cells: MinimapCell[], links: MinimapLink[], pulse = 1): void {
  g.clear();
  if (cells.length === 0) return;
  const at = (gx: number, gy: number) => ({ x: MAP_ORIGIN.x + gx * (MAP_CELL_W + MAP_GAP), y: MAP_ORIGIN.y + gy * (MAP_CELL_H + MAP_GAP) });

  // Snug dungeon bezel framing the revealed cluster of rooms
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of cells) {
    const p = at(c.gx, c.gy);
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + MAP_CELL_W);
    maxY = Math.max(maxY, p.y + MAP_CELL_H);
  }
  const pad = 9;
  panel(g, minX - pad, minY - pad, maxX - minX + pad * 2, maxY - minY + pad * 2, {
    fill: PAL.plateLo,
    edge: PAL.brass,
    alpha: 0.78,
    shadow: false,
  });

  // Door corridors
  for (const l of links) {
    const a = at(l.gx, l.gy);
    g.fillStyle(PAL.ink, 1);
    if (l.dir === 'right') {
      g.fillRect(a.x + MAP_CELL_W, a.y + MAP_CELL_H / 2 - 3, MAP_GAP, 6);
      g.fillStyle(PAL.plateHi, 0.85).fillRect(a.x + MAP_CELL_W, a.y + MAP_CELL_H / 2 - 1, MAP_GAP, 2);
    } else {
      g.fillRect(a.x + MAP_CELL_W / 2 - 3, a.y + MAP_CELL_H, 6, MAP_GAP);
      g.fillStyle(PAL.plateHi, 0.85).fillRect(a.x + MAP_CELL_W / 2 - 1, a.y + MAP_CELL_H, 2, MAP_GAP);
    }
  }

  for (const c of cells) {
    const p = at(c.gx, c.gy);
    const a = c.visited ? 1 : 0.42;
    g.fillStyle(PAL.ink, 1).fillRect(p.x - 2, p.y - 2, MAP_CELL_W + 4, MAP_CELL_H + 4);
    g.fillStyle(MAP_COLOUR[c.kind], a).fillRect(p.x, p.y, MAP_CELL_W, MAP_CELL_H);
    if (c.visited) {
      g.fillStyle(0xffffff, 0.28).fillRect(p.x, p.y, MAP_CELL_W, 2);
      g.fillStyle(0x000000, 0.22).fillRect(p.x, p.y + MAP_CELL_H - 2, MAP_CELL_W, 2);
    }
    roomIcon(g, c.kind, p.x + MAP_CELL_W / 2, p.y + MAP_CELL_H / 2, a);
    if (c.current) {
      const ringAlpha = 0.7 + 0.3 * pulse;
      g.lineStyle(3, PAL.goldHi, ringAlpha).strokeRect(p.x - 3, p.y - 3, MAP_CELL_W + 6, MAP_CELL_H + 6);
      g.fillStyle(0xffffff, 1).fillCircle(p.x + MAP_CELL_W / 2, p.y + MAP_CELL_H / 2, 2.8);
    }
  }
}

/** A few pixels that say what a special room is (shop: coin, item: star, boss: skull, challenge: !, sacrifice: drop, ambush: X). */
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
    case 'ambush':
      g.lineStyle(2.5, dark, a).lineBetween(cx - 4, cy - 4, cx + 4, cy + 4).lineBetween(cx + 4, cy - 4, cx - 4, cy + 4);
      break;
    default:
  }
}
