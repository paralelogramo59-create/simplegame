import { describe, it, expect } from 'vitest';
import {
  createRoom, step, spawnEnemy, rand, DEFAULT_STATS, ENEMY, TILE, ROOM_W, ROOM_H,
  ENEMY_SHOT_SPEED, ENEMY_SHOT_RADIUS,
  type RoomState,
} from '../src/index';

const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const emptyRoom = (): RoomState => {
  const s = createRoom(7, DEFAULT_STATS);
  s.enemies = [];
  return s;
};
const run = (s: RoomState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, idle, DEFAULT_STATS);
};

describe('rand', () => {
  it('repeats for equal states and advances the state', () => {
    const a = { rng: 42 }, b = { rng: 42 };
    const xs = [rand(a), rand(a), rand(a)];
    expect([rand(b), rand(b), rand(b)]).toEqual(xs);
    expect(a.rng).not.toBe(42);
    xs.forEach((x) => { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); });
  });
});

describe('spawnEnemy', () => {
  it('uses the kind table and room ids', () => {
    const s = emptyRoom();
    const id = s.nextId;
    const e = spawnEnemy(s, 'shooter', 50, 50);
    expect(e).toMatchObject({ id, kind: 'shooter', x: 50, y: 50, hp: ENEMY.shooter.hp });
    expect(s.enemies).toContain(e);
    expect(s.nextId).toBe(id + 1);
  });
});

describe('grace', () => {
  it('freezes enemies for grace ticks', () => {
    const s = emptyRoom();
    spawnEnemy(s, 'chaser', 200, 72);
    s.grace = 15;
    run(s, 15);
    expect(s.enemies[0].x).toBe(200);
    run(s, 1);
    expect(s.enemies[0].x).toBeLessThan(200);
  });
});

describe('shooter', () => {
  it('fires on tick 30 and every 60 ticks after', () => {
    const s = emptyRoom();
    s.player.invuln = 100000;
    spawnEnemy(s, 'shooter', 60, 72);
    const before = s.nextId;
    run(s, 29);
    expect(s.nextId).toBe(before);
    run(s, 1);
    expect(s.nextId).toBe(before + 1);
    run(s, 59);
    expect(s.nextId).toBe(before + 1);
    run(s, 1);
    expect(s.nextId).toBe(before + 2);
  });
  it('aims at the player at enemy shot speed', () => {
    const s = emptyRoom();
    spawnEnemy(s, 'shooter', 60, 72);
    run(s, 30);
    const b = s.enemyBullets[0];
    expect(b.vx).toBeCloseTo(ENEMY_SHOT_SPEED, 3);
    expect(b.vy).toBeCloseTo(0, 3);
    expect(b.radius).toBe(ENEMY_SHOT_RADIUS);
  });
});

describe('enemy bullets', () => {
  const shotAt = (s: RoomState) => s.enemyBullets.push({
    id: s.nextId++, x: s.player.x + 5, y: s.player.y, vx: 0, vy: 0, ttl: 10,
    radius: ENEMY_SHOT_RADIUS, damage: 1, pierce: 0, hits: [],
  });
  it('deal one damage and disappear on touch', () => {
    const s = emptyRoom();
    shotAt(s);
    run(s, 1);
    expect(s.player.hp).toBe(5);
    expect(s.enemyBullets).toHaveLength(0);
  });
  it('deal no damage during invulnerability but still disappear', () => {
    const s = emptyRoom();
    shotAt(s);
    run(s, 1);
    shotAt(s);
    run(s, 1);
    expect(s.player.hp).toBe(5);
    expect(s.enemyBullets).toHaveLength(0);
  });
});

describe('bat', () => {
  it('flies at bat speed and stays inside the walls', () => {
    const s = emptyRoom();
    s.player.invuln = 100000;
    const bat = spawnEnemy(s, 'bat', 60, 40);
    const r = ENEMY.bat.radius;
    for (let i = 0; i < 300; i++) {
      step(s, idle, DEFAULT_STATS);
      expect(Math.hypot(bat.vx, bat.vy)).toBeCloseTo(ENEMY.bat.speed, 5);
      expect(bat.x).toBeGreaterThanOrEqual(TILE + r);
      expect(bat.x).toBeLessThanOrEqual(ROOM_W - TILE - r);
      expect(bat.y).toBeGreaterThanOrEqual(TILE + r);
      expect(bat.y).toBeLessThanOrEqual(ROOM_H - TILE - r);
    }
  });
  it('turns when its timer runs out', () => {
    const s = emptyRoom();
    s.player.x = 30;
    s.player.y = 30;
    const bat = spawnEnemy(s, 'bat', 150, 72);
    bat.vx = ENEMY.bat.speed;
    bat.vy = 0;
    bat.timer = 1;
    step(s, idle, DEFAULT_STATS);
    expect([bat.vx, bat.vy]).not.toEqual([ENEMY.bat.speed, 0]);
    expect(Math.hypot(bat.vx, bat.vy)).toBeCloseTo(ENEMY.bat.speed, 5);
  });
});
