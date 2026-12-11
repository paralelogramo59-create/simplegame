import Phaser from 'phaser';
import { ITEMS, type ItemId } from '@simplegame/shared';
import { BLEED, VIEW_H, VIEW_W, bodyText, uiText } from '../view';
import { PAL, chip, css, divider, iconPlate, panel, popInModal } from './skin';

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
  /** Accent colour for the frame & title (defaults to gold). */
  accent?: number;
  /** Top of the card, in UI pixels. */
  top?: number;
}

/**
 * The end-of-run card: a dimmed screen, an ornate framed title, the items of each side as icons
 * and whatever the run earned. Everything in `container` is depth 91; `bottom` is where the card ends.
 */
export function resultCard(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, o: ResultOptions): { container: Phaser.GameObjects.Container; bottom: number } {
  const top = o.top ?? 24;
  const accent = o.accent ?? PAL.gold;
  const parts: Phaser.GameObjects.GameObject[] = [];
  const dim = scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W + BLEED * 2, VIEW_H + BLEED * 2, PAL.ink, 0.72);
  const g = scene.add.graphics();
  parts.push(dim, g);
  const left = (VIEW_W - CARD_W) / 2;
  let y = top + 18;
  parts.push(scene.add.text(VIEW_W / 2, y, o.title, uiText(56, accent === PAL.hurt ? '#ff9f96' : css(PAL.goldHi))).setOrigin(0.5, 0));
  y += 72;
  const divY = y;
  y += 14;
  for (const line of o.lines ?? []) {
    parts.push(scene.add.text(VIEW_W / 2, y, line, bodyText(21, PAL.soft)).setOrigin(0.5, 0).setWordWrapWidth(CARD_W - 64).setAlign('center'));
    y += 32;
  }
  for (const row of o.rows ?? []) {
    y += 10;
    parts.push(scene.add.text(left + 34, y + PLATE / 2, row.label, uiText(21, css(PAL.goldHi))).setOrigin(0, 0.5));
    const ids = row.items.filter((id): id is ItemId => id in ITEMS);
    const shown = ids.slice(0, MAX_PLATES);
    let x = left + 190 + PLATE / 2;
    if (shown.length === 0) parts.push(scene.add.text(left + 190, y + PLATE / 2, 'Sem itens', bodyText(18, PAL.dim)).setOrigin(0, 0.5));
    for (const id of shown) {
      parts.push(iconPlate(scene, id, x, y + PLATE / 2, PLATE));
      x += PLATE + GAP;
    }
    if (ids.length > shown.length) parts.push(scene.add.text(x - PLATE / 2 + 6, y + PLATE / 2, `+${ids.length - shown.length}`, uiText(20, PAL.soft)).setOrigin(0, 0.5));
    y += PLATE + 6;
  }
  if (o.chips?.length) {
    y += 14;
    let x = left + 34;
    for (const label of o.chips) {
      const c = chip(scene, x, y, label, PAL.gold, css(PAL.ink), 15);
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
  const bottom = y + 22;
  panel(g, left, top, CARD_W, bottom - top, { edge: accent, ornate: true, alpha: 0.96 });
  divider(g, left + 60, divY, CARD_W - 120, accent, 0.85);
  const container = scene.add.container(0, 0, parts).setDepth(91);
  layer.add(container);
  popInModal(scene, container);
  return { container, bottom };
}
