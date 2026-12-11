import Phaser from 'phaser';
import { FAMILIES, FAMILY_IDS, FAMILY_TRIO, ITEMS, SYNERGY_BY_ID, familyCounts, type FamilyId, type ItemId } from '@simplegame/shared';
import { onTap } from '../press';
import { play } from '../sfx';
import { BLEED, VIEW_H, VIEW_W, bodyText, italicText, uiText } from '../view';
import { PAL, chip, css, divider, hitZone, iconPlate, panel, popInModal, shade } from './skin';

type Tab = 'itens' | 'combos';

const MARGIN = 24;
const COLS = 6;
const CELL = 80;
const GRID_X = 52;
const GRID_Y = 112;
const MAX_ITEMS = 24;
const DETAIL_X = 556;
const COMBO_COLS = 2;
const COMBO_ROWS = 4;
const COMBO_W = 456;
const COMBO_H = 98;

interface Entry { tag: string; color: number; tagColor: string; name: string; text: string }

/**
 * The pack screen: every item picked up, with what it really does (the pickup card only joked), the
 * combinations alive in this build and visual progress toward each family set. Opening it pauses the floor.
 */
export class Mochila {
  private root?: Phaser.GameObjects.Container;
  private tab: Tab = 'itens';
  private picked = 0;
  private page = 0;
  private items: ItemId[] = [];
  private syn: string[] = [];
  private sets: FamilyId[] = [];

  constructor(private scene: Phaser.Scene, private layer: Phaser.GameObjects.Layer, private onChange: (open: boolean) => void) {}

  get isOpen(): boolean {
    return this.root !== undefined;
  }

  open(items: ItemId[], syn: string[], sets: FamilyId[]): void {
    this.items = items;
    this.syn = syn;
    this.sets = sets;
    this.tab = 'itens';
    this.picked = Math.max(0, items.length - 1);
    this.page = 0;
    this.draw(true);
    this.onChange(true);
  }

  close(): void {
    this.root?.destroy();
    this.root = undefined;
    this.onChange(false);
  }

