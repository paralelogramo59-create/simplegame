import Phaser from 'phaser';
import { FAMILIES, ITEMS, type ItemId } from '@simplegame/shared';
import { COIN_FRAME, FRAME } from '../frames';
import { TEX } from '../scenes/BootScene';
import { VIEW_W, uiText } from '../view';
import { PAL, chip, css, panel, shade } from './skin';

const CARD_W = 272;
const EDGE = 8;

export interface CardOptions {
  /** What it costs: coins, or a heart container on the sacrifice altar. Nothing for a free choice. */
  price?: { amount: number; pay: 'coin' | 'heart' };
  /** Combinations taking it would bring alive, for a hint chip (never says which). */
  combos?: { good: number; bad: number };
}

/**
 * The card under an item on offer: its name and joke, a family colour, and (in the shop) its price.
 * It says nothing about what the item does: that is for the Mochila, after taking it.
 * `x` is the middle and `y` the top, in UI pixels.
 */
export function itemCard(scene: Phaser.Scene, id: ItemId, x: number, y: number, o: CardOptions = {}): Phaser.GameObjects.Container {
  const def = ITEMS[id], fam = FAMILIES[def.fam];
  const name = scene.add.text(0, 0, def.name, uiText(23, def.rare ? css(PAL.goldHi) : PAL.text));
  const inner = CARD_W - 28;
  if (name.width > inner) name.setScale(inner / name.width);
  const quip = scene.add.text(0, 0, def.quip, { ...uiText(17, PAL.soft), fontStyle: 'italic', strokeThickness: 3 }).setWordWrapWidth(inner);
  const h = 14 + name.displayHeight + 4 + quip.height + 14;
  const left = -CARD_W / 2;
  const cx = Math.max(CARD_W / 2 + EDGE, Math.min(VIEW_W - CARD_W / 2 - EDGE, x));
  const c = scene.add.container(cx, y);
  const g = scene.add.graphics();
  panel(g, left, 0, CARD_W, h, { accent: def.rare ? PAL.gold : fam.color, alpha: 0.92 });
  name.setPosition(left + 20, 12);
  quip.setPosition(left + 20, 12 + name.displayHeight + 4);
  c.add([g, name, quip]);
  const tag = chip(scene, 0, -12, fam.name.toUpperCase(), fam.color, PAL.text, 12);
  tag.obj.x = left + 16;
  c.add(tag.obj);
  if (o.combos && (o.combos.good > 0 || o.combos.bad > 0)) {
    const good = o.combos.good > 0;
    const hint = chip(scene, 0, -12, good ? 'COMBINA' : 'ESQUISITO', good ? PAL.good : PAL.bad, good ? css(PAL.ink) : PAL.text, 12);
    hint.obj.x = CARD_W / 2 - 12 - hint.w;
    c.add(hint.obj);
  }
  if (o.price) c.add(priceTag(scene, o.price, 0, h - 10));
  return c;
}

/** A price tag centred on `x` with its top at `y`: a coin and a number, or a heart for a sacrifice. */
export function priceTag(scene: Phaser.Scene, price: NonNullable<CardOptions['price']>, x: number, y: number): Phaser.GameObjects.Container {
  const heart = price.pay === 'heart';
  const label = heart ? 'um coração' : String(price.amount);
  const t = scene.add.text(0, 0, label, uiText(22, heart ? '#ffd0d0' : css(PAL.coin)));
  const icon = scene.add.image(0, 0, TEX.atlas, heart ? FRAME.heartFull : COIN_FRAME).setScale(heart ? 0.5 : 0.8);
  const w = Math.ceil(t.width) + 52, hh = 36;
  const g = scene.add.graphics();
  panel(g, 0, 0, w, hh, { fill: heart ? shade(PAL.hurt, 0.4) : shade(PAL.gold, 0.35), shadow: false });
  icon.setPosition(20, hh / 2);
  t.setPosition(38, hh / 2 - t.height / 2 + 1);
  return scene.add.container(x - w / 2, y, [g, icon, t]);
}
