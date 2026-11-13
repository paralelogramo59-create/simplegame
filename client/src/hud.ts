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
    for (const id of Object.values(room.doors)) shown.add(id!);
  }
  return [...shown].sort((a, b) => a - b).map((id) => {
    const room = f.layout.rooms[id];
    return { gx: room.gx, gy: room.gy, kind: room.kind, current: id === f.roomId, visited: f.visited[id] };
  });
}
