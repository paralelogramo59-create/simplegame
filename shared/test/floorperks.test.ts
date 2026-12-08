import { describe, it, expect } from 'vitest';
import {
  createRoom, spawnEnemy, step, orbitPoints, ORBIT_RADIUS, KILL_HEAL_EVERY, GRAZE_HEAL_EVERY, DEFAULT_STATS, ENEMY_SHOT_SPEED,
  type Input, type RoomState, type Stats,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const east: Input = { moveX: 0, moveY: 0, aimX: 1, aimY: 0 };
const stats = (s: Partial<Stats>): Stats => ({ ...DEFAULT_STATS, ...s });
const quiet = (): RoomState => {
  const room = createRoom(1, DEFAULT_STATS);
  room.enemies = [];
  return room;
};
/** A monster with one hit point standing in the line of fire, still. */
const target = (room: RoomState, dx: number, dy = 0, hp = 1) => {
  const e = spawnEnemy(room, 'orc', room.player.x + dx, room.player.y + dy);
  e.hp = hp;
  e.timer = 1e9;
  return e;
};

describe('kills', () => {
  it('Bolo de Fubá: half a heart every few kills', () => {
    const room = quiet();
    room.player.hp = 2;
    const s = stats({ killHeal: 1, fireDelay: 4 });
    let kills = 0;
    for (let i = 0; i < 400 && kills < KILL_HEAL_EVERY; i++) {
      if (!room.enemies.some((e) => e.x > room.player.x)) {
        target(room, 40);
      }
      const before = room.enemies.length;
      step(room, east, s);
      kills += Math.max(0, before - room.enemies.length);
    }
    expect(room.player.kills).toBeGreaterThanOrEqual(KILL_HEAL_EVERY);
    expect(room.player.hp).toBeGreaterThan(2);
  });
  it('Fogos: a dead monster blasts the ones next to it', () => {
    const room = quiet();
    target(room, 40, 0, 1);
    const near = target(room, 48, 0, 5);
    const far = target(room, 100, 40, 5);
    const s = stats({ killBoom: 1, fireDelay: 100 });
    step(room, east, s);
    for (let i = 0; i < 15; i++) step(room, idle, s);
    expect(near.hp).toBeLessThan(5);
    expect(far.hp).toBe(5);
  });
  it('Gripe: a burning monster passes the fire to the ones around it when it dies', () => {
    const room = quiet();
    const dying = target(room, 40, 0, 1);
    dying.fx = { burn: 60 };
    const near = target(room, 55, 0, 9);
    const far = target(room, 110, 40, 9);
    const s = stats({ contagion: 1, fireDelay: 100 });
    step(room, east, s);
    for (let i = 0; i < 6; i++) step(room, idle, s);
    expect(near.fx?.burn).toBeGreaterThan(0);
    expect(far.fx?.burn ?? 0).toBe(0);
  });
  it('Piñata: kills drop coins, now and then', () => {
    const room = quiet();
    const s = stats({ killCoin: 1, fireDelay: 4 });
    let kills = 0;
    for (let i = 0; i < 1200; i++) {
      if (room.enemies.length === 0) target(room, 40, 0, 1);
      const before = room.enemies.length;
      step(room, east, s);
      if (room.enemies.length < before) kills++;
    }
    const coins = room.pickups.filter((p) => p.kind === 'coin').length;
    expect(kills).toBeGreaterThan(20);
    expect(coins).toBeGreaterThan(kills * 0.1);
    expect(coins).toBeLessThan(kills * 0.45);
  });
  it('a kill chain builds up the streak', () => {
    const room = quiet();
    const s = stats({ streak: 1, fireDelay: 4 });
    for (let i = 0; i < 100; i++) {
      if (room.enemies.length === 0) target(room, 40, 0, 1);
      step(room, east, s);
    }
    expect(room.player.streak).toBeGreaterThan(3);
  });
});

describe('orbit', () => {
  it('bodies circle the player at a fixed radius', () => {
    const pts = orbitPoints(10, { x: 100, y: 70 }, 3);
    expect(pts).toHaveLength(3);
    for (const p of pts) expect(Math.hypot(p.x - 100, p.y - 70)).toBeCloseTo(ORBIT_RADIUS, 5);
  });
  it('they eat monster bullets that reach them', () => {
    const room = quiet();
    const s = stats({ orbit: 3 });
    const [first] = orbitPoints(room.tick + 1, room.player, 3);
    room.enemyBullets.push({ id: room.nextId++, x: first.x, y: first.y, vx: 0, vy: 0, ttl: 50, radius: 3, damage: 1, pierce: 0, hits: [] });
    step(room, idle, s);
    expect(room.enemyBullets).toHaveLength(0);
    expect(room.player.hp).toBe(6);
  });
  it('they hurt the monsters they touch, again and again', () => {
    const room = quiet();
    const e = spawnEnemy(room, 'orc', room.player.x + ORBIT_RADIUS, room.player.y);
    e.timer = 1e9;
    const hp = e.hp;
    const s = stats({ orbit: 3 });
    for (let i = 0; i < 90; i++) step(room, idle, s);
    expect(e.hp).toBeLessThan(hp);
  });
  it('they carry the build\'s elements', () => {
    const room = quiet();
    const e = spawnEnemy(room, 'orc', room.player.x + ORBIT_RADIUS, room.player.y);
    e.timer = 1e9;
    for (let i = 0; i < 40; i++) step(room, idle, stats({ orbit: 3, fire: 1 }));
    expect(e.fx?.burn ?? 0).toBeGreaterThan(0);
  });
});

describe('graze', () => {
  /** Fires a bullet that passes just beside the player. */
  const flyBy = (room: RoomState) => {
    room.enemyBullets.push({ id: room.nextId++, x: room.player.x - 20, y: room.player.y + 8, vx: ENEMY_SHOT_SPEED, vy: 0, ttl: 60, radius: 2, damage: 1, pierce: 0, hits: [] });
  };
  it('a close call counts once per bullet', () => {
    const room = quiet();
    const s = stats({ grazeHeal: 1 });
    flyBy(room);
    for (let i = 0; i < 30; i++) step(room, idle, s);
    expect(room.player.graze).toBe(1);
    expect(room.player.hp).toBe(6);
  });
  it('heals half a heart every few close calls', () => {
    const room = quiet();
    room.player.hp = 2;
    const s = stats({ grazeHeal: 1 });
    for (let i = 0; i < GRAZE_HEAL_EVERY; i++) {
      flyBy(room);
      for (let t = 0; t < 30; t++) step(room, idle, s);
    }
    expect(room.player.hp).toBe(3);
  });
  it('boosts damage for a while', () => {
    const room = quiet();
    const s = stats({ grazeDmg: 1 });
    flyBy(room);
    for (let i = 0; i < 30; i++) step(room, idle, s);
    expect(room.player.grazeBoost).toBeGreaterThan(0);
  });
  it('sends a bolt at the nearest monster', () => {
    const room = quiet();
    const e = target(room, 50, 0, 9);
    const s = stats({ grazeShock: 1 });
    flyBy(room);
    for (let i = 0; i < 30; i++) step(room, idle, s);
    expect(e.hp).toBeLessThan(9);
  });
  it('counts when the bullet leaves the ring, not when it comes in', () => {
    const room = quiet();
    const s = stats({ grazeHeal: 1 });
    flyBy(room);
    // The bullet starts 20 px behind and 8 px beside the player: a few ticks in, it is inside the ring but has not passed.
    for (let i = 0; i < 6; i++) step(room, idle, s);
    expect(room.enemyBullets).toHaveLength(1);
    expect(room.player.graze ?? 0).toBe(0);
    for (let i = 0; i < 24; i++) step(room, idle, s);
    expect(room.player.graze).toBe(1);
  });
  it('a bullet that hits, or is stopped by invulnerability, was no close call', () => {
    const room = quiet();
    const s = stats({ grazeHeal: 1 });
    room.player.invuln = 1e9;
    for (let i = 0; i < 5; i++) {
      room.enemyBullets.push({ id: room.nextId++, x: room.player.x - 24, y: room.player.y, vx: ENEMY_SHOT_SPEED, vy: 0, ttl: 60, radius: 2, damage: 1, pierce: 0, hits: [] });
      for (let t = 0; t < 30; t++) step(room, idle, s);
    }
    expect(room.enemyBullets).toHaveLength(0);
    expect(room.player.graze ?? 0).toBe(0);
  });
  it('means nothing without a graze item', () => {
    const room = quiet();
    flyBy(room);
    for (let i = 0; i < 30; i++) step(room, idle, stats({}));
    expect(room.player.graze ?? 0).toBe(0);
  });
});
