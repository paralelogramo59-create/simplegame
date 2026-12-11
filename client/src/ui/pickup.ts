import Phaser from 'phaser';
import { FAMILIES, ITEMS, type FamilyId, type ItemId, type Synergy } from '@simplegame/shared';
import { VIEW_H, VIEW_W, italicText, uiText } from '../view';
import { PAL, chip, css, iconPlate, panel, shade } from './skin';

const BANNER_W = 640;
const BANNER_H = 114;
const BANNER_BOTTOM = VIEW_H - 74;
const TOAST_W = 560;
const TOAST_H = 74;
const TOAST_GAP = 8;
const MAX_TOASTS = 3;
const BANNER_MS = 2600;
const RARE_MS = 3600;
const TOAST_MS = 3600;
/** A pause between combination toasts that appear together, so each one is read. */
const TOAST_STAGGER_MS = 400;

/**
 * What the player sees on picking something up: an ornate framed card with the item's icon,
 * name and one-line flavour joke (effects live in the Mochila), plus combo and set toasts.
 */
export class PickupFeed {
  private banner?: Phaser.GameObjects.Container;
  private toasts: Phaser.GameObjects.Container[] = [];
  private pending = 0;
  private timers: Phaser.Time.TimerEvent[] = [];

  constructor(private scene: Phaser.Scene, private layer: Phaser.GameObjects.Layer) {}

  item(id: ItemId): void {
    this.banner?.destroy();
    const def = ITEMS[id], fam = FAMILIES[def.fam];
    const ox = -BANNER_W / 2, oy = -BANNER_H / 2;
    const c = this.scene.add.container(VIEW_W / 2, BANNER_BOTTOM - BANNER_H / 2).setDepth(80);
    const g = this.scene.add.graphics();
    panel(g, ox, oy, BANNER_W, BANNER_H, {
      accent: def.rare ? PAL.gold : fam.color,
      edge: def.rare ? PAL.gold : PAL.brass,
      ornate: def.rare,
      alpha: 0.94,
    });
    c.add(g);
    c.add(iconPlate(this.scene, id, ox + 72, 0, 84));
    const right = BANNER_W / 2 - 18;
    const tag = chip(this.scene, 0, oy + 14, fam.name.toUpperCase(), fam.color, PAL.text, 13);
    tag.obj.x = right - tag.w;
    c.add(tag.obj);
    let left = tag.obj.x;
    if (def.rare) {
      const rare = chip(this.scene, 0, oy + 14, 'RARO', PAL.gold, css(PAL.ink), 13);
      rare.obj.x = tag.obj.x - 8 - rare.w;
      c.add(rare.obj);
      left = rare.obj.x;
    }
    const name = this.scene.add.text(ox + 128, oy + 12, def.name, uiText(32, def.rare ? css(PAL.goldHi) : PAL.text));
    const room = left - 12 - name.x;
    if (name.width > room) name.setScale(room / name.width);
    const quip = this.scene.add.text(ox + 128, oy + 56, def.quip, italicText(20, PAL.soft)).setWordWrapWidth(BANNER_W - 128 - 24);
    c.add([name, quip]);
    this.layer.add(c);
    this.banner = c;
    this.popIn(c);
    if (def.rare) this.shine(c, ox, oy);
    this.leaveAfter(c, def.rare ? RARE_MS : BANNER_MS, () => { if (this.banner === c) this.banner = undefined; });
  }

  /** A combination that just came alive: emerald when helpful, magenta when it complicates the build. */
  combo(s: Synergy): void {
    this.toast(s.good ? 'COMBO!' : 'TRETA!', s.good ? PAL.good : PAL.bad, s.good ? css(PAL.ink) : PAL.text, s.name, s.quip);
  }

  /** Three items of one family. */
  set(fam: FamilyId): void {
    const f = FAMILIES[fam];
    this.toast('SET!', f.color, PAL.text, f.name, f.quip);
  }

  clear(): void {
    this.banner?.destroy();
    this.banner = undefined;
    for (const t of this.toasts) t.destroy();
    this.toasts = [];
    for (const t of this.timers) t.remove(false);
    this.timers = [];
    this.pending = 0;
  }

  /** Shows several notices one after the other (each waits for the one before). */
  private toast(tag: string, color: number, tagColor: string, title: string, line: string): void {
    const at = this.pending * TOAST_STAGGER_MS;
    this.pending++;
    this.timers.push(this.scene.time.delayedCall(at, () => {
      this.pending = Math.max(0, this.pending - 1);
      this.showToast(tag, color, tagColor, title, line);
    }));
  }

