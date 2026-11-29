import { describe, it, expect } from 'vitest';
import {
  computeStats, createRoom, createDuel, step, stepDuel, stepHazards, spawnEnemy, moveBullets, steerBullets, hurt, tickShield,
  DEFAULT_STATS, DT, HOMING_RANGE, HOMING_TURN, SHIELD_RECHARGE, ROOM_W, TILE,
  type Bullet, type ItemId, type RoomState, type Stats,
} from '../src/index';

const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const bullet = (over: Partial<Bullet> = {}): Bullet =>
  ({ id: 1, x: 120, y: 72, vx: 0, vy: 0, ttl: 100, radius: 2, damage: 1, pierce: 0, hits: [], ...over });
const angle = (b: Bullet) => Math.atan2(b.vy, b.vx);
const withItems = (items: ItemId[]): Stats => computeStats(DEFAULT_STATS, items);

describe('new items', () => {
  it('have the stats the design gives them', () => {
    expect(withItems(['ricochete']).bounce).toBe(1);
    expect(withItems(['teleguiado']).homing).toBe(1);
    expect(withItems(['escudo']).shield).toBe(1);
    expect(withItems(['vampiro']).vampire).toBe(1);
    expect(withItems(['martelo'])).toMatchObject({ damage: 2, fireDelay: 14 });
    expect(withItems(['arco'])).toMatchObject({ shotSpeed: 220, fireDelay: 13 });
    expect(withItems(['arco']).damage).toBeCloseTo(1.3);
    expect(withItems(['pocaoAzul'])).toMatchObject({ speed: 82, fireDelay: 8 });
    expect(withItems(['pocaoVerde'])).toMatchObject({ maxHp: 10, speed: 58 });
  });
  it('are never strictly worse than the old item closest to them', () => {
    const verde = withItems(['pocaoVerde']), coracao = withItems(['coracao']);
    expect(verde.maxHp).toBeGreaterThan(coracao.maxHp);
    const arco = withItems(['arco']), estilingue = withItems(['estilingue']);
    expect(arco.shotSpeed).toBeGreaterThan(estilingue.shotSpeed);
    expect(arco.damage).toBeGreaterThan(estilingue.damage);
  });
  it('cap abilities at one', () => {
    expect(withItems(['escudo', 'escudo']).shield).toBe(1);
  });
});

describe('Ricochete', () => {
  it('bounces off a wall once, then dies at the next', () => {
    let bs = [bullet({ x: ROOM_W - TILE - 4, vx: 140, bounces: 1 })];
    for (let i = 0; i < 3; i++) bs = moveBullets(bs);
    expect(bs).toHaveLength(1);
    expect(bs[0].vx).toBeLessThan(0);
    expect(bs[0].bounces).toBe(0);
    for (let i = 0; i < 60 && bs.length; i++) bs = moveBullets(bs);
    expect(bs).toHaveLength(0);
  });
  it('a bounce + homing + pierce shot still ends with its range', () => {
    let bs = [bullet({ vx: 140, ttl: 20, bounces: 1, homing: HOMING_TURN, pierce: 1 })];
    for (let i = 0; i < 25 && bs.length; i++) {
      steerBullets(bs, () => [{ x: 120, y: 72 }]);
      bs = moveBullets(bs);
    }
    expect(bs).toHaveLength(0);
  });
});

describe('Teleguiado', () => {
  it('turns toward a target in range, at most HOMING_TURN per second', () => {
    const b = bullet({ vx: 140, homing: HOMING_TURN });
    steerBullets([b], () => [{ x: 120, y: 72 + 50 }]);
    expect(angle(b)).toBeGreaterThan(0);
    expect(angle(b)).toBeCloseTo(HOMING_TURN * DT, 5);
    expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(140, 5);
  });
  it('ignores targets farther than HOMING_RANGE', () => {
    const b = bullet({ vx: 140, homing: HOMING_TURN });
    steerBullets([b], () => [{ x: 120, y: 72 + HOMING_RANGE + 1 }]);
    expect(angle(b)).toBe(0);
  });
  it('on the floor, shots curve toward an enemy', () => {
    const s = createRoom(7, DEFAULT_STATS);
    s.enemies = [];
    spawnEnemy(s, 'shooter', 120 + 40, 72 + 30);
    const stats = withItems(['teleguiado']);
    step(s, { moveX: 0, moveY: 0, aimX: 1, aimY: 0 }, stats);
    step(s, idle, stats);
    expect(s.bullets[0].vy).toBeGreaterThan(0);
  });
});

