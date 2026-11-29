import { describe, it, expect } from 'vitest';
import {
  createRoom, step, spawnEnemy, rand, isBoss, DEFAULT_STATS, ENEMY, TILE, ROOM_W, ROOM_H, PLAYER_RADIUS,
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

describe('crowding', () => {
  const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

  it('keeps chasers walking at the player from piling onto each other', () => {
    const s = emptyRoom();
    s.player.x = 200;
    s.player.y = 72;
    const a = spawnEnemy(s, 'chaser', 40, 70);
    const b = spawnEnemy(s, 'chaser', 40, 74);
    const c = spawnEnemy(s, 'chaser', 42, 72);
    run(s, 60);
    for (const [p, q] of [[a, b], [a, c], [b, c]]) expect(gap(p, q)).toBeGreaterThanOrEqual(2 * ENEMY.chaser.radius - 0.5);
  });

  it('pushes a walker off a shooter, which stays where it stands', () => {
    const s = emptyRoom();
    s.player.x = 200;
    s.player.y = 74;
    const shooter = spawnEnemy(s, 'shooter', 100, 72);
    const chaser = spawnEnemy(s, 'chaser', 60, 72);
    for (let i = 0; i < 90; i++) {
      step(s, idle, DEFAULT_STATS);
      expect(gap(chaser, shooter)).toBeGreaterThanOrEqual(ENEMY.chaser.radius + ENEMY.shooter.radius - 0.01);
    }
    expect([shooter.x, shooter.y]).toEqual([100, 72]);
  });

  it('splits two walkers that stand on the same spot, inside the walls', () => {
    const s = emptyRoom();
    const a = spawnEnemy(s, 'chaser', TILE + 6, 72);
    const b = spawnEnemy(s, 'chaser', TILE + 6, 72);
    run(s, 1);
    expect(gap(a, b)).toBeGreaterThan(0);
    for (const e of [a, b]) expect(e.x).toBeGreaterThanOrEqual(TILE + ENEMY.chaser.radius);
  });

  const CROWD = [[30, 30], [30, 114], [210, 30], [210, 114], [30, 72], [34, 74]];

  it('never pushes a member of a crowd onto the player', () => {
    const s = emptyRoom();
    s.player.x = 120;
    s.player.y = 72;
    s.player.invuln = 10_000;
    const crowd = CROWD.map(([x, y]) => spawnEnemy(s, 'chaser', x, y));
    for (let i = 0; i < 150; i++) {
      step(s, idle, DEFAULT_STATS);
      for (const e of crowd) expect(gap(e, s.player)).toBeGreaterThanOrEqual(ENEMY.chaser.radius + PLAYER_RADIUS - 1 - 0.01);
    }
  });

  it('still hurts the player it surrounds, once per invulnerability', () => {
    const s = emptyRoom();
    s.player.x = 120;
    s.player.y = 72;
    s.player.hp = 100;
    for (const [x, y] of CROWD) spawnEnemy(s, 'chaser', x, y);
    run(s, 300);
    // About 3 s to arrive, then one hit per second of invulnerability.
    expect(s.player.hp).toBeLessThanOrEqual(100 - 5);
  });

  it('lets bats fly over other enemies', () => {
    const s = emptyRoom();
    s.player.x = 200;
    s.player.y = 120;
    const chaser = spawnEnemy(s, 'chaser', 60, 72);
    const bat = spawnEnemy(s, 'bat', 60, 72);
    bat.vx = 0;
    bat.vy = 0;
    bat.timer = 100;
    run(s, 1);
    expect([bat.x, bat.y]).toEqual([60, 72]);
    expect(chaser.x).not.toBe(60);
  });
});

describe('new enemies', () => {
  const near = (s: RoomState) => { s.player.x = 200; s.player.y = 72; s.player.invuln = 100000; return s; };
  it('skeleton fires a 3-shot spread every 60 ticks', () => {
    const s = near(emptyRoom());
    spawnEnemy(s, 'skeleton', 60, 72);
    run(s, 59);
    expect(s.enemyBullets).toHaveLength(0);
    run(s, 1);
    expect(s.enemyBullets).toHaveLength(3);
    const lastId = Math.max(...s.enemyBullets.map((b) => b.id));
    run(s, 59);
    expect(s.enemyBullets.filter((b) => b.id > lastId)).toHaveLength(0);
    run(s, 1);
    expect(s.enemyBullets.filter((b) => b.id > lastId)).toHaveLength(3);
  });
  it('skeleton moves sideways to the player, not toward it', () => {
    const s = near(emptyRoom());
    const sk = spawnEnemy(s, 'skeleton', 60, 72);
    const before = Math.hypot(s.player.x - sk.x, s.player.y - sk.y);
    run(s, 20);
    expect(Math.abs(sk.y - 72)).toBeGreaterThan(10);
    expect(Math.hypot(s.player.x - sk.x, s.player.y - sk.y)).toBeGreaterThanOrEqual(before - 0.5);
  });
  it('tiny zombie is weak and fast', () => {
    expect(ENEMY.tinyZombie).toMatchObject({ hp: 1, speed: 60 });
  });
  it('masked orc moves twice as fast once below half health', () => {
    const s = near(emptyRoom());
    const orc = spawnEnemy(s, 'orc', 40, 72);
    run(s, 30);
    const slow = orc.x - 40;
    orc.hp = ENEMY.orc.hp / 2;
    const x0 = orc.x;
    run(s, 30);
    expect(orc.enraged).toBe(true);
    expect(orc.x - x0).toBeCloseTo(slow * 2, 0);
  });
  it('pumpkin bursts into a ring of 6 shots when it dies', () => {
    const s = near(emptyRoom());
    const pk = spawnEnemy(s, 'pumpkin', 60, 72);
    pk.hp = 1;
    s.bullets.push({ id: s.nextId++, x: 60, y: 72, vx: 0, vy: 0, ttl: 5, radius: 2, damage: 1, pierce: 0, hits: [] });
    run(s, 1);
    expect(s.enemies).toHaveLength(0);
    expect(s.enemyBullets).toHaveLength(6);
  });
});
