import { FLOOR_GRID, FLOOR_ROOMS, ROOM_H, ROOM_W, TILE } from './constants';
import { floorItemPool } from './items';
import { CHALLENGE_LAYOUTS, ITEM_ROOM_GRID, LAYOUTS, SWARM_OFFSETS, challengeGrid, mirrorGrid, parseGrid } from './layouts';
import { PHASE_BOSSES, PHASE_ROLE_POOL, BASE_ROLE_POOL, MIN_TIER, PHASES, type Phase } from './phase';
import { createRng } from './rng';
import type { Dir, EliteKind, EnemyKind, FloorLayout, Role, RoomSpec, SpawnSpec } from './types';

export const DIRS: Dir[] = ['up', 'right', 'down', 'left'];
export const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const DELTA: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** The chance a floor has each extra room, and the chance of one dungeon loop. */
const SHOP_CHANCE = 0.7;
const SACRIFICE_CHANCE = 0.5;
const AMBUSH_CHANCE = 0.45;
const LOOP_CHANCE = 0.5;
/** Chance a deeper normal room splits into two waves, or carries one champion monster. */
const WAVE_CHANCE = 0.28;
const ELITE_CHANCE = 0.24;
const ELITES: readonly EliteKind[] = ['fire', 'ice', 'shock', 'swift'];

const BOSS_OFFSET = 32;
const MAX_ATTEMPTS = 1000;

/**
 * Builds a floor: grows a 9-room tree breadth-first from the centre, puts the boss on the deepest
 * dead end and the item room on another, attaches the challenge room and optional dead-end extras
 * (shop, sacrifice, ambush), optionally adds one controlled loop between normal rooms so navigation
 * is not always pure backtracking, then fills each room with shared or phase-signature layouts,
 * waves, champions and a cracked rock.
 */
export function generateFloor(seed: number, phase: Phase = 1, tierBonus = 0): FloorLayout {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const layout = tryLayout(seed, rng, phase, tierBonus);
    if (layout) return layout;
  }
  throw new Error(`generateFloor: no layout after ${MAX_ATTEMPTS} attempts (seed ${seed})`);
}

function tryLayout(seed: number, rng: () => number, phase: Phase, tierBonus: number): FloorLayout | null {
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
  const adjacentDirs = (gx: number, gy: number) =>
    DIRS.filter((d) => {
      const x = gx + DELTA[d][0], y = gy + DELTA[d][1];
      return x >= 0 && y >= 0 && x < FLOOR_GRID && y < FLOOR_GRID && at.has(key(x, y));
    });
  // Roughly half of seeds allow one cell with two neighbours during growth, closing a single dungeon circuit.
  const wantLoop = createRng((seed ^ 0x243f6a88) >>> 0)() < LOOP_CHANCE;
  let loopMade = false;

  const start = add(centre, centre, 0);
  start.kind = 'start';
  const queue = [start];
  while (queue.length > 0) {
    const room = queue.shift()!;
    for (const dir of DIRS) {
      const nx = room.gx + DELTA[dir][0], ny = room.gy + DELTA[dir][1];
      if (nx < 0 || ny < 0 || nx >= FLOOR_GRID || ny >= FLOOR_GRID) continue;
      if (at.has(key(nx, ny))) continue;
      const adj = adjacentDirs(nx, ny);
      const canCloseLoop = wantLoop && !loopMade && rooms.length >= 4 && adj.length === 2;
      if (adj.length > 1 && !canCloseLoop) continue;
      if (rooms.length >= FLOOR_ROOMS) continue;
      if (rng() < 0.5) continue;
      const minDepth = Math.min(...adj.map((d) => at.get(key(nx + DELTA[d][0], ny + DELTA[d][1]))!.depth));
      const next = add(nx, ny, minDepth + 1);
      for (const d of adj) {
        const peer = at.get(key(nx + DELTA[d][0], ny + DELTA[d][1]))!;
        next.doors[d] = peer.id;
        peer.doors[OPPOSITE[d]] = next.id;
      }
      if (adj.length === 2) loopMade = true;
      queue.push(next);
    }
  }
  if (rooms.length < FLOOR_ROOMS) return null;
  if (wantLoop && !loopMade) return null;

  const deadEnds = rooms.filter((r) => r !== start && Object.keys(r.doors).length === 1);
  if (deadEnds.length < 2) return null;
  const boss = deadEnds.reduce((best, r) => (r.depth > best.depth ? r : best));
  const others = deadEnds.filter((r) => r !== boss);
  const item = others[Math.floor(rng() * others.length)];
  boss.kind = 'boss';
  item.kind = 'item';

  // Attach challenge and optional extras BEFORE filling rooms with phase-specific layouts so
  // the room graph (gx, gy, kind) stays identical across phases for the same seed.
  const challenge = attachChallenge(rooms, at, key, rng);
  if (!challenge) return null;
  const extra = createRng((seed ^ 0x51ed270b) >>> 0);
  const shop = extra() < SHOP_CHANCE ? attachExtra(rooms, at, key, extra, 'shop') : null;
  const sacrifice = extra() < SACRIFICE_CHANCE ? attachExtra(rooms, at, key, extra, 'sacrifice') : null;
  const ambush = extra() < AMBUSH_CHANCE ? attachExtra(rooms, at, key, extra, 'ambush') : null;

  const fillRng = createRng((seed ^ 0x6c8e9cf5) >>> 0);
  const used = new Set<number>();
  for (const room of rooms) {
    if (room.kind === 'normal') fillFromLayout(room, used, fillRng, phase, tierBonus);
  }
  item.blocks = parseGrid(ITEM_ROOM_GRID).blocks;
  boss.spawns = [bossSpawn(boss, PHASE_BOSSES[phase][Math.floor(fillRng() * PHASE_BOSSES[phase].length)])];
  if (ambush) {
    ambush.blocks = [...parseGrid(ITEM_ROOM_GRID).blocks, { col: 7, row: 4, kind: 'chest' }];
    ambush.ambushWaves = buildAmbushWaves(createRng((seed ^ 0x7f4a7c15) >>> 0), phase, Math.min(3, ambush.depth + tierBonus));
  }

  tagWavesAndElites(rooms, createRng((seed ^ 0x9e3779b1) >>> 0), tierBonus);
  markCrackedRock(rooms, createRng((seed ^ 0xc2b2ae35) >>> 0));

  return {
    seed, rooms, startId: start.id, bossId: boss.id, itemRoomId: item.id, challengeId: challenge.id, phase, items: floorItemPool(seed),
    ...(shop ? { shopId: shop.id } : {}),
    ...(sacrifice ? { sacrificeId: sacrifice.id } : {}),
    ...(ambush ? { ambushId: ambush.id } : {}),
  };
}