describe('Escudo', () => {
  const shielded = () => {
    const p = createRoom(7, DEFAULT_STATS).player;
    const stats = withItems(['escudo']);
    tickShield(p, stats);
    return { p, stats };
  };
  it('blocks one hit, then recharges after SHIELD_RECHARGE ticks without hits', () => {
    const { p, stats } = shielded();
    expect(p.shield).toBe(1);
    expect(hurt(p, 2, stats)).toBe(false);
    expect(p.hp).toBe(6);
    expect(p.shield).toBe(0);
    p.invuln = 0;
    for (let i = 0; i < SHIELD_RECHARGE - 1; i++) tickShield(p, stats);
    expect(p.shield).toBe(0);
    tickShield(p, stats);
    expect(p.shield).toBe(1);
  });
  it('a hit while recharging restarts the wait', () => {
    const { p, stats } = shielded();
    hurt(p, 1, stats);
    p.invuln = 0;
    for (let i = 0; i < 100; i++) tickShield(p, stats);
    hurt(p, 1, stats);
    expect(p.hp).toBe(5);
    for (let i = 0; i < SHIELD_RECHARGE - 1; i++) tickShield(p, stats);
    expect(p.shield).toBe(0);
    tickShield(p, stats);
    expect(p.shield).toBe(1);
  });
  it('a bullet and a fire circle in the same tick: the shield takes one, invulnerability the other', () => {
    const s: RoomState = createRoom(7, DEFAULT_STATS);
    s.enemies = [];
    spawnEnemy(s, 'shooter', 30, 30);
    spawnEnemy(s, 'demon', 210, 30);
    const stats = withItems(['escudo']);
    step(s, idle, stats);
    s.player.invuln = 0;
    s.hazards.push({ id: 999, kind: 'fire', x: s.player.x, y: s.player.y, radius: 12, warn: 0, ttl: 1, damage: 2 });
    s.enemyBullets.push(bullet({ id: 998, x: s.player.x, y: s.player.y }));
    step(s, idle, stats);
    expect(s.player.hp).toBe(6);
    expect(s.player.shield).toBe(0);
  });
});

describe('Vampiro', () => {
  it('heals half a heart every 3 hits on enemies, never above max', () => {
    const s = createRoom(7, DEFAULT_STATS);
    s.enemies = [];
    const stats = withItems(['vampiro']);
    s.player.hp = 5;
    const target = spawnEnemy(s, 'shooter', 60, 30);
    target.hp = 100;
    for (let i = 0; i < 6; i++) {
      s.bullets.push(bullet({ id: 500 + i, x: 60, y: 30 }));
      step(s, idle, stats);
    }
    expect(s.player.hp).toBe(6);
  });
});

describe('abilities in the duel', () => {
  const duel = (a: Stats) => createDuel([{ id: 'a', stats: a }, { id: 'b', stats: DEFAULT_STATS }]);
  it('homing shots curve toward the rival', () => {
    const sim = duel(withItems(['teleguiado']));
    const [pa, pb] = sim.players;
    pb.x = pa.x + 40;
    pb.y = pa.y + 30;
    stepDuel(sim, { a: { moveX: 0, moveY: 0, aimX: 1, aimY: 0 }, b: idle });
    stepDuel(sim, { a: idle, b: idle });
    expect(sim.bullets[0].vy).toBeGreaterThan(0);
  });
  it('the shield blocks a rival bullet', () => {
    const sim = createDuel([{ id: 'a', stats: DEFAULT_STATS }, { id: 'b', stats: withItems(['escudo']) }]);
    const pb = sim.players[1];
    expect(pb.shield).toBe(1);
    sim.bullets.push({ ...bullet({ x: pb.x, y: pb.y }), owner: 'a' });
    stepDuel(sim, { a: idle, b: idle });
    expect(pb.hp).toBe(6);
    expect(pb.shield).toBe(0);
  });
  it('vampire heals the shooter every 3 hits on the rival', () => {
    const sim = duel(withItems(['vampiro']));
    const [pa, pb] = sim.players;
    pa.hp = 4;
    for (let i = 0; i < 3; i++) {
      pb.invuln = 0;
      sim.bullets.push({ ...bullet({ id: 700 + i, x: pb.x, y: pb.y }), owner: 'a' });
      stepDuel(sim, { a: idle, b: idle });
    }
    expect(pb.hp).toBe(3);
    expect(pa.hp).toBe(5);
  });
  it('a shield wakes up on its own on the floor once Escudo is in the build', () => {
    const s = createRoom(7, DEFAULT_STATS);
    s.enemies = [];
    spawnEnemy(s, 'shooter', 30, 30);
    step(s, idle, withItems(['escudo']));
    expect(s.player.shield).toBe(1);
    expect(stepHazards).toBeTypeOf('function');
  });
});

describe('review fixes', () => {
  it('Vampiro heals at most once every VAMPIRE_COOLDOWN ticks on the floor', () => {
    const s = createRoom(7, DEFAULT_STATS);
    s.enemies = [];
    const stats = withItems(['vampiro']);
    s.player.hp = 2;
    const target = spawnEnemy(s, 'shooter', 60, 30);
    target.hp = 1000;
    for (let i = 0; i < 30; i++) {
      s.bullets.push(bullet({ id: 600 + i, x: 60, y: 30 }));
      step(s, idle, stats);
    }
    expect(s.player.hp).toBe(3);
  });
  it('a homing shot that pierced an enemy does not turn back toward it', () => {
    const b = bullet({ x: 130, y: 72, vx: 140, homing: HOMING_TURN, pierce: 1, hits: [42] });
    steerBullets([b], () => []);
    const s = createRoom(7, DEFAULT_STATS);
    s.enemies = [];
    const e = spawnEnemy(s, 'shooter', 110, 80);
    s.bullets.push({ ...b, hits: [e.id] });
    const stats = withItems(['teleguiado', 'agulha']);
    step(s, idle, stats);
    expect(s.bullets[0].vx).toBeGreaterThan(0);
    expect(Math.abs(s.bullets[0].vy)).toBeLessThan(1e-9);
  });
});
