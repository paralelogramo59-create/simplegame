import { FLOOR_GRID, FLOOR_ROOMS, ROOM_H, ROOM_W, TILE } from './constants';
import { floorItemPool } from './items';
import { CHALLENGE_LAYOUTS, ITEM_ROOM_GRID, LAYOUTS, SWARM_OFFSETS, challengeGrid, mirrorGrid, parseGrid } from './layouts';
import { PHASE_BOSSES, PHASE_ROLE_POOL, BASE_ROLE_POOL, type Phase } from './phase';
import { createRng } from './rng';
import type { Dir, EnemyKind, FloorLayout, Role, RoomSpec } from './types';

export const DIRS: Dir[] = ['up', 'right', 'down', 'left'];
export const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const DELTA: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const BOSS_OFFSET = 32;
const MAX_ATTEMPTS = 1000;

/**
 * Builds a floor the way room-based roguelikes commonly do (after Boris the Brave's
 * write-up): grow rooms breadth-first from the centre with a coin flip per neighbour,
 * never letting a new room touch two others (so no loops), then put the boss on the
 * deepest dead end and the item room on another dead end. Retries until it fits.
 */
export function generateFloor(seed: number, phase: Phase = 1): FloorLayout {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const layout = tryLayout(seed, rng, phase);
    if (layout) return layout;
  }
  throw new Error(`generateFloor: no layout after ${MAX_ATTEMPTS} attempts (seed ${seed})`);
}

function tryLayout(seed: number, rng: () => number, phase: Phase): FloorLayout | null {
  const centre = Math.floor(FLOOR_GRID / 2);
  const rooms: RoomSpec[] = [];
  const at = new Map<number, RoomSpec>();
  const key = (gx: number, gy: number) => gy * FLOOR_GRID + gx;
  const add = (gx: number, gy: number, depth: number): RoomSpec => {
    const room: RoomSpec = { id: rooms.length, gx, gy, kind: 'normal', depth, doors: {}, spawns: [], blocks: [] };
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

  const used = new Set<number>();
  for (const room of rooms) {
    if (room.kind === 'normal') fillFromLayout(room, used, rng, phase);
  }
  item.blocks = parseGrid(ITEM_ROOM_GRID).blocks;
  boss.spawns = [bossSpawn(boss, PHASE_BOSSES[phase][Math.floor(rng() * PHASE_BOSSES[phase].length)])];
  const challenge = attachChallenge(rooms, at, key, rng);
  if (!challenge) return null;
  return { seed, rooms, startId: start.id, bossId: boss.id, itemRoomId: item.id, challengeId: challenge.id, phase, items: floorItemPool(seed) };
}

/**
 * Adds the challenge room on a free grid cell whose only neighbour is the start or a normal
 * room, so it is a dead end that changes nothing else, with a challenge layout turned to its
 * door; null when no cell fits.
 */
function attachChallenge(rooms: RoomSpec[], at: Map<number, RoomSpec>, key: (gx: number, gy: number) => number, rng: () => number): RoomSpec | null {
  const spots: { gx: number; gy: number; dir: Dir; parent: RoomSpec }[] = [];
  for (let gy = 0; gy < FLOOR_GRID; gy++) {
    for (let gx = 0; gx < FLOOR_GRID; gx++) {
      if (at.has(key(gx, gy))) continue;
      const near = DIRS.filter((d) => {
        const nx = gx + DELTA[d][0], ny = gy + DELTA[d][1];
        return nx >= 0 && ny >= 0 && nx < FLOOR_GRID && ny < FLOOR_GRID && at.has(key(nx, ny));
      });
      if (near.length !== 1) continue;
      const [dir] = near;
      const parent = at.get(key(gx + DELTA[dir][0], gy + DELTA[dir][1]))!;
      if (parent.kind === 'start' || parent.kind === 'normal') spots.push({ gx, gy, dir, parent });
    }
  }
  if (spots.length === 0) return null;
  const { gx, gy, dir, parent } = spots[Math.floor(rng() * spots.length)];
  const family = CHALLENGE_LAYOUTS.map((l, i) => ({ l, i })).filter(({ l }) => (l.door === 'down') === (dir === 'down' || dir === 'up'));
  const { i } = family[Math.floor(rng() * family.length)];
  const blocks = parseGrid(challengeGrid(i, dir, rng() < 0.5)).blocks;
  const room: RoomSpec = { id: rooms.length, gx, gy, kind: 'challenge', depth: parent.depth + 1, doors: { [dir]: parent.id }, spawns: [], blocks };
  parent.doors[OPPOSITE[dir]] = room.id;
  rooms.push(room);
  at.set(key(gx, gy), room);
  return room;
}

/** The kinds that can fill each enemy slot of a layout. */
/** Every kind that can fill a role in any phase (to tell a spawn's role); see phase.ts for what a phase draws. */
export const ROLE_POOL: Record<Role, EnemyKind[]> = {
  walker: ['chaser', 'pumpkin', 'slug', 'drowned'],
  shooter: ['shooter', 'skeleton', 'mud', 'shaman', 'doc'],
  flyer: ['bat', 'chort'],
  heavy: ['orc', 'charger', 'brute', 'wogol'],
  swarm: ['tinyZombie', 'tinySlug'],
};

/**
 * Gives a normal room a layout of its depth's tier (one this floor has not used yet while
 * the tier still has some), mirrored by the seed, and one enemy of each slot's role
 * (three for a swarm).
 */
function fillFromLayout(room: RoomSpec, used: Set<number>, rng: () => number, phase: Phase): void {
  const tier = Math.min(3, room.depth);
  const ofTier = LAYOUTS.map((l, i) => ({ l, i })).filter(({ l }) => l.tier === tier);
  const fresh = ofTier.filter(({ i }) => !used.has(i));
  const pool = fresh.length > 0 ? fresh : ofTier;
  const { l, i } = pool[Math.floor(rng() * pool.length)];
  used.add(i);
  const flipX = rng() < 0.5, flipY = rng() < 0.5;
  const { blocks, slots } = parseGrid(mirrorGrid(l.grid, flipX, flipY));
  room.blocks = blocks;
  for (const slot of slots) {
    // Two slots in three go to the phase's own monsters when the role has some.
    const base = BASE_ROLE_POOL[slot.role], own = PHASE_ROLE_POOL[phase][slot.role] ?? [];
    const u = rng();
    const kind = own.length > 0 && u < 2 / 3 ? own[Math.floor(u * 1.5 * own.length)] : base[Math.floor((own.length > 0 ? (u - 2 / 3) * 3 : u) * base.length)];
    const x = slot.col * TILE + TILE / 2, y = slot.row * TILE + TILE / 2;
    const group = slot.role === 'swarm' ? SWARM_OFFSETS : [[0, 0]] as const;
    for (const [dx, dy] of group) room.spawns.push({ kind, x: x + dx, y: y + dy });
  }
}

/** The boss stands past the room centre, on the side away from its only door. */
function bossSpawn(room: RoomSpec, kind: EnemyKind): RoomSpec['spawns'][number] {
  const door = Object.keys(room.doors)[0] as Dir;
  const [dx, dy] = DELTA[door];
  return { kind, x: ROOM_W / 2 - dx * BOSS_OFFSET, y: ROOM_H / 2 - dy * BOSS_OFFSET };
}