/** Picks one rock in a normal room on the floor to be a tinted/cracked rock holding hidden treasure. */
function markCrackedRock(rooms: RoomSpec[], rng: () => number): void {
  const rocks = rooms.filter((r) => r.kind === 'normal').flatMap((r) => r.blocks.filter((b) => b.kind === 'rock'));
  if (rocks.length === 0) return;
  rocks[Math.floor(rng() * rocks.length)].cracked = true;
}

/** Tags ~28% of tier 2-3 normal rooms with a telegraphed wave 2, and ~24% with a champion monster. */
function tagWavesAndElites(rooms: RoomSpec[], rng: () => number, tierBonus: number): void {
  for (const r of rooms) {
    if (r.kind !== 'normal') continue;
    const tier = Math.min(3, r.depth + tierBonus);
    if (tier < 2) continue;
    if (r.spawns.length >= 4 && rng() < WAVE_CHANCE) {
      // Keep at least half of spawns in wave 1, move the tail (1-2 spawns) into wave 2.
      const wave2Count = Math.min(2, Math.max(1, Math.floor(r.spawns.length * 0.35)));
      for (let i = r.spawns.length - wave2Count; i < r.spawns.length; i++) r.spawns[i].wave = 2;
    }
    if (rng() < ELITE_CHANCE) {
      const candidates = r.spawns.filter((s) => s.kind !== 'tinyZombie' && s.kind !== 'tinySlug' && s.kind !== 'traca');
      if (candidates.length > 0) {
        candidates[Math.floor(rng() * candidates.length)].elite = ELITES[Math.floor(rng() * ELITES.length)];
      }
    }
  }
}

