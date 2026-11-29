import { describe, it, expect } from 'vitest';
import {
  ARENAS, arenaFor, applyMove, moveBullets, createDuel, stepDuel,
  DEFAULT_STATS, DUEL_SPAWN, PLAYER_RADIUS, ROOM_W, TILE,
  type Bullet, type Obstacle,
} from '../src/index';

const overlaps = (p: { x: number; y: number }, o: Obstacle, r = PLAYER_RADIUS) =>
  p.x + r > o.x && p.x - r < o.x + o.w && p.y + r > o.y && p.y - r < o.y + o.h;
const bullet = (over: Partial<Bullet>): Bullet =>
  ({ id: 1, x: 0, y: 0, vx: 0, vy: 0, ttl: 100, radius: 2, damage: 1, pierce: 0, hits: [], ...over });
const pillars = ARENAS.find((a) => a.length > 0)!;
const P = pillars[0];

describe('arenas', () => {
  it('are mirror-symmetric, tile-aligned and keep both spawns clear', () => {
    expect(ARENAS).toHaveLength(3);
    for (const arena of ARENAS) {
      for (const o of arena) {
        expect(o.x % TILE + o.y % TILE + o.w % TILE + o.h % TILE).toBe(0);
        expect(arena).toContainEqual({ ...o, x: ROOM_W - o.x - o.w });
        for (const s of DUEL_SPAWN) {
          const dx = Math.max(o.x - s.x, 0, s.x - (o.x + o.w));
          const dy = Math.max(o.y - s.y, 0, s.y - (o.y + o.h));
          expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(24);
        }
      }
    }
  });
  it('are picked from the round seed, all three in turn', () => {
    expect(new Set([0, 1, 2].map((s) => arenaFor(s)))).toEqual(new Set(ARENAS));
    expect(arenaFor(7)).toBe(arenaFor(7 + ARENAS.length));
  });
});

describe('pillars block movement', () => {
  it('stop a player walking into one at its edge', () => {
    const p = { x: P.x - 20, y: P.y + P.h / 2 };
    for (let i = 0; i < 60; i++) applyMove(p, { moveX: 1, moveY: 0, aimX: 0, aimY: 0 }, 70, pillars);
    expect(p.x).toBeCloseTo(P.x - PLAYER_RADIUS, 5);
  });
  it('let a player pushing diagonally into one slide along it', () => {
    const p = { x: P.x - 20, y: P.y + 2 };
    const ys: number[] = [];
    for (let i = 0; i < 60; i++) {
      applyMove(p, { moveX: 1, moveY: 1, aimX: 0, aimY: 0 }, 70, pillars);
      ys.push(p.y);
      expect(pillars.some((o) => overlaps(p, o))).toBe(false);
    }
    expect(ys[59]).toBeGreaterThan(ys[10] + 20);
  });
  it('change nothing without obstacles', () => {
    const a = { x: 100, y: 72 }, b = { x: 100, y: 72 };
    applyMove(a, { moveX: 1, moveY: 0, aimX: 0, aimY: 0 }, 70);
    applyMove(b, { moveX: 1, moveY: 0, aimX: 0, aimY: 0 }, 70, []);
    expect(a).toEqual(b);
  });
});

describe('pillars stop bullets', () => {
  it('a bullet that hits one is gone', () => {
    let bs = [bullet({ x: P.x - 10, y: P.y + P.h / 2, vx: 140 })];
    for (let i = 0; i < 10; i++) bs = moveBullets(bs, pillars);
    expect(bs).toHaveLength(0);
  });
  it('a bouncing bullet fired point-blank at one reflects once and leaves', () => {
    let bs = [bullet({ x: P.x - 3, y: P.y + P.h / 2, vx: 140, bounces: 1 })];
    for (let i = 0; i < 3; i++) bs = moveBullets(bs, pillars);
    expect(bs).toHaveLength(1);
    expect(bs[0].vx).toBeLessThan(0);
    expect(bs[0].bounces).toBe(0);
    expect(bs[0].x).toBeLessThan(P.x);
  });
});

describe('duels on an arena', () => {
  it('keep both players out of the pillars', () => {
    const sim = createDuel([{ id: 'a', stats: DEFAULT_STATS }, { id: 'b', stats: DEFAULT_STATS }], pillars);
    expect(sim.obstacles).toBe(pillars);
    const [a] = sim.players;
    a.x = P.x - 20;
    a.y = P.y + P.h / 2;
    for (let i = 0; i < 60; i++) stepDuel(sim, { a: { moveX: 1, moveY: 0, aimX: 0, aimY: 0 }, b: undefined });
    expect(pillars.some((o) => overlaps(a, o))).toBe(false);
  });
});
