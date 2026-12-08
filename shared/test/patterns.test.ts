import { describe, it, expect } from 'vitest';
import { createRoom, DEFAULT_STATS, PLAYER_RADIUS, ROOM_H, ROOM_W, TILE, ENEMY_SHOT_RADIUS, ENEMY_SHOT_RANGE, TICK_RATE, type RoomState } from '../src/index';
import { EDGE_SPAWN, MAX_ENEMY_BULLETS, aimOf, fan, rain, ring, shot, stepEnemyBullets, wall } from '../src/patterns';

/** An empty room with the player tucked in the top-left corner, out of the way. */
const room = (): RoomState => {
  const s = createRoom(7, DEFAULT_STATS);
  s.enemies = [];
  s.player.x = 24;
  s.player.y = 24;
  return s;
};
const middle = { x: ROOM_W / 2, y: ROOM_H / 2 };
const degrees = (vx: number, vy: number) => Math.round((((Math.atan2(vy, vx) * 180) / Math.PI) + 360) % 360 * 10) / 10;
const run = (s: RoomState, ticks: number) => { for (let i = 0; i < ticks; i++) stepEnemyBullets(s, []); };

describe('shot', () => {
  it('fires a plain monster bullet at the given speed and angle, living as long as its range allows', () => {
    const s = room();
    const b = shot(s, middle, Math.PI / 2, { speed: 60 })!;
    expect(b).toMatchObject({ x: middle.x, y: middle.y, radius: ENEMY_SHOT_RADIUS, damage: 1, pierce: 0 });
    expect(b.vx).toBeCloseTo(0, 6);
    expect(b.vy).toBeCloseTo(60, 6);
    expect(b.ttl).toBe(Math.round((ENEMY_SHOT_RANGE / 60) * TICK_RATE));
    expect(s.enemyBullets).toEqual([b]);
  });
  it('carries its look and its size', () => {
    const s = room();
    expect(shot(s, middle, 0, { speed: 50, look: 'ember', r: 4.5 })).toMatchObject({ look: 'ember', radius: 4.5 });
  });
  it('is dropped once the room holds the most bullets it keeps', () => {
    const s = room();
    for (let i = 0; i < MAX_ENEMY_BULLETS + 50; i++) shot(s, middle, 0, { speed: 50 });
    expect(s.enemyBullets).toHaveLength(MAX_ENEMY_BULLETS);
    expect(shot(s, middle, 0, { speed: 50 })).toBeNull();
  });
  it('never appears on top of the player', () => {
    const s = room();
    expect(shot(s, { x: s.player.x + 5, y: s.player.y }, 0, { speed: 50 })).toBeNull();
    expect(shot(s, { x: s.player.x + 20, y: s.player.y }, 0, { speed: 50 })).not.toBeNull();
  });
});

describe('shapes', () => {
  it('a ring spreads its bullets evenly, starting at the offset', () => {
    const s = room();
    ring(s, middle, 8, Math.PI / 8, { speed: 50 });
    expect(s.enemyBullets.map((b) => degrees(b.vx, b.vy)).sort((a, b) => a - b)).toEqual([22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5]);
  });
  it('a fan is centred on its aim', () => {
    const s = room();
    fan(s, middle, Math.PI / 2, 5, 0.2, { speed: 50 });
    const angles = s.enemyBullets.map((b) => Math.atan2(b.vy, b.vx));
    expect(angles.map((a) => Math.round((a - Math.PI / 2) * 100) / 100)).toEqual([-0.4, -0.2, 0, 0.2, 0.4]);
  });
  it('a wall crosses the room in its direction, leaves its holes, and starts at the edge it comes from', () => {
    const s = room();
    s.player.x = 200;
    s.player.y = 130;
    wall(s, 'right', [60], 40, 14, { speed: 50 });
    const bullets = s.enemyBullets;
    expect(bullets.length).toBeGreaterThan(4);
    for (const b of bullets) {
      expect(b.vx).toBeCloseTo(50, 6);
      expect(b.vy).toBeCloseTo(0, 6);
      expect(b.x).toBe(EDGE_SPAWN);
      expect(Math.abs(b.y - 60)).toBeGreaterThanOrEqual(20);
    }
    // Spaced evenly all down the room except across the hole.
    const ys = bullets.map((b) => b.y).sort((a, b) => a - b);
    expect(Math.max(...ys)).toBeGreaterThan(ROOM_H - TILE - 14);
    expect(Math.min(...ys)).toBeLessThan(TILE + 14);
    // Each one lives long enough to cross the whole room.
    expect(bullets[0].ttl).toBeGreaterThanOrEqual(Math.round(((ROOM_W - TILE) / 50) * TICK_RATE) - 2);
  });
  it('rain falls from the top edge at each given x', () => {
    const s = room();
    rain(s, [60, 100, 180], { speed: 50 });
    expect(s.enemyBullets.map((b) => b.x)).toEqual([60, 100, 180]);
    for (const b of s.enemyBullets) {
      expect(b.vy).toBeCloseTo(50, 6);
      expect(b.y).toBe(EDGE_SPAWN);
    }
  });
});