/** Builds two escalating waves for an ambush arena room, spaced near the four corners away from the centre chest. */
function buildAmbushWaves(rng: () => number, phase: Phase, tier: number): [SpawnSpec[], SpawnSpec[]] {
  const corners = [
    { x: 48, y: 40 }, { x: ROOM_W - 48, y: 40 },
    { x: 48, y: ROOM_H - 40 }, { x: ROOM_W - 48, y: ROOM_H - 40 },
  ];
  const pickKind = (role: Role): EnemyKind => {
    const base = BASE_ROLE_POOL[role];
    const own = (PHASE_ROLE_POOL[phase][role] ?? []).filter((k) => (MIN_TIER[k] ?? 1) <= tier);
    const u = rng();
    return own.length > 0 && u < 2 / 3 ? own[Math.floor(u * 1.5 * own.length)] : base[Math.floor((own.length > 0 ? (u - 2 / 3) * 3 : u) * base.length)];
  };
  const wave1: SpawnSpec[] = [
    { kind: pickKind('walker'), ...corners[0] },
    { kind: pickKind('shooter'), ...corners[1] },
    { kind: pickKind('flyer'), ...corners[2] },
  ];
  const wave2: SpawnSpec[] = [
    { kind: pickKind('heavy'), ...corners[3], elite: ELITES[Math.floor(rng() * ELITES.length)] },
    { kind: pickKind('walker'), ...corners[0] },
    { kind: pickKind('shooter'), ...corners[2] },
  ];
  return [wave1, wave2];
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

/**
 * Adds a shop, sacrifice or ambush room as a dead end off a free cell next to a normal room (or the
 * start) with the item room's plain layout; null when no cell fits.
 */
function attachExtra(rooms: RoomSpec[], at: Map<number, RoomSpec>, key: (gx: number, gy: number) => number, rng: () => number, kind: 'shop' | 'sacrifice' | 'ambush'): RoomSpec | null {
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
      if (parent.kind === 'normal' || parent.kind === 'start') spots.push({ gx, gy, dir, parent });
    }
  }
  if (spots.length === 0) return null;
  const { gx, gy, dir, parent } = spots[Math.floor(rng() * spots.length)];
  // `dir` points from the new room to its parent; the parent's door to it faces the other way.
  const toRoom = OPPOSITE[dir];
  const room: RoomSpec = { id: rooms.length, gx, gy, kind, depth: parent.depth + 1, doors: { [dir]: parent.id }, spawns: [], blocks: parseGrid(ITEM_ROOM_GRID).blocks };
  parent.doors[toRoom] = room.id;
  rooms.push(room);
  at.set(key(gx, gy), room);
  return room;
}

/** Every kind that can fill a role in any phase (to tell a spawn's role); see phase.ts for what a phase draws. */
export const ROLE_POOL: Record<Role, EnemyKind[]> = Object.fromEntries(
  (Object.keys(BASE_ROLE_POOL) as Role[]).map((role) => [
    role,
    [...BASE_ROLE_POOL[role], ...PHASES.flatMap((p) => PHASE_ROLE_POOL[p][role] ?? [])],
  ]),
) as Record<Role, EnemyKind[]>;

/**
 * Gives a normal room a layout of its depth's tier (`tierBonus` tiers harder on a deeper floor of a descent; one this floor
 * has not used yet while the tier still has some), preferring the phase's signature layouts roughly half the time,
 * mirrored by the seed, and one enemy of each slot's role (three for a swarm).
 */
function fillFromLayout(room: RoomSpec, used: Set<number>, rng: () => number, phase: Phase, tierBonus: number): void {
  const tier = Math.min(3, room.depth + tierBonus);
  const all = LAYOUTS.map((l, i) => ({ l, i })).filter(({ l }) => l.tier === tier && (l.phase === undefined || l.phase === phase));
  const own = all.filter(({ l }) => l.phase === phase);
  const shared = all.filter(({ l }) => l.phase === undefined);
  const freshOwn = own.filter(({ i }) => !used.has(i));
  const freshShared = shared.filter(({ i }) => !used.has(i));
  let pool: typeof all;
  if (freshOwn.length > 0 && (freshShared.length === 0 || rng() < 0.55)) pool = freshOwn;
  else if (freshShared.length > 0) pool = freshShared;
  else pool = all;
  const { l, i } = pool[Math.floor(rng() * pool.length)];
  used.add(i);
  const flipX = rng() < 0.5, flipY = rng() < 0.5;
  const { blocks, slots } = parseGrid(mirrorGrid(l.grid, flipX, flipY));
  room.blocks = blocks;
  for (const slot of slots) {
    // Two slots in three go to the phase's own monsters when the role has some.
    const base = BASE_ROLE_POOL[slot.role], ownMonsters = (PHASE_ROLE_POOL[phase][slot.role] ?? []).filter((k) => (MIN_TIER[k] ?? 1) <= tier);
    const u = rng();
    const kind = ownMonsters.length > 0 && u < 2 / 3 ? ownMonsters[Math.floor(u * 1.5 * ownMonsters.length)] : base[Math.floor((ownMonsters.length > 0 ? (u - 2 / 3) * 3 : u) * base.length)];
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