  private showToast(tag: string, color: number, tagColor: string, title: string, line: string): void {
    if (this.toasts.length >= MAX_TOASTS) this.drop(this.toasts[0]);
    const ox = -TOAST_W / 2, oy = -TOAST_H / 2;
    const c = this.scene.add.container(VIEW_W / 2, 0).setDepth(81);
    const g = this.scene.add.graphics();
    panel(g, ox, oy, TOAST_W, TOAST_H, { edge: shade(color, 0.78), alpha: 0.94 });
    g.fillStyle(color, 1).fillRect(ox + 8, oy + 8, 128, TOAST_H - 16);
    g.fillStyle(shade(color, 1.3), 0.9).fillRect(ox + 8, oy + 8, 128, 3);
    g.fillStyle(shade(color, 0.7), 0.8).fillRect(ox + 8, oy + TOAST_H - 11, 128, 3);
    c.add(g);
    c.add(this.scene.add.text(ox + 8 + 64, 0, tag, { ...uiText(24, tagColor), strokeThickness: 0, shadow: { offsetX: 0, offsetY: 0, color: '#000', blur: 0, stroke: false, fill: false } }).setOrigin(0.5));
    const t = this.scene.add.text(ox + 150, oy + 9, title, uiText(23, PAL.text));
    if (t.width > TOAST_W - 150 - 16) t.setScale((TOAST_W - 150 - 16) / t.width);
    c.add([t, this.scene.add.text(ox + 150, oy + 40, line, italicText(17, PAL.soft)).setWordWrapWidth(TOAST_W - 150 - 16)]);
    this.layer.add(c);
    this.toasts.push(c);
    this.stack(c);
    this.popIn(c);
    this.leaveAfter(c, TOAST_MS, () => { this.toasts = this.toasts.filter((x) => x !== c); this.stack(); });
  }

  private drop(c: Phaser.GameObjects.Container): void {
    this.toasts = this.toasts.filter((x) => x !== c);
    c.destroy();
  }

  /** Oldest toast on top, newest just above the item card; the others slide, `fresh` starts in place. */
  private stack(fresh?: Phaser.GameObjects.Container): void {
    const first = BANNER_BOTTOM - BANNER_H - 12 - TOAST_H / 2;
    this.toasts.slice().reverse().forEach((c, i) => {
      const y = first - i * (TOAST_H + TOAST_GAP);
      if (c === fresh) c.y = y;
      else this.scene.tweens.add({ targets: c, y, duration: 160, ease: 'Sine.Out' });
    });
  }

  /** Squash-and-stretch entrance bounce inspired by Soul Knight / Enter the Gungeon banners. */
  private popIn(c: Phaser.GameObjects.Container): void {
    c.setAlpha(0).setScale(0.76, 1.15);
    this.scene.tweens.add({
      targets: c,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: 240,
      ease: 'Back.Out',
    });
  }

  private leaveAfter(c: Phaser.GameObjects.Container, ms: number, done: () => void): void {
    this.scene.tweens.add({
      targets: c, alpha: 0, y: c.y + 18, delay: ms - 360, duration: 360, ease: 'Sine.In',
      onComplete: () => { done(); c.destroy(); },
    });
  }

  /** A rare find: a bright golden shimmer sweep + tiny corner sparkles. */
  private shine(c: Phaser.GameObjects.Container, ox: number, oy: number): void {
    const glint = this.scene.add.graphics();
    glint.fillStyle(PAL.goldHi, 0.28).fillRect(0, 0, 34, BANNER_H - 12).setPosition(ox + 6, oy + 6);
    c.add(glint);
    this.scene.tweens.add({ targets: glint, x: ox + BANNER_W - 40, duration: 640, delay: 240, repeat: 1, repeatDelay: 460, ease: 'Sine.InOut' });
    for (let i = 0; i < 6; i++) {
      const sx = ox + 30 + (i / 5) * (BANNER_W - 60);
      const sy = oy + (i % 2 === 0 ? 6 : BANNER_H - 6);
      const star = this.scene.add.rectangle(sx, sy, 6, 6, PAL.goldHi, 0.95).setAngle(45);
      c.add(star);
      this.scene.tweens.add({
        targets: star,
        y: sy + (i % 2 === 0 ? -16 : 16),
        alpha: 0,
        scale: 0.2,
        delay: 120 + i * 70,
        duration: 520,
        ease: 'Cubic.Out',
        onComplete: () => star.destroy(),
      });
    }
  }
}
