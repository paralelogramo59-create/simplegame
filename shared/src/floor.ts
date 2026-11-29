import { BOSS_KINDS, DOOR_POINT, ENEMY, FLOOR_GRID, FLOOR_ROOMS, ROOM_H, ROOM_W, TILE } from './constants';
import { floorItemPool } from './items';
import { createRng } from './rng';
import type { Dir, EnemyKind, FloorLayout, RoomSpec } from './types';

export const DIRS: Dir[] = ['up', 'right', 'down', 'left'];
export const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const DELTA: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const DOOR_CLEARANCE = 40;
const SPAWN_SPACING = 24;
const BOSS_OFFSET = 32;
const MAX_ATTEMPTS = 1000;

/**
 * Builds a floor the way room-based roguelikes commonly do (after Boris the Brave's
 * write-up): grow rooms breadth-first from the centre with a coin flip per neighbour,
 * never letting a new room touch two others (so no loops), then put the boss on the
 * deepest dead end and the item room on another dead end. Retries until it fits.
 */
export function generateFloor(seed: number): FloorLayout {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const layout = tryLayout(seed, rng);
    if (layout) return layout;
  }
  throw new Error(`generateFloor: no layout after ${MAX_ATTEMPTS} attempts (seed ${seed})`);
}

function tryLayout(seed: number, rng: () => number): FloorLayout | null {
  const centre = Math.floor(FLOOR_GRID / 2);
  const rooms: RoomSpec[] = [];
  const at = new Map<number, RoomSpec>();
  const key = (gx: number, gy: number) => gy * FLOOR_GRID + gx;
  const add = (gx: number, gy: number, depth: number): RoomSpec => {
    const room: RoomSpec = { id: rooms.length, gx, gy, kind: 'normal', depth, doors: {}, spawns: [] };
    rooms.push(room);
    at.set(key(gx, gy), room);
    return room;
  };
  const neighbours = (gx: number, gy: number) =>
    DIRS.filter((d) => at.has(key(gx + DELTA[d][0], gy + DELTA[d][1]))).length;

  const start = add(centre, centre, 0);
  start.kind = 'start';
  const queue = [start];
  while (queue.length > 0) {
    const room = queue.shift()!;
    for (const dir of DIRS) {
      const nx = room.gx + DELTA[dir][0], ny = room.gy + DELTA[dir][1];
      if (nx < 0 || ny < 0 || nx >= FLOOR_GRID || ny >= FLOOR_GRID) continue;
      if (at.has(key(nx, ny))) continue;
      if (neighbours(nx, ny) > 1) continue;
      if (rooms.length >= FLOOR_ROOMS) continue;
      if (rng() < 0.5) continue;
      const next = add(nx, ny, room.depth + 1);
      room.doors[dir] = next.id;
      next.doors[OPPOSITE[dir]] = room.id;
      queue.push(next);
    }
  }
  if (rooms.length < FLOOR_ROOMS) return null;

  const deadEnds = rooms.filter((r) => r !== start && Object.keys(r.doors).length === 1);
  if (deadEnds.length < 2) return null;
  const boss = deadEnds.reduce((best, r) => (r.depth > best.depth ? r : best));
  const others = deadEnds.filter((r) => r !== boss);
  const item = others[Math.floor(rng() * others.length)];
  boss.kind = 'boss';
  item.kind = 'item';

  for (const room of rooms) {
    if (room.kind === 'normal') room.spawns = normalSpawns(room.depth, rng);
  }
  // Drawn last, so the rest of the floor stays what it was for this seed.
  boss.spawns = [bossSpawn(boss, BOSS_KINDS[Math.floor(rng() * BOSS_KINDS.length)])];
  return { seed, rooms, startId: start.id, bossId: boss.id, itemRoomId: item.id, items: floorItemPool(seed) };
}

function normalSpawns(depth: number, rng: () => number): RoomSpec['spawns'] {
  const pool: EnemyKind[] = ['chaser', 'bat'];
  if (depth >= 2) pool.push('shooter');
  if (depth >= 3) pool.push('charger');
  const spawns: RoomSpec['spawns'] = [];
  const count = 2 + Math.min(3, depth);
  while (spawns.length < count) {
    const kind = pool[Math.floor(rng() * pool.length)];
    const r = ENEMY[kind].radius;
    const x = TILE + r + rng() * (ROOM_W - 2 * (TILE + r));
    const y = TILE + r + rng() * (ROOM_H - 2 * (TILE + r));
    const nearDoor = Object.values(DOOR_POINT).some((p) => Math.hypot(x - p.x, y - p.y) < DOOR_CLEARANCE);
    const crowded = spawns.some((s) => Math.hypot(x - s.x, y - s.y) < SPAWN_SPACING);
    if (!nearDoor && !crowded) spawns.push({ kind, x, y });
  }
  return spawns;
}

/** The boss stands past the room centre, on the side away from its only door. */
function bossSpawn(room: RoomSpec, kind: EnemyKind): RoomSpec['spawns'][number] {
  const door = Object.keys(room.doors)[0] as Dir;
  const [dx, dy] = DELTA[door];
  return { kind, x: ROOM_W / 2 - dx * BOSS_OFFSET, y: ROOM_H / 2 - dy * BOSS_OFFSET };
}
