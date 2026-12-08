import Phaser from 'phaser';
import { ITEMS, type ItemId } from '@simplegame/shared';
import { BLEED, VIEW_H, VIEW_W, uiText } from '../view';
import { PAL, chip, css, iconPlate, panel } from './skin';

const CARD_W = 860;
const PLATE = 48;
const GAP = 6;
const MAX_PLATES = 11;

export interface ResultRow {
  /** Whose items these are ("Você", "Computador", a rival's name). */
  label: string;
  items: readonly string[];
}

export interface ResultOptions {
  title: string;
  /** Short lines under the title (the reason, the score). */
  lines?: string[];
  rows?: ResultRow[];
  /** Small gold chips under the rows (achievements). */
  chips?: string[];
  /** Top of the card, in UI pixels. */
  top?: number;
}

/**
 * The end-of-run card: a dimmed screen, a framed title, the items of each side as icons and whatever
 * the run earned. Everything in `container` is depth 91; `bottom` is where the card ends, for the buttons under it.
 */
export function resultCard(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, o: ResultOptions): { container: Phaser.GameObjects.Container; bottom: number } {
  const top = o.top ?? 24;
  const parts: Phaser.GameObjects.GameObject[] = [];
  const dim = scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W + BLEED * 2, VIEW_H + BLEED * 2, PAL.ink, 0.62);
  const g = scene.add.graphics();
  parts.push(dim, g);
  const left = (VIEW_W - CARD_W) / 2;
  let y = top + 18;
  parts.push(scene.add.text(VIEW_W / 2, y, o.title, uiText(60)).setOrigin(0.5, 0));
  y += 78;
  for (const line of o.lines ?? []) {
    parts.push(scene.add.text(VIEW_W / 2, y, line, { ...uiText(24, PAL.soft), strokeThickness: 3 }).setOrigin(0.5, 0).setWordWrapWidth(CARD_W - 60).setAlign('center'));
    y += 34;
  }
  for (const row of o.rows ?? []) {
    y += 8;
    parts.push(scene.add.text(left + 34, y + PLATE / 2, row.label, { ...uiText(22, css(PAL.goldHi)), strokeThickness: 3 }).setOrigin(0, 0.5));
    const ids = row.items.filter((id): id is ItemId => id in ITEMS);
    const shown = ids.slice(0, MAX_PLATES);
    let x = left + 190 + PLATE / 2;
    if (shown.length === 0) parts.push(scene.add.text(left + 190, y + PLATE / 2, 'Sem itens', { ...uiText(20, PAL.dim), strokeThickness: 3 }).setOrigin(0, 0.5));
    for (const id of shown) {
      parts.push(iconPlate(scene, id, x, y + PLATE / 2, PLATE));
      x += PLATE + GAP;
    }
    if (ids.length > shown.length) parts.push(scene.add.text(x - PLATE / 2 + 4, y + PLATE / 2, `+${ids.length - shown.length}`, uiText(22, PAL.soft)).setOrigin(0, 0.5));
    y += PLATE + 6;
  }
  if (o.chips?.length) {
    y += 14;
    let x = left + 34;
    for (const label of o.chips) {
      const c = chip(scene, x, y, label, PAL.gold, css(PAL.ink), 16);
      // A row that is full goes on to the next one.
      if (x > left + 34 && x + c.w > left + CARD_W - 34) {
        x = left + 34;
        y += c.h + 8;
        c.obj.setPosition(x, y);
      }
      parts.push(c.obj);
      x += c.w + 8;
    }
    y += 34;
  }
  const bottom = y + 20;
  panel(g, left, top, CARD_W, bottom - top, { alpha: 0.95 });
  const container = scene.add.container(0, 0, parts).setDepth(91);
  layer.add(container);
  return { container, bottom };
}
