import { describe, it, expect } from 'vitest';
import {
  generateFloor, floorItemPool, isBoss, DOOR_POINT, FLOOR_GRID, FLOOR_ROOMS, ENEMY,
  type Dir, type FloorLayout,
} from '../src/index';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const DELTA: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const doorCount = (f: FloorLayout, id: number) => Object.keys(f.rooms[id].doors).length;

describe('generateFloor', () => {
  it('builds a tree of 9 rooms with symmetric, grid-adjacent doors, for 200 seeds', () => {
    for (const seed of SEEDS) {
      const f = generateFloor(seed);
      expect(f.rooms).toHaveLength(FLOOR_ROOMS);
      f.rooms.forEach((r, i) => expect(r.id).toBe(i));
      const total = f.rooms.reduce((n, r) => n + Object.keys(r.doors).length, 0);
      expect(total).toBe(2 * (FLOOR_ROOMS - 1));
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
      expect(seen.size).toBe(FLOOR_ROOMS);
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
      const deadEndDepths = f.rooms.filter((r) => r.id !== f.startId && doorCount(f, r.id) === 1).map((r) => r.depth);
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

  it('spawns enemies by depth, away from doors and from each other', () => {
    for (const seed of SEEDS) {
      const f = generateFloor(seed);
      for (const r of f.rooms) {
        if (r.kind === 'start' || r.kind === 'item') {
          expect(r.spawns).toHaveLength(0);
          continue;
        }
        if (r.kind === 'boss') {
          expect(r.spawns.map((s) => isBoss(s.kind))).toEqual([true]);
          const door = Object.keys(r.doors)[0] as Dir;
          const b = r.spawns[0];
          expect(Math.hypot(b.x - DOOR_POINT[door].x, b.y - DOOR_POINT[door].y)).toBeGreaterThanOrEqual(40);
          continue;
        }
        // A group of 3 tiny zombies counts as 2; the last pick may overshoot by one.
        const tinyCount = r.spawns.filter((s) => s.kind === 'tinyZombie').length;
        expect(tinyCount % 3).toBe(0);
        const weight = r.spawns.length - tinyCount + (tinyCount / 3) * 2;
        expect(weight).toBeGreaterThanOrEqual(2 + Math.min(3, r.depth));
        expect(weight).toBeLessThanOrEqual(3 + Math.min(3, r.depth));
        const allowed = [
          'chaser', 'bat', 'tinyZombie',
          ...(r.depth >= 2 ? ['shooter', 'skeleton', 'pumpkin'] : []),
          ...(r.depth >= 3 ? ['charger', 'orc'] : []),
        ];
        r.spawns.forEach((s, i) => {
          expect(allowed).toContain(s.kind);
          const rad = ENEMY[s.kind].radius;
          expect(s.x).toBeGreaterThanOrEqual(16 + rad);
          expect(s.x).toBeLessThanOrEqual(240 - 16 - rad);
          expect(s.y).toBeGreaterThanOrEqual(16 + rad);
          expect(s.y).toBeLessThanOrEqual(144 - 16 - rad);
          for (const p of Object.values(DOOR_POINT)) expect(Math.hypot(s.x - p.x, s.y - p.y)).toBeGreaterThanOrEqual(40);
          r.spawns.slice(i + 1).forEach((o) => {
            const min = s.kind === 'tinyZombie' && o.kind === 'tinyZombie' ? 10 : 24;
            expect(Math.hypot(s.x - o.x, s.y - o.y)).toBeGreaterThanOrEqual(min);
          });
        });
      }
    }
  });
});
