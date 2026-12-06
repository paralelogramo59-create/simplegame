import { ROOM_H, ROOM_W } from './constants';
import { floorItemPool } from './items';
import { createRng } from './rng';
import { PHASE_BOSSES, type Phase } from './phase';
import type { Dir, EnemyKind, FloorLayout, RoomSpec } from './types';

/** The six bosses of a boss rush's shuffled part: the Porão's two, the Esgoto's two, the Fornalha's two. */
export const RUSH_BOSSES: readonly EnemyKind[] = [...PHASE_BOSSES[1], ...PHASE_BOSSES[2], ...PHASE_BOSSES[3]];
/** The last boss of every rush: the hardest of all. */
export const RUSH_FINAL: EnemyKind = 'kingBoss';

/** The phase a boss belongs to (its room's look); the final boss lives in the Fornalha. */
export function bossPhase(kind: EnemyKind): Phase {
  return ([1, 2, 3] as const).find((p) => PHASE_BOSSES[p].includes(kind)) ?? 3;
}

/** The bosses of one rush in order: the six shuffled by the seed, then the final one. */
export function rushOrder(seed: number): EnemyKind[] {
  const rng = createRng(seed ^ 0x5bd1e995);
  const order = [...RUSH_BOSSES];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return [...order, RUSH_FINAL];
}

/**
 * A boss rush as a floor: room 0 is the item room (the start: one of two items), rooms 1 to 7
 * are the bosses (the six in the seed's order, each in the look of its phase, then the final
 * boss). Only the item room has a door (into room 1); after a boss, a ladder leads on to the
 * next room. The item choices come from the floor's seeded pool, two at a time after the first.
 */
export function rushLayout(seed: number): FloorLayout {
  const door: Partial<Record<Dir, number>> = { right: 1 };
  const rooms: RoomSpec[] = [{ id: 0, gx: 0, gy: 0, kind: 'item', depth: 0, doors: door, spawns: [], blocks: [] }];
  rushOrder(seed).forEach((kind, i) => {
    rooms.push({
      id: i + 1, gx: i + 1, gy: 0, kind: 'rush', depth: i + 1, doors: {}, blocks: [],
      phase: bossPhase(kind),
      spawns: [{ kind, x: ROOM_W / 2 + 40, y: ROOM_H / 2 }],
    });
  });
  return { seed, rooms, startId: 0, bossId: rooms.length - 1, itemRoomId: 0, challengeId: -1, phase: 1, rush: true, items: floorItemPool(seed) };
}
