import Phaser from 'phaser';
import { FAMILIES, FAMILY_IDS, FAMILY_TRIO, ITEMS, SYNERGY_BY_ID, familyCounts, type FamilyId, type ItemId } from '@simplegame/shared';
import { onTap } from '../press';
import { BLEED, VIEW_H, VIEW_W, uiText } from '../view';
import { PAL, chip, css, hitZone, iconPlate, panel, shade } from './skin';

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
const COMBO_W = 468;
const COMBO_H = 100;

const italic = (size: number, color: string) => ({ ...uiText(size, color), fontStyle: 'italic', strokeThickness: 3 });
const plain = (size: number, color: string) => ({ ...uiText(size, color), strokeThickness: 3 });

interface Entry { tag: string; color: number; tagColor: string; name: string; text: string }

/**
 * The pack screen: every item picked up, with what it really does (the pickup card only joked), the
 * combinations alive in this build and how far each family set has got. Opening it pauses the floor.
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
    this.draw();
    this.onChange(true);
  }

  close(): void {
    this.root?.destroy();
    this.root = undefined;
    this.onChange(false);
  }

  private draw(): void {
    this.root?.destroy();
    const s = this.scene;
    const root = s.add.container(0, 0).setDepth(100);
    this.root = root;
    this.layer.add(root);
    const dim = s.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W + BLEED * 2, VIEW_H + BLEED * 2, 0x000000, 0.74).setInteractive();
    const g = s.add.graphics();
    panel(g, MARGIN, 20, VIEW_W - MARGIN * 2, VIEW_H - 40, { alpha: 0.98 });
    root.add([dim, g]);
    root.add(s.add.text(52, 30, 'Mochila', uiText(38)));
    this.button(root, 252, 32, 150, 52, 'Itens', this.tab === 'itens', () => { this.tab = 'itens'; this.draw(); });
    this.button(root, 414, 32, 200, 52, `Combos ${this.entries().length}`, this.tab === 'combos', () => { this.tab = 'combos'; this.page = 0; this.draw(); });
    this.closeButton(root);
    if (this.tab === 'itens') this.drawItems(root);
    else this.drawCombos(root);
  }

  private button(root: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number, label: string, on: boolean, press: () => void): void {
    const g = this.scene.add.graphics();
    panel(g, x, y, w, h, { fill: on ? shade(PAL.gold, 0.5) : PAL.plateLo, edge: on ? PAL.gold : PAL.ink, shadow: false });
    const t = this.scene.add.text(x + w / 2, y + h / 2 + 1, label, uiText(24, on ? css(PAL.goldHi) : PAL.soft)).setOrigin(0.5);
    const z = hitZone(this.scene, x + w / 2, y + h / 2, w, h);
    onTap(z, press);
    root.add([g, t, z]);
  }

  private closeButton(root: Phaser.GameObjects.Container): void {
    const w = 72, h = 52, x = VIEW_W - MARGIN - 28 - w, y = 32;
    const g = this.scene.add.graphics();
    panel(g, x, y, w, h, { fill: shade(PAL.hurt, 0.55), shadow: false });
    g.lineStyle(6, 0xffffff, 1).lineBetween(x + 24, y + 14, x + w - 24, y + h - 14).lineBetween(x + w - 24, y + 14, x + 24, y + h - 14);
    const z = hitZone(this.scene, x + w / 2, y + h / 2, w, h);
    onTap(z, () => this.close());
    root.add([g, z]);
  }

  // ---- Itens ----

  private drawItems(root: Phaser.GameObjects.Container): void {
    const s = this.scene;
    if (this.items.length === 0) {
      root.add(s.add.text(VIEW_W / 2, VIEW_H / 2, 'A mochila está vazia.\nPegue um item para ela fazer sentido.', { ...plain(28, PAL.dim), align: 'center' }).setOrigin(0.5));
      return;
    }
    const shown = this.items.slice(0, MAX_ITEMS);
    shown.forEach((id, i) => {
      const cx = GRID_X + (i % COLS) * CELL + 36, cy = GRID_Y + Math.floor(i / COLS) * CELL + 36;
      root.add(iconPlate(s, id, cx, cy, 72));
      if (i === this.picked) {
        const sel = s.add.graphics();
        sel.lineStyle(4, PAL.goldHi, 1).strokeRect(cx - 40, cy - 40, 80, 80);
        root.add(sel);
      }
      const z = hitZone(s, cx, cy, 76, 76);
      onTap(z, () => { this.picked = i; this.draw(); });
      root.add(z);
    });
    if (this.items.length > MAX_ITEMS) root.add(s.add.text(GRID_X, GRID_Y + 4 * CELL, `+${this.items.length - MAX_ITEMS} itens`, plain(18, PAL.dim)));
    this.drawFamilies(root);
    this.drawDetail(root, this.items[Math.min(this.picked, this.items.length - 1)]);
  }

  /** How many of each family are held, and which sets are complete. */
  private drawFamilies(root: Phaser.GameObjects.Container): void {
    const counts = familyCounts(this.items.map((id) => ITEMS[id].fam));
    let x = GRID_X, y = GRID_Y + 4 * CELL + 14;
    root.add(this.scene.add.text(GRID_X, y - 2, `${FAMILY_TRIO} do mesmo tipo dão um bônus`, plain(17, PAL.dim)));
    y += 26;
    for (const fam of FAMILY_IDS) {
      const n = counts[fam] ?? 0;
      if (n === 0) continue;
      const done = n >= FAMILY_TRIO;
      const c = chip(this.scene, 0, 0, `${FAMILIES[fam].name} ${Math.min(n, FAMILY_TRIO)}/${FAMILY_TRIO}`, done ? FAMILIES[fam].color : shade(FAMILIES[fam].color, 0.45), done ? PAL.text : PAL.soft, 15);
      if (x + c.w > GRID_X + COLS * CELL) { x = GRID_X; y += c.h + 6; }
      c.obj.setPosition(x, y);
      root.add(c.obj);
      x += c.w + 8;
    }
  }

  private drawDetail(root: Phaser.GameObjects.Container, id: ItemId): void {
    const s = this.scene, def = ITEMS[id], fam = FAMILIES[def.fam];
    const w = VIEW_W - MARGIN - 28 - DETAIL_X, top = GRID_Y - 4, h = VIEW_H - 20 - 16 - top;
    const g = s.add.graphics();
    panel(g, DETAIL_X, top, w, h, { fill: PAL.plateLo, accent: def.rare ? PAL.gold : fam.color, shadow: false });
    root.add(g);
    root.add(iconPlate(s, id, DETAIL_X + 28 + 52, top + 28 + 52, 104));
    const tx = DETAIL_X + 28 + 104 + 18, tw = w - (tx - DETAIL_X) - 18;
    const name = s.add.text(tx, top + 22, def.name, uiText(30, def.rare ? css(PAL.goldHi) : PAL.text)).setWordWrapWidth(tw);
    root.add(name);
    let cx = tx;
    const cy = top + 28 + Math.max(name.height, 38) + 6;
    const add = (label: string, color: number, textColor: string = PAL.text) => {
      const c = chip(s, cx, cy, label, color, textColor, 14);
      cx += c.w + 6;
      root.add(c.obj);
    };
    add(fam.name.toUpperCase(), fam.color);
    if (def.rare) add('RARO', PAL.gold, css(PAL.ink));
    if (!def.duel) add('SÓ NO ANDAR', 0x5a4a6a, PAL.soft);
    root.add(s.add.text(DETAIL_X + 24, top + 150, def.quip, italic(21, PAL.soft)).setWordWrapWidth(w - 48));
    const line = s.add.graphics();
    line.fillStyle(PAL.plateHi, 1).fillRect(DETAIL_X + 24, top + 214, w - 48, 3);
    root.add(line);
    root.add(s.add.text(DETAIL_X + 24, top + 228, 'O QUE FAZ', plain(15, PAL.dim)));
    const body = s.add.text(DETAIL_X + 24, top + 252, def.text, plain(21, PAL.text)).setWordWrapWidth(w - 48);
    const room = h - 252 - 18;
    if (body.height > room) body.setScale(room / body.height);
    root.add(body);
    if (!def.duel) root.add(s.add.text(DETAIL_X + 24, top + h - 40, 'No duelo este item não muda nada.', plain(16, PAL.dim)));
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
      root.add(s.add.text(VIEW_W / 2, VIEW_H / 2, 'Nenhuma combinação ainda.\nItens que se completam acendem aqui.', { ...plain(28, PAL.dim), align: 'center' }).setOrigin(0.5));
      return;
    }
    const per = COMBO_COLS * COMBO_ROWS, pages = Math.ceil(all.length / per);
    this.page = Math.min(this.page, pages - 1);
    all.slice(this.page * per, this.page * per + per).forEach((e, i) => {
      const x = GRID_X + (i % COMBO_COLS) * (COMBO_W + 12), y = GRID_Y - 4 + Math.floor(i / COMBO_COLS) * (COMBO_H + 8);
      const g = s.add.graphics();
      panel(g, x, y, COMBO_W, COMBO_H, { fill: PAL.plateLo, edge: shade(e.color, 0.6), shadow: false });
      g.fillStyle(e.color, 1).fillRect(x + 8, y + 8, 92, COMBO_H - 16);
      root.add(g);
      root.add(s.add.text(x + 8 + 46, y + COMBO_H / 2, e.tag, { ...uiText(20, e.tagColor), strokeThickness: 0 }).setOrigin(0.5));
      const name = s.add.text(x + 114, y + 8, e.name, uiText(22));
      if (name.width > COMBO_W - 114 - 12) name.setScale((COMBO_W - 114 - 12) / name.width);
      const body = s.add.text(x + 114, y + 38, e.text, plain(16, PAL.soft)).setWordWrapWidth(COMBO_W - 114 - 12);
      if (body.height > COMBO_H - 38 - 6) body.setScale((COMBO_H - 38 - 6) / body.height);
      root.add([name, body]);
    });
    if (pages > 1) this.pager(root, pages);
  }

  private pager(root: Phaser.GameObjects.Container, pages: number): void {
    const s = this.scene, y = VIEW_H - 20 - 16 - 36;
    const arrow = (x: number, dir: -1 | 1) => {
      const g = s.add.graphics();
      g.fillStyle(PAL.goldHi, 1).fillTriangle(x + dir * 12, y + 18, x - dir * 10, y + 4, x - dir * 10, y + 32);
      const z = hitZone(s, x, y + 18, 64, 48);
      onTap(z, () => { this.page = (this.page + dir + pages) % pages; this.draw(); });
      root.add([g, z]);
    };
    arrow(VIEW_W / 2 - 90, -1);
    arrow(VIEW_W / 2 + 90, 1);
    root.add(s.add.text(VIEW_W / 2, y + 18, `${this.page + 1} / ${pages}`, plain(22, PAL.soft)).setOrigin(0.5));
  }
}
