import { describe, it, expect } from 'vitest';
import {
  generateFloor, floorItemPool, isBoss, mirrorGrid, parseGrid, DOOR_POINT, FLOOR_GRID, FLOOR_ROOMS,
  CHALLENGE_LAYOUTS, ITEM_ROOM_GRID, LAYOUTS, ROLE_POOL, SWARM_OFFSETS, TILE, challengeGrid,
  type Dir, type FloorLayout, type Role, type RoomSpec,
} from '../src/index';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const DELTA: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const doorCount = (f: FloorLayout, id: number) => Object.keys(f.rooms[id].doors).length;
const EXTRA = ['challenge', 'shop', 'sacrifice', 'ambush'];
const MIRRORS = [[false, false], [true, false], [false, true], [true, true]] as const;

/** The room's blocks (ignoring a floor's cracked-rock mark) are layout i's in that mirror, and every spawn stands on one of its slots. */
function sameRoom(r: RoomSpec, i: number, fx: boolean, fy: boolean): boolean {
  const { blocks, slots } = parseGrid(mirrorGrid(LAYOUTS[i].grid, fx, fy));
  const stripped = r.blocks.map(({ cracked: _cracked, ...b }) => b);
  if (JSON.stringify(blocks) !== JSON.stringify(stripped)) return false;
  const spots = slots.flatMap((s) => {
    const cx = s.col * TILE + TILE / 2, cy = s.row * TILE + TILE / 2;
    return s.role === 'swarm' ? SWARM_OFFSETS.map(([dx, dy]) => `${cx + dx},${cy + dy}`) : [`${cx},${cy}`];
  });
  return JSON.stringify(spots.sort()) === JSON.stringify(r.spawns.map((s) => `${s.x},${s.y}`).sort());
}

