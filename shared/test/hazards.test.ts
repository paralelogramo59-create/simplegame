import { describe, it, expect } from 'vitest';
import {
  createRoom, step, hurt, stepHazards, spawnEnemy, isBoss, generateFloor,
  BOSS_KINDS, DEFAULT_STATS, LAST_STAND_EVERY, LAST_STAND_RING, ENEMY, INVULN_TICKS, PLAYER_RADIUS,
  type Hazard, type RoomState,
} from '../src/index';

const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const room = (): RoomState => {
  const s = createRoom(7, DEFAULT_STATS);
  s.enemies = [];
  s.player.x = 120;
  s.player.y = 72;
  return s;
};
const fire = (s: RoomState, x: number, y: number): Hazard => {
  const h: Hazard = { id: s.nextId++, kind: 'fire', x, y, radius: 12, warn: 30, ttl: 1, damage: 2 };
  s.hazards.push(h);
  return h;
};

describe('hurt', () => {
  it('takes health once, then invulnerability blocks the next hit', () => {
    const p = room().player;
    expect(hurt(p, 2, DEFAULT_STATS)).toBe(true);
    expect(p.hp).toBe(4);
    expect(p.invuln).toBe(INVULN_TICKS);
    expect(hurt(p, 2, DEFAULT_STATS)).toBe(false);
    expect(p.hp).toBe(4);
  });
  it('never takes health below zero', () => {
    const p = room().player;
    p.hp = 1;
    hurt(p, 2, DEFAULT_STATS);
    expect(p.hp).toBe(0);
  });
});

describe('hazards', () => {
  it('a fire circle is harmless while it warns, then hurts once and is gone', () => {
    const s = room();
    fire(s, 120, 72);
    for (let i = 0; i < 30; i++) stepHazards(s, DEFAULT_STATS);
    expect(s.player.hp).toBe(6);
    stepHazards(s, DEFAULT_STATS);
    expect(s.player.hp).toBe(4);
    expect(s.hazards).toEqual([]);
  });
  it('misses a player just outside its radius', () => {
    const s = room();
    fire(s, 120 + 12 + PLAYER_RADIUS + 1, 72);
    for (let i = 0; i < 31; i++) stepHazards(s, DEFAULT_STATS);
    expect(s.player.hp).toBe(6);
  });
  it('disappears when the room is cleared', () => {
    const s = room();
    fire(s, 40, 40);
    step(s, idle, DEFAULT_STATS);
    expect(s.hazards).toEqual([]);
  });
});

describe('bosses', () => {
  it('are the old and new bosses and the king', () => {
    expect([...BOSS_KINDS].sort()).toEqual(['bibliotecario', 'bigZombie', 'chortBoss', 'crocodilo', 'demon', 'forjador', 'golemLivros', 'kingBoss', 'necroBoss', 'ogre', 'queenSlug', 'ratKing']);
    for (const kind of BOSS_KINDS) expect(isBoss(kind)).toBe(true);
    expect(isBoss('chaser')).toBe(false);
  });
  it('each floor picks one, and every boss shows up across floors', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      for (const phase of [1, 2, 3, 4] as const) {
        const f = generateFloor(seed, phase);
        const [spawn] = f.rooms[f.bossId].spawns;
        expect(isBoss(spawn.kind)).toBe(true);
        seen.add(spawn.kind);
      }
    }
    expect(seen.size).toBe(BOSS_KINDS.length - 1);
  });
  it('becomes enraged the tick its health drops to half', () => {
    const s = room();
    s.player.invuln = 100000;
    const boss = spawnEnemy(s, 'demon', 60, 72);
    boss.hp = ENEMY.demon.hp / 2 + 1;
    s.bullets.push({ id: s.nextId++, x: 60, y: 72, vx: 0, vy: 0, ttl: 5, radius: 2, damage: 1, pierce: 0, hits: [] });
    step(s, idle, DEFAULT_STATS);
    expect(boss.enraged).toBe(true);
  });
});

describe('the third stage', () => {
  const stage = (hpShare: number) => {
    const s = room();
    s.player.invuln = 100000;
    const boss = spawnEnemy(s, 'demon', 60, 72);
    boss.maxHp = 100;
    boss.hp = 100 * hpShare;
    boss.enraged = true;
    return { s, boss };
  };
  it('begins once a boss is down to a quarter of its health, with a burst, and not before', () => {
    const a = stage(0.4);
    step(a.s, idle, DEFAULT_STATS);
    expect(a.boss.lastStand).toBeUndefined();
    const b = stage(0.25);
    const before = b.s.enemyBullets.length;
    step(b.s, idle, DEFAULT_STATS);
    expect(b.boss.lastStand).toBe(true);
    expect(b.s.enemyBullets.length - before).toBeGreaterThanOrEqual(12);
  });
  it('keeps ringing the room with exactly one ring of shots each time its timer runs out', () => {
    const { s, boss } = stage(0.2);
    boss.timer = 1e6;
    boss.timer2 = 1e6;
    boss.timer3 = 1e6;
    step(s, idle, DEFAULT_STATS);
    expect(boss.lastStand).toBe(true);
    s.enemyBullets = [];
    boss.stand = 1;
    step(s, idle, DEFAULT_STATS);
    expect(s.enemyBullets).toHaveLength(LAST_STAND_RING);
    expect(boss.stand).toBe(LAST_STAND_EVERY);
  });
});

describe('hits taken', () => {
  it('counts only hits that land, not ones blocked by invulnerability', () => {
    const s = room();
    s.player.invuln = 0;
    hurt(s.player, 1, DEFAULT_STATS);
    hurt(s.player, 1, DEFAULT_STATS);
    expect(s.player.taken).toBe(1);
  });
});
