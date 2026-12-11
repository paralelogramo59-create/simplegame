/**
 * Draws what dressPlan.ts plans: torches with a flicker and a light pool, a vignette, rugs, rings,
 * decals, the shop counter, the altar, candles, a shopkeeper and a devil clerk who talk, and the
 * pedestals under every pickup on offer. All of it is drawn in world pixels (four screen pixels each),
 * under the bodies and without collision.
 */
import Phaser from 'phaser';
import { ROOM_H, ROOM_W } from '@simplegame/shared';
import { artScale } from './art';
import type { Decal, DressPlan, Prop } from './dressPlan';
import { circlePoints, linePoints, starLines } from './pixels';
import { TEX } from './scenes/BootScene';
import { IMP_DONE, IMP_IDLE, IMP_NEAR, KEEPER_BROKE, KEEPER_IDLE, KEEPER_THANKS, nextLine } from './talk';
import { PAL, panel, shade } from './ui/skin';
import { ZOOM, bodyText } from './view';

const GLOW = 'glow';
const VIGNETTE = 'vignette';

/** A white disc fading to nothing, drawn once: tinted and added over the room it is a pool of light. */
function gradientTexture(scene: Phaser.Scene, key: string, size: number, radius: number, stops: [number, number][]): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, size, size);
  if (!tex) return;
  const ctx = tex.getContext();
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, radius);
  for (const [at, alpha] of stops) grad.addColorStop(at, `rgba(255,255,255,${alpha})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  tex.refresh();
}

function makeLightTextures(scene: Phaser.Scene): void {
  gradientTexture(scene, GLOW, 64, 32, [[0, 1], [0.25, 0.55], [0.6, 0.15], [1, 0]]);
  gradientTexture(scene, VIGNETTE, 128, 128 * Math.SQRT1_2, [[0, 0], [0.55, 0], [1, 0.85]]);
}

type Gfx = Phaser.GameObjects.Graphics;

/** One world pixel (or a block of them) of a colour. */
const px = (g: Gfx, color: number, x: number, y: number, w = 1, h = 1, alpha = 1): void => {
  g.fillStyle(color, alpha).fillRect(Math.round(x), Math.round(y), w, h);
};

/** A flame growing up from (x, y): outer colour, a lighter middle and a pale core. */
function flame(g: Gfx, color: number, x: number, y: number, w: number, h: number): void {
  px(g, color, x - w / 2, y - h, w, h);
  if (w >= 3 && h >= 3) px(g, shade(color, 1.4), x - w / 2 + 1, y - h + 1, w - 2, h - 1);
  px(g, 0xfff6d0, x - 0.5, y - Math.max(1, h - 2), 1, Math.max(1, h - 2));
}

/** A teardrop flame standing on `base`: rows narrower toward the tip, which sways by up to `sway` pixels. */
function teardrop(g: Gfx, color: number, x: number, base: number, w: number, h: number, sway: number): void {
  for (let i = 0; i < h; i++) {
    const t = i / h;
    let width = Math.max(1, Math.round(w * (1 - Math.pow(t, 1.4))));
    if (width % 2 === 0) width++;
    px(g, color, x - (width - 1) / 2 + Math.round(sway * t * t), base - 1 - i, width, 1);
  }
}

/** A wall torch: an iron cup on a stem, a flame in three layers. `big` is a bowl of fire. */
function drawTorch(g: Gfx, color: number, x: number, big: boolean, time: number, phase: number): void {
  const sway = Math.sin(time / 170 + phase) * (big ? 1.6 : 1.1);
  const flick = Math.sin(time / 90 + phase) + 0.8 * Math.sin(time / 47 + phase * 2);
  const base = big ? 11 : 9;
  const w = big ? 7 : 5, h = Math.round((big ? 10 : 7) + flick * (big ? 1.4 : 0.9));
  const cup = big ? [11, 9, 7] : [7, 5, 3];
  const tone = [0x6a6a78, 0x44444e, 0x2a2a32];
  cup.forEach((width, i) => px(g, tone[i], x - (width - 1) / 2, base + i, width, 1));
  px(g, 0x2a2a32, x, base + 3, 1, big ? 3 : 2);
  teardrop(g, color, x, base, w, h, sway);
  teardrop(g, shade(color, 1.45), x, base, Math.max(3, w - 2), Math.round(h * 0.72), sway * 0.7);
  teardrop(g, 0xfff6d0, x, base, big ? 3 : 1, Math.max(2, Math.round(h * 0.42)), sway * 0.4);
}

const RUGS = {
  treasure: { base: 0x4a2a6a, edge: 0x2a1540, line: 0xd4a72c, motif: 0xe8c44a },
  shop: { base: 0x8a2f2f, edge: 0x4a1414, line: 0xe8d9b0, motif: 0xe8d9b0 },
  boss: { base: 0x7a1c24, edge: 0x3a0a10, line: 0xd4a72c, motif: 0xc89a24 },
} as const;

function diamond(g: Gfx, color: number, cx: number, cy: number): void {
  px(g, color, cx, cy - 2);
  px(g, color, cx - 1, cy - 1, 3);
  px(g, color, cx - 2, cy, 5);
  px(g, color, cx - 1, cy + 1, 3);
  px(g, color, cx, cy + 2);
}

function drawRug(g: Gfx, p: Extract<Prop, { t: 'rug' }>): void {
  const { x, y, w, h } = p;
  const pal = RUGS[p.style];
  px(g, pal.edge, x, y, w, h);
  px(g, pal.base, x + 1, y + 1, w - 2, h - 2);
  px(g, pal.line, x + 3, y + 3, w - 6, 1);
  px(g, pal.line, x + 3, y + h - 4, w - 6, 1);
  px(g, pal.line, x + 3, y + 3, 1, h - 6);
  px(g, pal.line, x + w - 4, y + 3, 1, h - 6);
  const along = w >= h ? w : h;
  const n = Math.max(1, Math.floor((along - 12) / 14));
  const start = Math.floor((along - (n - 1) * 14) / 2);
  for (let i = 0; i < n; i++) {
    if (w >= h) diamond(g, pal.motif, x + start + i * 14, y + Math.floor(h / 2));
    else diamond(g, pal.motif, x + Math.floor(w / 2), y + start + i * 14);
  }
}

function drawRing(g: Gfx, p: Extract<Prop, { t: 'ring' }>): void {
  const color = p.star ? 0xb02030 : 0x8a2430;
  for (const pt of circlePoints(p.x, p.y, p.r)) px(g, color, pt.x, pt.y, 1, 1, 0.9);
  if (p.star) {
    for (const pt of circlePoints(p.x, p.y, p.r - 4)) px(g, color, pt.x, pt.y, 1, 1, 0.9);
    for (const [a, b] of starLines(p.x, p.y, p.r - 2)) for (const pt of linePoints(a.x, a.y, b.x, b.y)) px(g, color, pt.x, pt.y, 1, 1, 0.9);
    // Little marks between the two circles, like letters.
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8 + Math.PI / 16;
      px(g, color, p.x + Math.cos(a) * (p.r - 2), p.y + Math.sin(a) * (p.r - 2), 1, 1, 0.9);
    }
  } else {
    circlePoints(p.x, p.y, p.r - 4).forEach((pt, i) => { if (i % 2 === 0) px(g, color, pt.x, pt.y, 1, 1, 0.8); });
  }
}

/** Small pictures, one letter a colour. */
const DECAL_ART: Record<Decal, { rows: string[]; colors: Record<string, number> }> = {
  skull: { rows: ['.www.', 'wwwww', 'wkwkw', '.www.', '.wkw.'], colors: { w: 0xcfc6ac, k: 0x2a2026 } },
  bones: { rows: ['w..w.w.', '.ww.ww.', '..w..w.', '.w.ww..'], colors: { w: 0xcfc6ac } },
  rubble: { rows: ['..gg.', '.gggg', 'ggsgg', '.ss..'], colors: { g: 0x6d6672, s: 0x4a444f } },
  moss: { rows: ['.mnm...', 'mnmmnm.', '.mmnmm.', '..mm...'], colors: { m: 0x4e7a3a, n: 0x6fa04c } },
  stain: { rows: ['..r.r.', '.rrrr.', 'rrrrrr', '.rrr.r'], colors: { r: 0x4a1a1c } },
  coins: { rows: ['.yy.', 'yoyy', 'yyoy'], colors: { y: 0xe6b422, o: 0xa87a14 } },
};

function drawDecal(g: Gfx, p: Extract<Prop, { t: 'decal' }>): void {
  const art = DECAL_ART[p.kind];
  art.rows.forEach((row, dy) => [...row].forEach((ch, dx) => {
    const color = art.colors[ch];
    if (color !== undefined) px(g, color, p.x + dx, p.y + dy, 1, 1, p.kind === 'stain' || p.kind === 'moss' ? 0.8 : 1);
  }));
}

function drawBanner(g: Gfx, x: number): void {
  px(g, 0x3a2414, x - 5, 1, 10, 1);
  px(g, 0x9a1c2a, x - 4, 2, 8, 10);
  px(g, 0x5a0f18, x - 4, 2, 1, 10);
  px(g, 0x5a0f18, x + 3, 2, 1, 10);
  px(g, 0x9a1c2a, x - 4, 12, 3, 2);
  px(g, 0x9a1c2a, x + 1, 12, 3, 2);
  px(g, 0xe0b030, x - 1, 6, 2, 2);
}

function drawAwning(g: Gfx, p: Extract<Prop, { t: 'awning' }>): void {
  px(g, 0x3a2414, p.x, 1, p.w, 1);
  for (let i = 0; i * 8 < p.w; i++) {
    const color = i % 2 === 0 ? 0xb02a2a : 0xe8d9b0;
    px(g, color, p.x + i * 8, 2, 8, 9);
    px(g, shade(color, 0.8), p.x + i * 8, 11, 8, 1);
    px(g, color, p.x + i * 8 + 1, 12, 6, 1);
  }
}

function drawCounter(g: Gfx, p: Extract<Prop, { t: 'counter' }>): void {
  px(g, 0x000000, p.x + 1, p.y + p.h, p.w - 1, 2, 0.3);
  px(g, 0x55351e, p.x, p.y, p.w, p.h);
  px(g, 0x6b4426, p.x, p.y + 3, p.w, p.h - 3);
  px(g, 0x9a6a3a, p.x, p.y, p.w, 2);
  for (let x = p.x + 12; x < p.x + p.w - 4; x += 12) px(g, 0x3f2715, x, p.y + 3, 1, p.h - 3);
}

/** A speech bubble over a body, in the interface layer, that pops in and fades after a moment. */
class Bubble {
  private box: Phaser.GameObjects.Container;
  constructor(private scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, x: number, y: number, text: string, color: number) {
    const label = scene.add.text(0, 0, text, bodyText(18, '#fff6e6')).setOrigin(0.5, 1);
    const w = label.width + 36, h = label.height + 18;
    const g = scene.add.graphics();
    panel(g, -w / 2, -h - 12, w, h, { edge: color, shadow: true, alpha: 0.96 });
    g.fillStyle(color, 1).fillTriangle(-8, -12, 8, -12, 0, 0);
    g.fillStyle(PAL.plate, 1).fillTriangle(-5, -13, 5, -13, 0, -5);
    label.setPosition(0, -21);
    this.box = scene.add.container(x, y, [g, label]).setDepth(63).setAlpha(0).setScale(0.84);
    layer.add(this.box);
    scene.tweens.add({ targets: this.box, alpha: 1, scale: 1, duration: 160, ease: 'Back.Out' });
    scene.tweens.add({ targets: this.box, alpha: 0, y: y - 10, delay: 2200, duration: 380, ease: 'Sine.In', onComplete: () => this.box.destroy() });
  }
  destroy(): void {
    this.scene.tweens.killTweensOf(this.box);
    this.box.destroy();
  }
}

interface Folk {
  kind: 'keeper' | 'imp';
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  bubble?: Bubble;
  last?: string;
  nextAt: number;
  lines: readonly string[];
  /** How near the player has to come to make it say its near line. */
  near: number;
  nearLines: readonly string[];
  doneLines: readonly string[];
  /** Whether it was near the last time (a line is said when it first becomes true). */
  wasNear: boolean;
}

/** What the screen knows about the room each frame. */
export interface DressView {
  /** Where the player stands, in room px. */
  px: number;
  py: number;
  coins: number;
  /** The pickups on offer in the room right now. */
  offers: readonly { x: number; y: number; price?: number; pay?: string }[];
}

/** How often the flames are redrawn, in ms. */
const FLAME_MS = 80;

export class RoomDress {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private flames: Gfx;
  private flameFrame = -1;
  private torches: { x: number; big: boolean; glow: Phaser.GameObjects.Image; phase: number }[] = [];
  private candles: { g: Gfx; glow: Phaser.GameObjects.Image; phase: number; x: number; y: number }[] = [];
  private ambient: { glow: Phaser.GameObjects.Image; alpha: number; phase: number }[] = [];
  private folk: Folk[] = [];
  private lastOffers = -1;

  constructor(private scene: Phaser.Scene, private world: Phaser.GameObjects.Layer, private ui: Phaser.GameObjects.Layer, private ox: number, private plan: DressPlan) {
    makeLightTextures(scene);
    this.add(scene.add.image(ox, 0, VIGNETTE).setOrigin(0).setDisplaySize(ROOM_W, ROOM_H).setTint(plan.vignette.color).setAlpha(plan.vignette.alpha).setDepth(380));
    const floor = this.gfx(0.3), wall = this.gfx(0.6);
    this.flames = this.gfx(0.7);
    for (const p of plan.props) this.build(p, floor, wall);
  }

  private add<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.world.add(obj);
    this.objects.push(obj);
    return obj;
  }

  private gfx(depth: number): Gfx {
    return this.add(this.scene.add.graphics().setPosition(this.ox, 0).setDepth(depth));
  }

  private glow(x: number, y: number, size: number, color: number, alpha: number): Phaser.GameObjects.Image {
    return this.add(this.scene.add.image(this.ox + x, y, GLOW).setDisplaySize(size, size).setTint(color).setAlpha(alpha).setBlendMode(Phaser.BlendModes.ADD).setDepth(390));
  }

  private build(p: Prop, floor: Gfx, wall: Gfx): void {
    switch (p.t) {
      case 'torch': {
        const big = p.big === true;
        this.torches.push({ x: p.x, big, glow: this.glow(p.x, big ? 30 : 26, big ? 140 : 84, this.plan.light, 0.32), phase: p.x * 0.37 });
        break;
      }
      case 'banner': drawBanner(wall, p.x); break;
      case 'awning': drawAwning(wall, p); this.ambient.push({ glow: this.glow(p.x + p.w / 2, 40, 150, this.plan.light, 0.2), alpha: 0.2, phase: 1 }); break;
      case 'rug':
        drawRug(floor, p);
        if (p.style === 'treasure') this.ambient.push({ glow: this.glow(p.x + p.w / 2, p.y + p.h / 2, 150, this.plan.light, 0.18), alpha: 0.18, phase: 2 });
        if (p.style === 'boss' && this.ambient.length === 0) this.ambient.push({ glow: this.glow(ROOM_W / 2, ROOM_H / 2, 170, this.plan.light, 0.12), alpha: 0.12, phase: 3 });
        break;
      case 'ring':
        drawRing(floor, p);
        if (p.star) this.ambient.push({ glow: this.glow(p.x, p.y, 130, this.plan.light, 0.26), alpha: 0.26, phase: 0 });
        break;
      case 'decal': drawDecal(floor, p); break;
      case 'counter': {
        const g = this.gfx(153);
        drawCounter(g, p);
        break;
      }
      case 'altar':
        this.add(this.scene.add.image(this.ox + p.x, p.y + 8, TEX.atlas, 'altar').setOrigin(0.5, 1).setScale(artScale()).setDepth(100 + p.y - 9));
        break;
      case 'candle': {
        const g = this.add(this.scene.add.graphics().setPosition(this.ox, 0).setDepth(100 + p.y));
        this.candles.push({ g, glow: this.glow(p.x, p.y - 4, 26, this.plan.light, 0.3), phase: p.x * 0.9 + p.y, x: p.x, y: p.y });
        break;
      }
      case 'keeper':
        this.folk.push(this.makeFolk('keeper', p.x, p.y, 'goblin_run_anim_f0', 150, KEEPER_IDLE, 26, KEEPER_BROKE, KEEPER_THANKS));
        break;
      case 'imp':
        this.folk.push(this.makeFolk('imp', p.x, p.y, 'imp_run_anim_f0', 250, IMP_IDLE, 30, IMP_NEAR, IMP_DONE));
        break;
    }
  }

  private makeFolk(kind: Folk['kind'], x: number, y: number, frame: string, depth: number, lines: readonly string[], near: number, nearLines: readonly string[], doneLines: readonly string[]): Folk {
    const sprite = this.add(this.scene.add.image(this.ox + x, y, TEX.atlas, frame).setOrigin(0.5, 1).setScale(artScale()).setDepth(depth));
    return { kind, sprite, x, y, nextAt: 0, lines, near, nearLines, doneLines, wasNear: false };
  }

  private say(f: Folk, lines: readonly string[], now: number): void {
    f.bubble?.destroy();
    const text = nextLine(lines, f.last, Math.random());
    f.last = text;
    f.bubble = new Bubble(this.scene, this.ui, (this.ox + f.x) * ZOOM, (f.y - (f.kind === 'imp' ? 22 : 16)) * ZOOM, text, f.kind === 'imp' ? 0xb02030 : PAL.gold);
    f.nextAt = now + 7500 + Math.random() * 4000;
  }

  update(time: number, v: DressView): void {
    // The flames are redrawn a dozen times a second, not every frame: a pixel flame needs no more, and
    // every redraw is a few hundred rectangles on a phone. The glows breathe every frame (it costs nothing).
    const frame = Math.floor(time / FLAME_MS);
    const redraw = frame !== this.flameFrame;
    this.flameFrame = frame;
    const fx = this.flames;
    if (redraw) {
      fx.clear();
      fx.setPosition(this.ox, 0);
    }
    for (const t of this.torches) {
      if (redraw) drawTorch(fx, this.plan.light, t.x, t.big, time, t.phase);
      t.glow.setAlpha((t.big ? 0.38 : 0.32) + 0.07 * Math.sin(time / 110 + t.phase) + 0.04 * Math.sin(time / 37 + t.phase * 2));
    }
    for (const c of this.candles) {
      const flick = Math.sin(time / 70 + c.phase) + Math.sin(time / 31 + c.phase * 3);
      if (redraw) {
        c.g.clear();
        c.g.setPosition(this.ox, 0);
        px(c.g, 0xf0e6c8, c.x - 1, c.y - 3, 2, 4);
        px(c.g, 0xb8ac8e, c.x - 1, c.y, 2, 1);
        flame(c.g, this.plan.light, c.x, c.y - 3, 2, 2 + (flick > 0.6 ? 1 : 0));
      }
      c.glow.setAlpha(0.28 + 0.07 * flick);
    }
    for (const a of this.ambient) a.glow.setAlpha(a.alpha + 0.05 * Math.sin(time / 600 + a.phase));
    this.talk(time, v);
  }

  private talk(time: number, v: DressView): void {
    const taken = this.lastOffers >= 0 && v.offers.length < this.lastOffers;
    this.lastOffers = v.offers.length;
    for (const f of this.folk) {
      f.sprite.setFlipX(v.px < f.x);
      f.sprite.setY(f.y + (f.kind === 'imp' ? Math.sin(time / 330) * 2.5 - 2 : Math.sin(time / 520) * 0.6));
      const near = Math.hypot(v.px - f.x, v.py - f.y) < f.near + 22;
      if (taken) { this.say(f, f.doneLines, time); continue; }
      if (f.kind === 'keeper') {
        // The keeper notices a customer who cannot pay.
        const broke = v.offers.some((o) => o.price !== undefined && o.pay !== 'heart' && o.price > v.coins && Math.hypot(v.px - o.x, v.py - o.y) < 24);
        if (broke && time > f.nextAt - 4500) { this.say(f, f.nearLines, time); continue; }
      } else if (near && !f.wasNear) {
        this.say(f, f.nearLines, time);
      }
      f.wasNear = near;
      if (time >= f.nextAt) {
        // The first line comes a moment after the player walks in.
        if (f.nextAt === 0) f.nextAt = time + 1200;
        else this.say(f, f.lines, time);
      }
    }
  }

  destroy(): void {
    for (const f of this.folk) f.bubble?.destroy();
    for (const obj of this.objects) obj.destroy();
    this.objects = [];
  }
}

/** The stone a pickup on offer stands on: a glow over it, sparks rising, and for a choice a shaft of light from the ceiling. */
export class Plinth {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private glow: Phaser.GameObjects.Image;
  private sparks: Gfx;

  constructor(scene: Phaser.Scene, private world: Phaser.GameObjects.Layer, private ox: number, private x: number, private y: number, o: { gold: boolean; shaft: boolean }) {
    makeLightTextures(scene);
    const stone = this.make(scene.add.graphics().setPosition(ox, 0).setDepth(100 + y - 0.5));
    px(stone, 0x000000, x - 10, y + 13, 20, 1, 0.35);
    px(stone, 0x4c4c5c, x - 9, y + 11, 18, 2);
    px(stone, 0x6e6e80, x - 8, y + 7, 16, 4);
    px(stone, 0xa0a0b0, x - 9, y + 4, 18, 3);
    px(stone, o.gold ? 0xd4a72c : 0xc8c8d8, x - 9, y + 4, 18, 1);
    if (o.shaft) {
      const shaft = this.make(scene.add.graphics().setPosition(ox, 0).setDepth(389).setBlendMode(Phaser.BlendModes.ADD));
      const top = 16, bottom = y + 4, steps = 8;
      for (let i = 0; i < steps; i++) {
        const y0 = top + ((bottom - top) * i) / steps;
        const alpha = 0.012 + 0.03 * (i / steps);
        shaft.fillStyle(0xffe9a0, alpha).fillRect(x - 10, y0, 20, (bottom - top) / steps + 1);
        shaft.fillStyle(0xffe9a0, alpha).fillRect(x - 6, y0, 12, (bottom - top) / steps + 1);
        shaft.fillStyle(0xffe9a0, alpha).fillRect(x - 2, y0, 4, (bottom - top) / steps + 1);
      }
    }
    this.glow = this.make(scene.add.image(ox + x, y - 2, GLOW).setDisplaySize(52, 52).setTint(o.gold ? 0xffe08a : 0xdfe8ff).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD).setDepth(390));
    this.sparks = this.make(scene.add.graphics().setPosition(ox, 0).setDepth(391).setBlendMode(Phaser.BlendModes.ADD));
  }

  private make<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.world.add(obj);
    this.objects.push(obj);
    return obj;
  }

  update(time: number): void {
    this.glow.setAlpha(0.3 + 0.1 * Math.sin(time / 420));
    const g = this.sparks;
    g.clear();
    g.setPosition(this.ox, 0);
    for (let i = 0; i < 6; i++) {
      const t = (time / 1700 + i / 6) % 1;
      px(g, 0xfff0b0, this.x + Math.sin(i * 2.4) * 9, this.y + 2 - t * 22, 1, 1, Math.sin(t * Math.PI) * 0.9);
    }
  }

  destroy(): void {
    for (const obj of this.objects) obj.destroy();
    this.objects = [];
  }
}