describe('bullets born in a wall', () => {
  /** The nearest a player can stand to the top wall. */
  const hugging = (s: RoomState, x: number) => { s.player.x = x; s.player.y = TILE + PLAYER_RADIUS; };
  it('come out of it instead of dying there, and the walls count once they are inside', () => {
    const s = room();
    const b = shot(s, { x: 120, y: EDGE_SPAWN }, Math.PI / 2, { speed: 48, r: 4 })!;
    expect(b.emerge).toBe(true);
    run(s, 4);
    expect(s.enemyBullets).toHaveLength(1);
    run(s, 30);
    expect(s.enemyBullets[0].emerge).toBeUndefined();
    expect(s.enemyBullets[0].y).toBeGreaterThan(TILE);
    // Fired from the middle of the room, a bullet is not "born in a wall".
    expect(shot(s, middle, 0, { speed: 40 })!.emerge).toBeUndefined();
  });
  it('rain hits a player pressed against the wall right under it', () => {
    const s = room();
    hugging(s, 120);
    rain(s, [120], { speed: 48, r: 3 });
    expect(s.enemyBullets).toHaveLength(1);
    let reached = false;
    for (let i = 0; i < 40 && !reached; i++) {
      stepEnemyBullets(s, []);
      const b = s.enemyBullets[0];
      reached = b !== undefined && Math.hypot(b.x - s.player.x, b.y - s.player.y) < b.radius + PLAYER_RADIUS;
    }
    expect(reached).toBe(true);
  });
  it('a wall of bullets drops none of its bullets when the player stands at its edge', () => {
    const open = room();
    wall(open, 'down', [], 0, 14, { speed: 50 });
    const pressed = room();
    hugging(pressed, 120);
    wall(pressed, 'down', [], 0, 14, { speed: 50 });
    expect(pressed.enemyBullets).toHaveLength(open.enemyBullets.length);
  });
  it('a bullet fired outward from a wall never comes back in', () => {
    const s = room();
    shot(s, { x: 120, y: EDGE_SPAWN }, -Math.PI / 2, { speed: 48, r: 3 });
    run(s, 200);
    expect(s.enemyBullets).toHaveLength(0);
  });
});

describe('what a bullet can do on its way', () => {
  it('speeds up until its top speed', () => {
    const s = room();
    shot(s, { x: 20, y: middle.y }, 0, { speed: 40, accel: 60, vmax: 100, range: 400 });
    run(s, 15);
    expect(Math.hypot(s.enemyBullets[0].vx, s.enemyBullets[0].vy)).toBeCloseTo(70, 3);
    run(s, 20);
    expect(Math.hypot(s.enemyBullets[0].vx, s.enemyBullets[0].vy)).toBeCloseTo(100, 3);
  });
  it('curves, turning back the other way every `flip` ticks', () => {
    const s = room();
    shot(s, middle, 0, { speed: 60, curve: 1.2, flip: 10, range: 300 });
    run(s, 9);
    const first = Math.atan2(s.enemyBullets[0].vy, s.enemyBullets[0].vx);
    expect(first).toBeCloseTo(9 * 1.2 / TICK_RATE, 3);
    run(s, 12);
    expect(Math.atan2(s.enemyBullets[0].vy, s.enemyBullets[0].vx)).toBeLessThan(first);
  });
  it('bounces off a wall as many times as it is given, then ends there', () => {
    const s = room();
    shot(s, { x: ROOM_W - TILE - 20, y: middle.y }, 0, { speed: 90, bounces: 1, range: 600 });
    run(s, 20);
    expect(s.enemyBullets).toHaveLength(1);
    expect(s.enemyBullets[0].vx).toBeLessThan(0);
    run(s, 200);
    expect(s.enemyBullets).toHaveLength(0);
  });
});