  private draw(animate = false): void {
    this.root?.destroy();
    const s = this.scene;
    const root = s.add.container(0, 0).setDepth(100);
    this.root = root;
    this.layer.add(root);
    const dim = s.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W + BLEED * 2, VIEW_H + BLEED * 2, PAL.ink, 0.78).setInteractive();
    const g = s.add.graphics();
    panel(g, MARGIN, 18, VIEW_W - MARGIN * 2, VIEW_H - 36, { edge: PAL.brass, ornate: true, alpha: 0.98 });
    g.fillStyle(PAL.brass, 0.35).fillRect(MARGIN + 22, 94, VIEW_W - MARGIN * 2 - 44, 2);
    root.add([dim, g]);
    root.add(s.add.text(52, 32, 'Mochila', uiText(38, css(PAL.goldHi))));
    this.tabButton(root, 244, 30, 158, 50, `Itens (${this.items.length})`, this.tab === 'itens', () => { this.tab = 'itens'; this.draw(); });
    this.tabButton(root, 412, 30, 192, 50, `Combos (${this.entries().length})`, this.tab === 'combos', () => { this.tab = 'combos'; this.page = 0; this.draw(); });
    this.closeButton(root);
    if (this.tab === 'itens') this.drawItems(root);
    else this.drawCombos(root);
    if (animate) popInModal(s, root);
  }

  private tabButton(root: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number, label: string, on: boolean, press: () => void): void {
    const g = this.scene.add.graphics();
    const t = this.scene.add.text(x + w / 2, y + h / 2, label, uiText(22, on ? css(PAL.goldHi) : PAL.soft)).setOrigin(0.5);
    const paint = (hover: boolean) => {
      g.clear();
      const fill = on ? PAL.primary : hover ? shade(PAL.plate, 1.2) : PAL.plateLo;
      const edge = on ? PAL.gold : hover ? PAL.brass : PAL.ink;
      panel(g, x, y, w, h, { fill, edge, shadow: false });
      t.setColor(on || hover ? css(PAL.goldHi) : PAL.soft);
    };
    paint(false);
    const z = hitZone(this.scene, x + w / 2, y + h / 2, w, h);
    z.on('pointerover', () => paint(true));
    z.on('pointerout', () => paint(false));
    onTap(z, () => { play('click'); press(); });
    root.add([g, t, z]);
  }

  private closeButton(root: Phaser.GameObjects.Container): void {
    const w = 64, h = 50, x = VIEW_W - MARGIN - 24 - w, y = 30;
    const g = this.scene.add.graphics();
    const paint = (hover: boolean) => {
      g.clear();
      panel(g, x, y, w, h, { fill: hover ? shade(PAL.hurt, 0.72) : PAL.danger, edge: hover ? PAL.goldHi : PAL.ink, shadow: false });
      g.lineStyle(5, 0xfff6e6, 1)
        .lineBetween(x + 21, y + 14, x + w - 21, y + h - 14)
        .lineBetween(x + w - 21, y + 14, x + 21, y + h - 14);
    };
    paint(false);
    const hint = this.scene.add.text(x - 14, y + h / 2, '[ESC]', bodyText(15, PAL.dim)).setOrigin(1, 0.5);
    const z = hitZone(this.scene, x + w / 2, y + h / 2, w, h);
    z.on('pointerover', () => paint(true));
    z.on('pointerout', () => paint(false));
    onTap(z, () => { play('click'); this.close(); });
    root.add([g, hint, z]);
  }

  // ---- Itens ----

  private drawItems(root: Phaser.GameObjects.Container): void {
    const s = this.scene;
    if (this.items.length === 0) {
      root.add(s.add.text(VIEW_W / 2, VIEW_H / 2 + 12, 'Mochila vazia.\nPegue itens na masmorra para ver efeitos e combos.', { ...bodyText(24, PAL.dim), align: 'center' }).setOrigin(0.5));
      return;
    }
    const shown = this.items.slice(0, MAX_ITEMS);
    shown.forEach((id, i) => {
      const cx = GRID_X + (i % COLS) * CELL + 36, cy = GRID_Y + Math.floor(i / COLS) * CELL + 36;
      const plate = iconPlate(s, id, cx, cy, 72);
      root.add(plate);
      const sel = s.add.graphics();
      const paintSel = (active: boolean, hover: boolean) => {
        sel.clear();
        if (!active && !hover) return;
        const col = active ? PAL.goldHi : PAL.brass;
        sel.lineStyle(active ? 3.5 : 2, col, active ? 1 : 0.75).strokeRect(cx - 39, cy - 39, 78, 78);
        if (active) {
          // Corner bracket pips
          for (const [bx, by] of [[cx - 41, cy - 41], [cx + 35, cy - 41], [cx - 41, cy + 35], [cx + 35, cy + 35]]) {
            sel.fillStyle(PAL.goldHi, 1).fillRect(bx, by, 6, 6);
          }
        }
      };
      paintSel(i === this.picked, false);
      root.add(sel);
      const z = hitZone(s, cx, cy, 76, 76);
      z.on('pointerover', () => paintSel(i === this.picked, true));
      z.on('pointerout', () => paintSel(i === this.picked, false));
      onTap(z, () => { play('click'); this.picked = i; this.draw(); });
      root.add(z);
    });
    if (this.items.length > MAX_ITEMS) root.add(s.add.text(GRID_X, GRID_Y + 4 * CELL, `+${this.items.length - MAX_ITEMS} itens`, bodyText(17, PAL.dim)));
    this.drawFamilies(root);
    this.drawDetail(root, this.items[Math.min(this.picked, this.items.length - 1)]);
  }

  /** How many of each family are held, with crisp progress pips toward the 3-item set bonus. */
  private drawFamilies(root: Phaser.GameObjects.Container): void {
    const counts = familyCounts(this.items.map((id) => ITEMS[id].fam));
    let x = GRID_X, y = GRID_Y + 4 * CELL + 12;
    root.add(this.scene.add.text(GRID_X, y, `Junte ${FAMILY_TRIO} do mesmo tipo para ativar o bônus:`, bodyText(15, PAL.dim)));
    y += 24;
    for (const fam of FAMILY_IDS) {
      const n = counts[fam] ?? 0;
      if (n === 0) continue;
      const done = n >= FAMILY_TRIO;
      const capped = Math.min(n, FAMILY_TRIO);
      const pips = '●'.repeat(capped) + '○'.repeat(FAMILY_TRIO - capped);
      const c = chip(
        this.scene,
        0,
        0,
        `${FAMILIES[fam].name} ${pips}`,
        done ? FAMILIES[fam].color : shade(FAMILIES[fam].color, 0.42),
        done ? PAL.text : PAL.soft,
        14,
      );
      if (x + c.w > GRID_X + COLS * CELL + 8) { x = GRID_X; y += c.h + 6; }
      c.obj.setPosition(x, y);
      root.add(c.obj);
      x += c.w + 8;
    }
  }

  private drawDetail(root: Phaser.GameObjects.Container, id: ItemId): void {
    const s = this.scene, def = ITEMS[id], fam = FAMILIES[def.fam];
    const w = VIEW_W - MARGIN - 24 - DETAIL_X, top = GRID_Y - 4, h = VIEW_H - 18 - 18 - top;
    const g = s.add.graphics();
    panel(g, DETAIL_X, top, w, h, {
      fill: PAL.plateLo,
      edge: def.rare ? PAL.gold : PAL.brass,
      accent: def.rare ? PAL.gold : fam.color,
      shadow: false,
    });
    root.add(g);
    root.add(iconPlate(s, id, DETAIL_X + 26 + 50, top + 24 + 50, 100));
    const tx = DETAIL_X + 26 + 100 + 18, tw = w - (tx - DETAIL_X) - 18;
    const name = s.add.text(tx, top + 20, def.name, uiText(28, def.rare ? css(PAL.goldHi) : PAL.text)).setWordWrapWidth(tw);
    root.add(name);
    let cx = tx;
    const cy = top + 26 + Math.max(name.height, 34) + 6;
    const add = (label: string, color: number, textColor: string = PAL.text) => {
      const c = chip(s, cx, cy, label, color, textColor, 13);
      cx += c.w + 6;
      root.add(c.obj);
    };
    add(fam.name.toUpperCase(), fam.color);
    if (def.rare) add('RARO', PAL.gold, css(PAL.ink));
    if (!def.duel) add('SÓ NO ANDAR', 0x564668, PAL.soft);
    root.add(s.add.text(DETAIL_X + 24, top + 144, def.quip, italicText(19, PAL.soft)).setWordWrapWidth(w - 48));
    const line = s.add.graphics();
    divider(line, DETAIL_X + 24, top + 206, w - 48, def.rare ? PAL.gold : fam.color, 0.75);
    root.add(line);
    root.add(s.add.text(DETAIL_X + 24, top + 220, 'Efeito', uiText(17, css(PAL.goldHi))));
    const body = s.add.text(DETAIL_X + 24, top + 246, def.text, bodyText(19, PAL.text)).setWordWrapWidth(w - 48);
    const room = h - 246 - (def.duel ? 20 : 48);
    if (body.height > room) body.setScale(room / body.height);
    root.add(body);
    if (!def.duel) root.add(s.add.text(DETAIL_X + 24, top + h - 36, 'No duelo 1x1 este item fica inativo.', bodyText(15, PAL.dim)));
  }

  // ---- Combos ----

  /** The sets that are complete and the combinations alive, good ones first. */
  private entries(): Entry[] {
    const out: Entry[] = this.sets.map((f) => ({ tag: 'SET', color: FAMILIES[f].color, tagColor: PAL.text, name: FAMILIES[f].name, text: FAMILIES[f].text }));
    const syn = this.syn.map((id) => SYNERGY_BY_ID.get(id)).filter((x): x is NonNullable<typeof x> => x !== undefined);
    for (const good of [true, false]) {
      for (const x of syn.filter((y) => y.good === good)) {
        out.push({ tag: good ? 'COMBO' : 'TRETA', color: good ? PAL.good : PAL.bad, tagColor: good ? css(PAL.ink) : PAL.text, name: x.name, text: x.text });
      }
    }
    return out;
  }

  private drawCombos(root: Phaser.GameObjects.Container): void {
    const s = this.scene, all = this.entries();
    if (all.length === 0) {
      root.add(s.add.text(VIEW_W / 2, VIEW_H / 2 + 12, 'Nenhum combo ativo ainda.\nItens que combinam entre si aparecem aqui.', { ...bodyText(24, PAL.dim), align: 'center' }).setOrigin(0.5));
      return;
    }
    const per = COMBO_COLS * COMBO_ROWS, pages = Math.ceil(all.length / per);
    this.page = Math.min(this.page, pages - 1);
    all.slice(this.page * per, this.page * per + per).forEach((e, i) => {
      const x = GRID_X + (i % COMBO_COLS) * (COMBO_W + 12), y = GRID_Y - 4 + Math.floor(i / COMBO_COLS) * (COMBO_H + 8);
      const g = s.add.graphics();
      panel(g, x, y, COMBO_W, COMBO_H, { fill: PAL.plateLo, edge: shade(e.color, 0.72), shadow: false });
      g.fillStyle(e.color, 1).fillRect(x + 8, y + 8, 88, COMBO_H - 16);
      g.fillStyle(shade(e.color, 1.3), 0.7).fillRect(x + 8, y + 8, 88, 3);
      root.add(g);
      root.add(s.add.text(x + 8 + 44, y + COMBO_H / 2, e.tag, { ...uiText(19, e.tagColor), strokeThickness: 0, shadow: { offsetX: 0, offsetY: 0, color: '#000', blur: 0, stroke: false, fill: false } }).setOrigin(0.5));
      const name = s.add.text(x + 110, y + 8, e.name, uiText(21, PAL.text));
      if (name.width > COMBO_W - 110 - 12) name.setScale((COMBO_W - 110 - 12) / name.width);
      const body = s.add.text(x + 110, y + 36, e.text, bodyText(15, PAL.soft)).setWordWrapWidth(COMBO_W - 110 - 14);
      if (body.height > COMBO_H - 36 - 6) body.setScale((COMBO_H - 36 - 6) / body.height);
      root.add([name, body]);
    });
    if (pages > 1) this.pager(root, pages);
  }

  private pager(root: Phaser.GameObjects.Container, pages: number): void {
    const s = this.scene, y = VIEW_H - 20 - 16 - 36;
    const arrow = (x: number, dir: -1 | 1) => {
      const g = s.add.graphics();
      const paint = (hover: boolean) => {
        g.clear();
        g.fillStyle(hover ? PAL.goldHi : PAL.gold, 1).fillTriangle(x + dir * 13, y + 18, x - dir * 10, y + 4, x - dir * 10, y + 32);
      };
      paint(false);
      const z = hitZone(s, x, y + 18, 64, 48);
      z.on('pointerover', () => paint(true));
      z.on('pointerout', () => paint(false));
      onTap(z, () => { play('click'); this.page = (this.page + dir + pages) % pages; this.draw(); });
      root.add([g, z]);
    };
    arrow(VIEW_W / 2 - 90, -1);
    arrow(VIEW_W / 2 + 90, 1);
    root.add(s.add.text(VIEW_W / 2, y + 18, `${this.page + 1} / ${pages}`, uiText(22, PAL.soft)).setOrigin(0.5));
  }
}
