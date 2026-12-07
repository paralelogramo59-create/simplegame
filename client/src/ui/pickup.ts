import Phaser from 'phaser';
import { FAMILIES, ITEMS, type FamilyId, type ItemId, type Synergy } from '@simplegame/shared';
import { VIEW_H, VIEW_W, uiText } from '../view';
import { PAL, chip, css, iconPlate, panel, shade } from './skin';

const BANNER_W = 640;
const BANNER_H = 116;
const BANNER_BOTTOM = VIEW_H - 72;
const TOAST_W = 560;
const TOAST_H = 76;
const TOAST_GAP = 8;
const MAX_TOASTS = 3;
const BANNER_MS = 2600;
const RARE_MS = 3600;
const TOAST_MS = 3600;
/** A pause between combination toasts that appear together, so each one is read. */
const TOAST_STAGGER_MS = 420;

const italic = (size: number, color: string) => ({ ...uiText(size, color), fontStyle: 'italic', strokeThickness: 3 });

/**
 * What the player sees on picking something up: a framed card with the item's icon, name and a
 * one-line joke (never the effect: that is in the Mochila), and a toast for every combination
 * or set the pickup brought alive.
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
    panel(g, ox, oy, BANNER_W, BANNER_H, { accent: def.rare ? PAL.gold : fam.color, alpha: 0.88 });
    c.add(g);
    c.add(iconPlate(this.scene, id, ox + 74, 0, 88));
    const right = BANNER_W / 2 - 18;
    const tag = chip(this.scene, 0, oy + 14, fam.name.toUpperCase(), fam.color, PAL.text, 14);
    tag.obj.x = right - tag.w;
    c.add(tag.obj);
    let left = tag.obj.x;
    if (def.rare) {
      const rare = chip(this.scene, 0, oy + 14, 'RARO', PAL.gold, css(PAL.ink), 14);
      rare.obj.x = tag.obj.x - 8 - rare.w;
      c.add(rare.obj);
      left = rare.obj.x;
    }
    const name = this.scene.add.text(ox + 132, oy + 12, def.name, uiText(34, def.rare ? css(PAL.goldHi) : PAL.text));
    const room = left - 12 - name.x;
    if (name.width > room) name.setScale(room / name.width);
    const quip = this.scene.add.text(ox + 132, oy + 58, def.quip, italic(22, PAL.soft)).setWordWrapWidth(BANNER_W - 132 - 24);
    c.add([name, quip]);
    this.layer.add(c);
    this.banner = c;
    this.popIn(c, 1);
    if (def.rare) this.shine(c, ox, oy);
    this.leaveAfter(c, def.rare ? RARE_MS : BANNER_MS, () => { if (this.banner === c) this.banner = undefined; });
  }

  /** A combination that just came alive: green and cheerful, or magenta when it works against the build. */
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
    panel(g, ox, oy, TOAST_W, TOAST_H, { edge: shade(color, 0.7), alpha: 0.88 });
    g.fillStyle(color, 1).fillRect(ox + 8, oy + 8, 132, TOAST_H - 16);
    g.fillStyle(shade(color, 1.25), 1).fillRect(ox + 8, oy + 8, 132, 3);
    c.add(g);
    c.add(this.scene.add.text(ox + 8 + 66, 0, tag, { ...uiText(26, tagColor), strokeThickness: 0 }).setOrigin(0.5));
    const t = this.scene.add.text(ox + 156, oy + 9, title, uiText(24, PAL.text));
    if (t.width > TOAST_W - 156 - 14) t.setScale((TOAST_W - 156 - 14) / t.width);
    c.add([t, this.scene.add.text(ox + 156, oy + 41, line, italic(18, PAL.soft)).setWordWrapWidth(TOAST_W - 156 - 14)]);
    this.layer.add(c);
    this.toasts.push(c);
    this.stack(c);
    this.popIn(c, 1);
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

  private popIn(c: Phaser.GameObjects.Container, scale: number): void {
    c.setAlpha(0).setScale(scale * 0.7);
    this.scene.tweens.add({ targets: c, alpha: 1, scale, duration: 260, ease: 'Back.Out' });
  }

  private leaveAfter(c: Phaser.GameObjects.Container, ms: number, done: () => void): void {
    this.scene.tweens.add({
      targets: c, alpha: 0, y: c.y + 18, delay: ms - 380, duration: 380, ease: 'Sine.In',
      onComplete: () => { done(); c.destroy(); },
    });
  }

  /** A rare find: a gold glint sweeping over the card, twice. */
  private shine(c: Phaser.GameObjects.Container, ox: number, oy: number): void {
    const glint = this.scene.add.graphics();
    glint.fillStyle(0xffffff, 0.22).fillRect(0, 0, 36, BANNER_H - 12).setPosition(ox, oy + 6);
    c.add(glint);
    this.scene.tweens.add({ targets: glint, x: ox + BANNER_W - 36, duration: 700, delay: 280, repeat: 1, repeatDelay: 500, ease: 'Sine.InOut' });
  }
}