describe('hold', () => {
  it('hangs still for its ticks, then flies at where the player stands', () => {
    const s = room();
    s.player.x = 200;
    s.player.y = 100;
    shot(s, { x: 100, y: 100 }, 0, { speed: 80, hold: 10 });
    run(s, 9);
    expect(s.enemyBullets[0]).toMatchObject({ x: 100, y: 100, vx: 0, vy: 0 });
    // The player moves before it goes: it flies at where they are by then.
    s.player.x = 100;
    s.player.y = 40;
    run(s, 1);
    const b = s.enemyBullets[0];
    expect(b.hold).toBeUndefined();
    expect(b.vx).toBeCloseTo(0, 5);
    expect(b.vy).toBeCloseTo(-80, 5);
  });
  it('lives for its range after it goes, not only the time it hung', () => {
    const s = room();
    shot(s, { x: 100, y: 100 }, 0, { speed: 80, hold: 40 });
    expect(s.enemyBullets[0].ttl).toBe(Math.round((ENEMY_SHOT_RANGE / 80) * TICK_RATE) + 40);
  });
});

describe('fuse', () => {
  it('bursts into its shards where it ends, all round', () => {
    const s = room();
    shot(s, middle, 0, { speed: 60, fuse: { ticks: 10, shards: 6, speed: 50 }, look: 'bone' });
    run(s, 9);
    expect(s.enemyBullets).toHaveLength(1);
    run(s, 1);
    expect(s.enemyBullets).toHaveLength(6);
    const at = { x: middle.x + (60 / TICK_RATE) * 10, y: middle.y };
    for (const b of s.enemyBullets) {
      expect(b.x).toBeCloseTo(at.x, 5);
      expect(b.y).toBeCloseTo(at.y, 5);
      expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(50, 5);
      expect(b.look).toBe('bone');
    }
    expect(s.enemyBullets.map((b) => degrees(b.vx, b.vy)).sort((a, b) => a - b)).toEqual([0, 60, 120, 180, 240, 300]);
  });
  it('bursts into a fan when it has an arc', () => {
    const s = room();
    shot(s, middle, 0, { speed: 60, fuse: { ticks: 5, shards: 3, speed: 50, arc: 1 } });
    run(s, 5);
    expect(s.enemyBullets.map((b) => Math.round(Math.atan2(b.vy, b.vx) * 10) / 10)).toEqual([-0.5, 0, 0.5]);
  });
  it('bursts at a wall too, with its shards inside the room', () => {
    const s = room();
    shot(s, { x: ROOM_W - TILE - 10, y: middle.y }, 0, { speed: 90, fuse: { ticks: 100, shards: 4, speed: 50 } });
    run(s, 3);
    expect(s.enemyBullets).toHaveLength(4);
    for (const b of s.enemyBullets) expect(b.x).toBeLessThanOrEqual(ROOM_W - TILE - 3 + 1e-9);
  });
  it('a shard does not burst again', () => {
    const s = room();
    shot(s, middle, 0, { speed: 60, fuse: { ticks: 3, shards: 4, speed: 40 } });
    run(s, 3);
    expect(s.enemyBullets.every((b) => b.fuse === undefined)).toBe(true);
  });
});

describe('the way to aim', () => {
  it('aimOf points from one place to another', () => {
    expect(aimOf({ x: 0, y: 0 }, { x: 0, y: 10 })).toBeCloseTo(Math.PI / 2, 9);
    expect(aimOf({ x: 5, y: 5 }, { x: 0, y: 5 })).toBeCloseTo(Math.PI, 9);
  });
});
