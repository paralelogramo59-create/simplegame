import type { FloorState, RoomKind } from '@simplegame/shared';

export interface MinimapCell {
  gx: number;
  gy: number;
  kind: RoomKind;
  current: boolean;
  visited: boolean;
}

/** Rooms the player has seen: every visited room plus the unvisited rooms next to one. */
export function minimapCells(f: FloorState): MinimapCell[] {
  const shown = new Set<number>();
  for (const room of f.layout.rooms) {
    if (!f.visited[room.id]) continue;
    shown.add(room.id);
    // A secret room stays off the map until it has been found.
    for (const id of Object.values(room.doors)) if (id !== f.layout.secretId || f.visited[id!]) shown.add(id!);
  }
  return [...shown].sort((a, b) => a - b).map((id) => {
    const room = f.layout.rooms[id];
    return { gx: room.gx, gy: room.gy, kind: room.kind, current: id === f.roomId, visited: f.visited[id] };
  });
}

/** The room corner (world px: right of x, above y) that the minimap is drawn over. */
const MINIMAP_CORNER = { x: 188, y: 50 };

/** The minimap fades while something that matters stands in the room corner under it. */
export function minimapAlpha(points: readonly { x: number; y: number }[]): number {
  return points.some((p) => p.x >= MINIMAP_CORNER.x && p.y <= MINIMAP_CORNER.y) ? 0.25 : 0.85;
}