describe('generateFloor', () => {
  it('builds a connected graph of 9 rooms plus the challenge room and optional extras (with 0 or 1 controlled loop), with symmetric, grid-adjacent doors, for 200 seeds', () => {
    for (const seed of SEEDS) {
      const f = generateFloor(seed);
      expect(f.rooms.filter((r) => !EXTRA.includes(r.kind))).toHaveLength(FLOOR_ROOMS);
      expect(f.rooms.length - FLOOR_ROOMS).toBe(1 + [f.shopId, f.sacrificeId, f.ambushId].filter((x) => x !== undefined).length);
      f.rooms.forEach((r, i) => expect(r.id).toBe(i));
      const total = f.rooms.reduce((n, r) => n + Object.keys(r.doors).length, 0);
      expect(total === 2 * (f.rooms.length - 1) || total === 2 * f.rooms.length, `seed ${seed} total=${total}`).toBe(true);
      for (const r of f.rooms) {
        expect(r.gx).toBeGreaterThanOrEqual(0);
        expect(r.gx).toBeLessThan(FLOOR_GRID);
        expect(r.gy).toBeGreaterThanOrEqual(0);
        expect(r.gy).toBeLessThan(FLOOR_GRID);
        for (const [dir, id] of Object.entries(r.doors) as [Dir, number][]) {
          const other = f.rooms[id];
          expect(other.doors[OPPOSITE[dir]]).toBe(r.id);
          expect([other.gx - r.gx, other.gy - r.gy]).toEqual(DELTA[dir]);
        }
      }
      const seen = new Set([f.startId]);
      const queue = [f.startId];
      while (queue.length) {
        for (const id of Object.values(f.rooms[queue.shift()!].doors)) {
          if (!seen.has(id!)) { seen.add(id!); queue.push(id!); }
        }
      }
      expect(seen.size).toBe(f.rooms.length);
    }
  });

  it('gives the challenge room a challenge layout turned to its door', () => {
    for (const seed of SEEDS) {
      const f = generateFloor(seed);
      const c = f.rooms[f.challengeId];
      const door = Object.keys(c.doors)[0] as Dir;
      const fits = CHALLENGE_LAYOUTS.some((l, i) => (l.door === 'down') === (door === 'down' || door === 'up')
        && [false, true].some((flip) => JSON.stringify(parseGrid(challengeGrid(i, door, flip)).blocks) === JSON.stringify(c.blocks)));
      expect(fits, `seed ${seed}`).toBe(true);
    }
  });

  it('adds one challenge room as a dead end next to the start or a normal room', () => {
    for (const seed of SEEDS) {
      const f = generateFloor(seed);
      const challenges = f.rooms.filter((r) => r.kind === 'challenge');
      expect(challenges).toHaveLength(1);
      const c = challenges[0];
      expect(c.id).toBe(f.challengeId);
      expect(doorCount(f, c.id)).toBe(1);
      const parent = f.rooms[Object.values(c.doors)[0]!];
      expect(['start', 'normal']).toContain(parent.kind);
      expect(c.depth).toBe(parent.depth + 1);
      expect(c.spawns).toEqual([]);
      const touching = f.rooms.filter((r) => r.id !== c.id && Math.abs(r.gx - c.gx) + Math.abs(r.gy - c.gy) === 1);
      expect(touching.map((r) => r.id)).toEqual([parent.id]);
    }
  });

  it('starts at the grid centre and puts boss and item rooms on distinct dead ends, boss deepest', () => {
    for (const seed of SEEDS) {
      const f = generateFloor(seed);
      const start = f.rooms[f.startId];
      expect([start.gx, start.gy, start.depth, start.kind]).toEqual([3, 3, 0, 'start']);
      expect(f.bossId).not.toBe(f.itemRoomId);
      expect(doorCount(f, f.bossId)).toBe(1);
      expect(doorCount(f, f.itemRoomId)).toBe(1);
      expect(f.rooms[f.bossId].kind).toBe('boss');
      expect(f.rooms[f.itemRoomId].kind).toBe('item');
      const deadEndDepths = f.rooms.filter((r) => r.id !== f.startId && !EXTRA.includes(r.kind) && doorCount(f, r.id) === 1).map((r) => r.depth);
      expect(f.rooms[f.bossId].depth).toBe(Math.max(...deadEndDepths));
    }
  });

  it('is the same for the same seed and varies across seeds', () => {
    expect(generateFloor(9)).toEqual(generateFloor(9));
    const shapes = new Set([1, 2, 3, 4, 5].map((s) => JSON.stringify(generateFloor(s).rooms.map((r) => [r.gx, r.gy]))));
    expect(shapes.size).toBeGreaterThan(1);
  });

  it('carries the seeded item pool', () => {
    expect(generateFloor(12).items).toEqual(floorItemPool(12));
  });

  it("builds normal rooms from layouts of their depth's tier, without repeats while the tier has unused ones", () => {
    for (const seed of SEEDS) {
      const f = generateFloor(seed);
      const used = new Map<number, number[]>();
      for (const r of f.rooms.filter((x) => x.kind === 'normal')) {
        const tier = Math.min(3, r.depth);
        const match = LAYOUTS.findIndex((l, i) => l.tier === tier && (l.phase === undefined || l.phase === f.phase) && MIRRORS.some(([fx, fy]) => sameRoom(r, i, fx, fy)));
        expect(match, `seed ${seed} room ${r.id}`).toBeGreaterThanOrEqual(0);
        used.set(tier, [...(used.get(tier) ?? []), match]);
      }
      for (const [tier, ids] of used) {
        const available = LAYOUTS.filter((l) => l.tier === tier && (l.phase === undefined || l.phase === f.phase)).length;
        if (ids.length <= available) expect(new Set(ids).size, `seed ${seed} tier ${tier}`).toBe(ids.length);
      }
    }
  });

  it("spawns one enemy of the slot's role per slot, three for a swarm, in every phase", () => {
    for (const seed of SEEDS) {
      const f = generateFloor(seed, ((seed % 3) + 1) as 1 | 2 | 3);
      for (const r of f.rooms.filter((x) => x.kind === 'normal')) {
        const roles = new Map(r.spawns.map((s) => [s.kind, (Object.keys(ROLE_POOL) as Role[]).find((role) => ROLE_POOL[role].includes(s.kind))!]));
        const swarm = r.spawns.filter((s) => roles.get(s.kind) === 'swarm').length;
        expect(swarm % 3).toBe(0);
        expect(r.spawns.length - swarm + (swarm / 3) * 2, `seed ${seed} room ${r.id}`).toBe(2 + Math.min(3, r.depth));
        for (const s of r.spawns) expect(roles.get(s.kind), s.kind).toBeDefined();
      }
    }
  });

  it('start and boss rooms have no blocks; the item room uses ITEM_ROOM_GRID', () => {
    for (const seed of SEEDS) {
      const f = generateFloor(seed);
      expect(f.rooms[f.startId].blocks).toEqual([]);
      expect(f.rooms[f.bossId].blocks).toEqual([]);
      expect(f.rooms[f.itemRoomId].blocks).toEqual(parseGrid(ITEM_ROOM_GRID).blocks);
      expect(f.rooms[f.startId].spawns).toEqual([]);
      expect(f.rooms[f.itemRoomId].spawns).toEqual([]);
    }
  });

  it('puts the boss past the centre, away from its door', () => {
    for (const seed of SEEDS) {
      const f = generateFloor(seed);
      const r = f.rooms[f.bossId];
      expect(r.spawns.map((s) => isBoss(s.kind))).toEqual([true]);
      const door = Object.keys(r.doors)[0] as Dir;
      const b = r.spawns[0];
      expect(Math.hypot(b.x - DOOR_POINT[door].x, b.y - DOOR_POINT[door].y)).toBeGreaterThanOrEqual(40);
    }
  });
});

describe('the optional extra rooms', () => {
  const kinds = (f: FloorLayout) => f.rooms.filter((r) => ['shop', 'sacrifice', 'ambush'].includes(r.kind));
  it('are dead ends next to a normal room, tied to the layout ids, and show up on some floors but not all', () => {
    let withShop = 0, withSacrifice = 0, withAmbush = 0, bare = 0;
    for (const seed of SEEDS) {
      const f = generateFloor(seed);
      for (const r of kinds(f)) {
        expect(Object.keys(r.doors)).toHaveLength(1);
        expect(r.spawns).toEqual([]);
        const parent = f.rooms[Object.values(r.doors)[0]!];
        expect(['start', 'normal']).toContain(parent.kind);
      }
      expect(f.shopId === undefined ? undefined : f.rooms[f.shopId].kind).toBe(f.shopId === undefined ? undefined : 'shop');
      expect(f.sacrificeId === undefined ? undefined : f.rooms[f.sacrificeId].kind).toBe(f.sacrificeId === undefined ? undefined : 'sacrifice');
      expect(f.ambushId === undefined ? undefined : f.rooms[f.ambushId].kind).toBe(f.ambushId === undefined ? undefined : 'ambush');
      if (f.shopId !== undefined) withShop++;
      if (f.sacrificeId !== undefined) withSacrifice++;
      if (f.ambushId !== undefined) withAmbush++;
      if (kinds(f).length === 0) bare++;
    }
    expect(withShop).toBeGreaterThan(50);
    expect(withSacrifice).toBeGreaterThan(30);
    expect(withAmbush).toBeGreaterThan(30);
    expect(bare).toBeGreaterThan(0);
  });
});
