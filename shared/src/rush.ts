import { ROOM_H, ROOM_W } from './constants';
import { floorItemPool } from './items';
import { PHASE_BOSSES, type Phase } from './phase';
import type { Dir, EnemyKind, FloorLayout, RoomSpec } from './types';

/** The six bosses of a boss rush, in phase order: the Porão's two, the Esgoto's two, the Fornalha's two. */
export const RUSH_BOSSES: readonly EnemyKind[] = [...PHASE_BOSSES[1], ...PHASE_BOSSES[2], ...PHASE_BOSSES[3]];

/**
 * A boss rush as a floor: room 0 is the item room (the start: one of two items), rooms 1 to 6
 * are the bosses, each in the look of its phase. Only the item room has a door (into room
 * 1); after a boss, a ladder leads on to the next room. The six item choices come from
 * the floor's seeded pool, two at a time after the first.
 */
export function rushLayout(seed: number): FloorLayout {
  const door: Partial<Record<Dir, number>> = { right: 1 };
  const rooms: RoomSpec[] = [{ id: 0, gx: 0, gy: 0, kind: 'item', depth: 0, doors: door, spawns: [], blocks: [] }];
  RUSH_BOSSES.forEach((kind, i) => {
    rooms.push({
      id: i + 1, gx: i + 1, gy: 0, kind: 'rush', depth: i + 1, doors: {}, blocks: [],
      phase: (Math.floor(i / 2) + 1) as Phase,
      spawns: [{ kind, x: ROOM_W / 2 + 40, y: ROOM_H / 2 }],
    });
  });
  return { seed, rooms, startId: 0, bossId: rooms.length - 1, itemRoomId: 0, challengeId: -1, phase: 1, rush: true, items: floorItemPool(seed) };
}
