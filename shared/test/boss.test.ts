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
  it('fires 8 bullets 45 degrees apart on tick 60, the next burst rotated 22.5', () => {
    const s = room(120, 120);
    spawnEnemy(s, 'demon', 120, 40);
    run(s, 59);
    expect(s.enemyBullets).toHaveLength(0);
    run(s, 1);
    expect(s.enemyBullets).toHaveLength(BOSS_SHOTS);
    const first = s.enemyBullets.map((b) => Math.round(degrees(b.vx, b.vy) * 10) / 10).sort((a, b) => a - b);
    expect(first).toEqual([0, 45, 90, 135, 180, 225, 270, 315]);
    const lastId = Math.max(...s.enemyBullets.map((b) => b.id));
    run(s, 60);
    const second = s.enemyBullets.filter((b) => b.id > lastId)
      .map((b) => Math.round(degrees(b.vx, b.vy) * 10) / 10).sort((a, b) => a - b);
    expect(second).toEqual([22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5]);
  });
  it('rains 4 warned fire circles near the player on tick 150', () => {
    const s = room(120, 72);
    spawnEnemy(s, 'demon', 60, 30);
    run(s, 149);
    expect(s.hazards).toEqual([]);
    run(s, 1);
    expect(s.hazards).toHaveLength(4);
    for (const h of s.hazards) {
      // The tick that creates a circle already counts as warning: 30 ticks in all before it lands.
      expect(h).toMatchObject({ kind: 'fire', warn: 29, radius: 12, damage: 2 });
      expect(Math.hypot(h.x - s.player.x, h.y - s.player.y)).toBeLessThanOrEqual(40);
    }
  });
  it('enraged, rains 6 circles with one exactly on the player', () => {
    const s = room(120, 72);
    const demon = spawnEnemy(s, 'demon', 60, 30);
    demon.enraged = true;
    run(s, 150);
    const rain = s.hazards.filter((h) => h.kind === 'fire');
    expect(rain).toHaveLength(6);
    expect(rain.some((h) => h.x === s.player.x && h.y === s.player.y)).toBe(true);
  });
  it('enraged, fires a 3-shot aimed volley halfway between rings', () => {
    const s = room(120, 120);
    const demon = spawnEnemy(s, 'demon', 120, 40);
    demon.enraged = true;
    run(s, 30);
    expect(s.enemyBullets).toHaveLength(3);
    for (const b of s.enemyBullets) expect(Math.abs(degrees(b.vx, b.vy) - 90)).toBeLessThan(15);
  });
  it('walks toward the player', () => {
    const s = room(120, 120);
    const boss = spawnEnemy(s, 'demon', 120, 40);
    run(s, 30);
    expect(boss.y).toBeCloseTo(40 + ENEMY.demon.speed, 3);
  });
});

describe('ogre', () => {
  const firstVolley = (s: RoomState, max = 400) => {
    for (let t = 0; t < max && s.enemyBullets.length === 0; t++) run(s, 1);
    return s.enemyBullets.length;
  };
  it('after three dashes fires a fan of 5 shots at the player', () => {
    const s = room(220, 120);
    spawnEnemy(s, 'ogre', 30, 30);
    expect(firstVolley(s)).toBe(5);
  });
  it('enraged, the fan has 7 shots', () => {
    const s = room(220, 120);
    const ogre = spawnEnemy(s, 'ogre', 30, 30);
    ogre.enraged = true;
    expect(firstVolley(s)).toBe(7);
  });
  it('leaps for 30 ticks, untouchable, then lands with a ring of 10 shots', () => {
    const s = room(220, 120);
    const ogre = spawnEnemy(s, 'ogre', 30, 30);
    ogre.timer2 = 1;
    run(s, 1);
    expect(ogre.air).toBe(true);
    const hp = ogre.hp;
    s.bullets.push({ id: s.nextId++, x: ogre.x, y: ogre.y, vx: 0, vy: 0, ttl: 3, radius: 2, damage: 1, pierce: 0, hits: [] });
    run(s, 28);
    expect(ogre.hp).toBe(hp);
    expect(ogre.air).toBe(true);
    run(s, 1);
    expect(ogre.air).toBe(false);
    expect(s.enemyBullets).toHaveLength(10);
  });
  it('lands on the player for a full heart', () => {
    const s = room(120, 72);
    s.player.invuln = 0;
    const ogre = spawnEnemy(s, 'ogre', 100, 72);
    ogre.timer2 = 1;
    run(s, 31);
    expect(s.player.hp).toBe(4);
  });
  it('enraged, leaps twice in a row', () => {
    const s = room(220, 120);
    const ogre = spawnEnemy(s, 'ogre', 30, 30);
    ogre.enraged = true;
    ogre.timer2 = 1;
    run(s, 30);
    expect(ogre.air).toBe(true);
    run(s, 1);
    expect(ogre.air).toBe(true);
    run(s, 30);
    expect(ogre.air).toBe(false);
  });
});

