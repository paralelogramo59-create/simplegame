import Phaser from 'phaser';
import { FAMILIES, ITEMS, type ItemId } from '@simplegame/shared';
import { COIN_FRAME, FRAME } from '../frames';
import { TEX } from '../scenes/BootScene';
import { VIEW_W, italicText, uiText } from '../view';
import { PAL, chip, css, panel, shade } from './skin';

const CARD_W = 280;
const EDGE = 10;

export interface CardOptions {
  /** What it costs: coins, or a heart container on the sacrifice altar. Nothing for a free choice. */
  price?: { amount: number; pay: 'coin' | 'heart' };
  /** Combinations taking it would bring alive, for a hint chip (never says which). */
  combos?: { good: number; bad: number };
  /** Place the card above the anchor (when the player stands below the plinth so it never covers them). */
  above?: boolean;
}

/**
 * The card next to an item on offer: its name and joke, a family colour, and (in the shop) its price.
 * It says nothing about what the item does: that is for the Mochila, after taking it.
 * `x` is the middle and `y` the anchor edge, in UI pixels.
 */
export function itemCard(scene: Phaser.Scene, id: ItemId, x: number, y: number, o: CardOptions = {}): Phaser.GameObjects.Container {
  const def = ITEMS[id], fam = FAMILIES[def.fam];
  const name = scene.add.text(0, 0, def.name, uiText(23, def.rare ? css(PAL.goldHi) : PAL.text));
  const inner = CARD_W - 34;
  if (name.width > inner) name.setScale(inner / name.width);
  const quip = scene.add.text(0, 0, def.quip, italicText(16, PAL.soft)).setWordWrapWidth(inner);
  const h = 16 + name.displayHeight + 5 + quip.height + 16;
  const left = -CARD_W / 2;
  const cx = Math.max(CARD_W / 2 + EDGE, Math.min(VIEW_W - CARD_W / 2 - EDGE, x));
  const cy = o.above ? Math.max(76, y - h - 22) : y;
  const c = scene.add.container(cx, cy);
  const g = scene.add.graphics();
  panel(g, left, 0, CARD_W, h, {
    accent: def.rare ? PAL.gold : fam.color,
    edge: def.rare ? PAL.gold : PAL.brass,
    alpha: 0.94,
  });
  name.setPosition(left + 20, 14);
  quip.setPosition(left + 20, 14 + name.displayHeight + 5);
  c.add([g, name, quip]);
  const tag = chip(scene, 0, -13, fam.name.toUpperCase(), fam.color, PAL.text, 12);
  tag.obj.x = left + 16;
  c.add(tag.obj);
  if (o.combos && (o.combos.good > 0 || o.combos.bad > 0)) {
    const good = o.combos.good > 0;
    const hint = chip(scene, 0, -13, good ? 'COMBINA' : 'TRETA', good ? PAL.good : PAL.bad, good ? css(PAL.ink) : PAL.text, 12);
    hint.obj.x = CARD_W / 2 - 12 - hint.w;
    c.add(hint.obj);
  }
  if (o.price) c.add(priceTag(scene, o.price, 0, h - 10));
  c.setAlpha(0).setScale(0.92);
  scene.tweens.add({ targets: c, alpha: 1, scale: 1, duration: 130, ease: 'Cubic.Out' });
  return c;
}

/** A price tag centred on `x` with its top at `y`: a coin and a number, or a heart for a sacrifice. */
export function priceTag(scene: Phaser.Scene, price: NonNullable<CardOptions['price']>, x: number, y: number): Phaser.GameObjects.Container {
  const heart = price.pay === 'heart';
  const label = heart ? '1 coração' : String(price.amount);
  const t = scene.add.text(0, 0, label, uiText(21, heart ? '#ffd4d4' : css(PAL.coin)));
  const icon = scene.add.image(0, 0, TEX.atlas, heart ? FRAME.heartFull : COIN_FRAME).setScale(heart ? 0.5 : 0.78);
  const w = Math.ceil(t.width) + 52, hh = 36;
  const g = scene.add.graphics();
  panel(g, 0, 0, w, hh, {
    fill: heart ? shade(PAL.hurt, 0.42) : shade(PAL.gold, 0.32),
    edge: heart ? PAL.hurt : PAL.brass,
    shadow: false,
  });
  icon.setPosition(20, hh / 2);
  t.setPosition(38, hh / 2 - t.height / 2);
  return scene.add.container(x - w / 2, y, [g, icon, t]);
}
