import { describe, it, expect } from 'vitest';
import {
  createRoom, step, spawnEnemy, DEFAULT_STATS, ENEMY, TILE, ROOM_W, BOSS_SHOTS,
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
const degrees = (vx: number, vy: number) => ((Math.atan2(vy, vx) * 180) / Math.PI + 360) % 360;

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

describe('demon', () => {
  it('fires 8 bullets 45 degrees apart on tick 75, the next burst rotated 22.5', () => {
    const s = room(120, 120);
    spawnEnemy(s, 'demon', 120, 40);
    run(s, 74);
    expect(s.enemyBullets).toHaveLength(0);
    run(s, 1);
    expect(s.enemyBullets).toHaveLength(BOSS_SHOTS);
    const first = s.enemyBullets.map((b) => Math.round(degrees(b.vx, b.vy) * 10) / 10).sort((a, b) => a - b);
    expect(first).toEqual([0, 45, 90, 135, 180, 225, 270, 315]);
    const lastId = Math.max(...s.enemyBullets.map((b) => b.id));
    run(s, 75);
    const second = s.enemyBullets.filter((b) => b.id > lastId)
      .map((b) => Math.round(degrees(b.vx, b.vy) * 10) / 10).sort((a, b) => a - b);
    expect(second).toEqual([22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5]);
  });
  it('walks toward the player', () => {
    const s = room(120, 120);
    const boss = spawnEnemy(s, 'demon', 120, 40);
    run(s, 30);
    expect(boss.y).toBeCloseTo(40 + ENEMY.demon.speed, 3);
  });
});
