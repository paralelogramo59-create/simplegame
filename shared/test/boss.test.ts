import { describe, it, expect } from 'vitest';
import {
  createRoom, step, spawnEnemy, DEFAULT_STATS, ENEMY, TILE, ROOM_W,
  type RoomState,
} from '../src/index';

const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const room = (px: number, py: number): RoomState => {
  const s = createRoom(7, DEFAULT_STATS);
  s.enemies = [];
  s.player.x = px;
  s.player.y = py;
  s.player.invuln = 100000;
  return s;
};
const run = (s: RoomState, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, idle, DEFAULT_STATS);
};

describe('charger', () => {
  it('rests, winds up, then dashes 70 px toward where the player was', () => {
    const s = room(180, 72);
    const c = spawnEnemy(s, 'charger', 60, 72);
    run(s, 40);
    s.player.x = 60;
    s.player.y = 120;
    run(s, 18);
    expect(c.x).toBe(60);
    run(s, 1);
    expect(c.x).toBeCloseTo(60 + ENEMY.charger.speed / 30, 5);
    run(s, 13);
    expect(c.x).toBeCloseTo(130, 5);
    expect(c.y).toBeCloseTo(72, 5);
    run(s, 8);
    expect(c.x).toBeCloseTo(130, 5);
    expect(c.phase).toBe(0);
  });
  it('stops its dash at a wall', () => {
    const s = room(219, 72);
    const c = spawnEnemy(s, 'charger', 200, 72);
    run(s, 72);
    expect(c.x).toBe(ROOM_W - TILE - ENEMY.charger.radius);
    expect(c.phase).toBe(0);
  });
});

describe('review fixes', () => {
  it('puddles and pending blobs vanish the moment the big zombie dies, even with summons alive', () => {
    const s = room(120, 72);
    const z = spawnEnemy(s, 'bigZombie', 40, 40);
    spawnEnemy(s, 'tinyZombie', 200, 120);
    s.hazards.push({ id: 900, kind: 'puddle', x: 120, y: 72, radius: 12, warn: 0, ttl: 180, damage: 1 });
    s.hazards.push({ id: 901, kind: 'spit', x: 100, y: 72, radius: 12, warn: 10, ttl: 1, damage: 0 });
    // On its last legs: a boss at one hit point is in its last stage, which its script has entered (and whose pause is over).
    z.hp = 1;
    z.enraged = true;
    z.lastStand = true;
    z.bs = { i: -1, t: -1, rest: 1e9, stage: 3, roar: false, a: 0 };
    s.bullets.push({ id: 902, x: z.x, y: z.y, vx: 0, vy: 0, ttl: 5, radius: 2, damage: 1, pierce: 0, hits: [] });
    s.player.invuln = 0;
    step(s, idle, DEFAULT_STATS);
    expect(s.hazards).toEqual([]);
    expect(s.player.hp).toBe(6);
  });
});