describe('big zombie', () => {
  const tiny = (s: RoomState) => s.enemies.filter((e) => e.kind === 'tinyZombie').length;
  it('fires 3 aimed shots every 75 ticks, 5 when enraged', () => {
    const s = room(220, 120);
    spawnEnemy(s, 'bigZombie', 30, 30);
    run(s, 75);
    expect(s.enemyBullets).toHaveLength(3);
    const t = room(220, 120);
    const z = spawnEnemy(t, 'bigZombie', 30, 30);
    z.enraged = true;
    run(t, 75);
    expect(t.enemyBullets).toHaveLength(5);
  });
  it('summons tiny zombies, never more than 4 alive, and again after one dies', () => {
    const s = room(220, 120);
    spawnEnemy(s, 'bigZombie', 30, 30);
    run(s, 150 * 6);
    expect(tiny(s)).toBe(4);
    s.enemies.splice(s.enemies.findIndex((e) => e.kind === 'tinyZombie'), 1);
    expect(tiny(s)).toBe(3);
    run(s, 150);
    expect(tiny(s)).toBe(4);
  });
  it('spits 2 warned blobs at 200 ticks that become puddles hurting 1 per window for 180 ticks', () => {
    const s = room(120, 72);
    const z = spawnEnemy(s, 'bigZombie', 30, 30);
    z.timer2 = 100000;
    run(s, 200);
    expect(s.hazards.filter((h) => h.kind === 'spit')).toHaveLength(2);
    run(s, 20);
    const puddles = s.hazards.filter((h) => h.kind === 'puddle');
    expect(puddles).toHaveLength(2);
    expect(puddles[0]).toMatchObject({ radius: 12, damage: 1 });
    s.player.invuln = 0;
    s.player.x = puddles[0].x;
    s.player.y = puddles[0].y;
    const hp = s.player.hp;
    run(s, 1);
    expect(s.player.hp).toBe(hp - 1);
    run(s, 10);
    expect(s.player.hp).toBe(hp - 1);
    s.player.invuln = 100000;
    run(s, 180);
    expect(s.hazards.filter((h) => h.kind === 'puddle')).toHaveLength(0);
  });
});

describe('review fixes', () => {
  it('a player walking straight away at 58 px/s escapes a leap that starts 20 px away', () => {
    const s = room(120, 72);
    s.player.invuln = 0;
    const ogre = spawnEnemy(s, 'ogre', 100, 72);
    ogre.timer2 = 1;
    for (let t = 0; t < 32; t++) {
      const dx = s.player.x - ogre.x, dy = s.player.y - ogre.y, d = Math.hypot(dx, dy) || 1;
      step(s, { moveX: dx / d, moveY: dy / d, aimX: 0, aimY: 0 }, { ...DEFAULT_STATS, speed: 58 });
    }
    expect(s.player.hp).toBe(6);
  });
  it('puddles and pending blobs vanish the moment the big zombie dies, even with summons alive', () => {
    const s = room(120, 72);
    const z = spawnEnemy(s, 'bigZombie', 40, 40);
    spawnEnemy(s, 'tinyZombie', 200, 120);
    s.hazards.push({ id: 900, kind: 'puddle', x: 120, y: 72, radius: 12, warn: 0, ttl: 180, damage: 1 });
    s.hazards.push({ id: 901, kind: 'spit', x: 100, y: 72, radius: 12, warn: 10, ttl: 1, damage: 0 });
    z.hp = 1;
    s.bullets.push({ id: 902, x: z.x, y: z.y, vx: 0, vy: 0, ttl: 5, radius: 2, damage: 1, pierce: 0, hits: [] });
    s.player.invuln = 0;
    step(s, idle, DEFAULT_STATS);
    expect(s.hazards).toEqual([]);
    expect(s.player.hp).toBe(6);
  });
});
