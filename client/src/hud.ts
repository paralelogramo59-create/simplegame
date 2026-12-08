import { priceOf, type FloorState, type RoomKind, type Stats } from '@simplegame/shared';

/** The line under a result card's title: "1 item", "3 itens · 1 combinação", "7 itens · 4 combinações". */
export function itemsLine(items: number, combos: number): string {
  const held = `${items} ${items === 1 ? 'item' : 'itens'}`;
  return combos > 0 ? `${held} · ${combos} ${combos === 1 ? 'combinação' : 'combinações'}` : held;
}

/** What a pickup on offer really costs this player, as its tag shows it: coins are cheaper with a discount, hearts never are. */
export function priceShown(stats: Stats, pick: { price?: number; pay?: 'coin' | 'heart' }): { amount: number; pay: 'coin' | 'heart' } | undefined {
  if (pick.price === undefined) return undefined;
  return pick.pay === 'heart' ? { amount: pick.price, pay: 'heart' } : { amount: priceOf(stats, pick.price), pay: 'coin' };
}

/** The gap between two hearts in a row (world px), and the width a row of them may take before it runs into the score or the boss frame. */
export const HEART_STEP = 14;
const HEART_WIDTH = 12;
const HEART_ROW = 84;

/** The gap between hearts when a row holds `total` of them (red and blue): the usual one, closing up so a long row still fits. */
export function heartStep(total: number): number {
  const fit = total > 1 ? Math.floor((HEART_ROW - HEART_WIDTH) / (total - 1)) : HEART_STEP;
  return Math.max(6, Math.min(HEART_STEP, fit));
}

export interface MinimapCell {
  gx: number;
  gy: number;
  kind: RoomKind;
  current: boolean;
  visited: boolean;
}

/** Rooms the player has seen: every visited room plus the unvisited rooms next to one; the whole floor with a map item. */
export function minimapCells(f: FloorState): MinimapCell[] {
  const shown = new Set<number>();
  for (const room of f.layout.rooms) {
    if (f.stats.reveal > 0) shown.add(room.id);
    if (!f.visited[room.id]) continue;
    shown.add(room.id);
    for (const id of Object.values(room.doors)) shown.add(id!);
  }
  return [...shown].sort((a, b) => a - b).map((id) => {
    const room = f.layout.rooms[id];
    return { gx: room.gx, gy: room.gy, kind: room.kind, current: id === f.roomId, visited: f.visited[id] };
  });
}

/** A door between two rooms the minimap shows, drawn as a short link: from the cell at (gx, gy) to its right or lower neighbour. */
export interface MinimapLink {
  gx: number;
  gy: number;
  dir: 'right' | 'down';
}

export function minimapLinks(f: FloorState): MinimapLink[] {
  const shown = new Set(minimapCells(f).map((c) => `${c.gx},${c.gy}`));
  const out: MinimapLink[] = [];
  for (const room of f.layout.rooms) {
    if (!shown.has(`${room.gx},${room.gy}`)) continue;
    for (const [dir, id] of Object.entries(room.doors)) {
      if (id === undefined || (dir !== 'right' && dir !== 'down')) continue;
      const other = f.layout.rooms[id];
      if (shown.has(`${other.gx},${other.gy}`)) out.push({ gx: room.gx, gy: room.gy, dir });
    }
  }
  return out;
}

/** The room corner (world px: right of x, above y) that the minimap is drawn over. */
const MINIMAP_CORNER = { x: 188, y: 50 };

/** The minimap fades while something that matters stands in the room corner under it. */
export function minimapAlpha(points: readonly { x: number; y: number }[]): number {
  return points.some((p) => p.x >= MINIMAP_CORNER.x && p.y <= MINIMAP_CORNER.y) ? 0.25 : 0.85;
}
