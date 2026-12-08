import { describe, it, expect } from 'vitest';
import {
  createRoom, createDuel, spawnEnemy, step, stepDuel, DEFAULT_STATS, ROCKET_BLAST, ROCKET_START, SHATTER, WAVE_SHOVE, ENEMY_SHOT_SPEED,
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
const still = (room: RoomState, dx: number, dy = 0, hp = 20) => {
  const e = spawnEnemy(room, 'shooter', room.player.x + dx, room.player.y + dy);
  e.hp = hp;
  e.timer = 1e9;
  return e;
};

describe('foguete (rocket)', () => {
  it('starts slow and speeds up', () => {
    const room = quiet();
    const s = stats({ shot: 'foguete', fireDelay: 100 });
    step(room, east, s);
    const v0 = Math.hypot(room.bullets[0].vx, room.bullets[0].vy);
    // One tick of acceleration has already happened.
    expect(v0).toBeGreaterThan(s.shotSpeed * ROCKET_START - 1);
    expect(v0).toBeLessThan(s.shotSpeed * 0.65);
    for (let i = 0; i < 15; i++) step(room, idle, s);
    expect(Math.hypot(room.bullets[0].vx, room.bullets[0].vy)).toBeGreaterThan(v0 * 1.8);
  });
  it('blasts a wide circle around the first monster it touches', () => {
    const room = quiet();
    const hit = still(room, 50);
    const side = still(room, 50, ROCKET_BLAST - 2);
    const far = still(room, 50, ROCKET_BLAST + 30);
    const s = stats({ shot: 'foguete', fireDelay: 200 });
    step(room, east, s);
    for (let i = 0; i < 60; i++) step(room, idle, s);
    expect(hit.hp).toBeLessThan(20);
    expect(side.hp).toBeLessThan(20);
    expect(far.hp).toBe(20);
    expect(room.bullets).toHaveLength(0);
  });
  it('burns what its blast reaches when the build burns', () => {
    const room = quiet();
    const hit = still(room, 50);
    const s = stats({ shot: 'foguete', fireDelay: 200, fire: 1 });
    step(room, east, s);
    for (let i = 0; i < 60; i++) step(room, idle, s);
    expect(hit.fx?.burn ?? 0).toBeGreaterThan(0);
  });
  it('explodes at the end of its range if it hits nothing', () => {
    const room = quiet();
    const s = stats({ shot: 'foguete', fireDelay: 200, range: 40 });
    step(room, east, s);
    for (let i = 0; i < 80; i++) step(room, idle, s);
    expect(room.beams.some((b) => b.kind === 'blast') || room.bullets.length === 0).toBe(true);
    expect(room.bullets).toHaveLength(0);
  });
  it('works in a duel', () => {
    const sim = createDuel([{ id: 'a', stats: stats({ shot: 'foguete' }) }, { id: 'b', stats: stats({}) }], [], 3);
    sim.players[1].x = sim.players[0].x + 60;
    sim.players[1].y = sim.players[0].y;
    for (let i = 0; i < 90; i++) stepDuel(sim, { a: east });
    expect(sim.players[1].hp).toBeLessThan(6);
  });
});

describe('rocket range', () => {
  it('covers about the shot range, not less', () => {
    const room = quiet();
    room.player.x = 20;
    const s = stats({ shot: 'foguete', fireDelay: 300, range: 100 });
    step(room, east, s);
    const startX = room.bullets[0].x;
    let lastX = startX;
    for (let i = 0; i < 120 && room.bullets.length > 0; i++) {
      lastX = room.bullets[0].x;
      step(room, idle, s);
    }
    expect(lastX - startX).toBeGreaterThan(90);
    expect(lastX - startX).toBeLessThan(125);
  });
});

describe('onda (sound wave)', () => {
  it('is big, slow and goes through monsters, hitting each once', () => {
    const room = quiet();
    const a = still(room, 40), b = still(room, 70);
    const s = stats({ shot: 'onda', fireDelay: 300 });
    step(room, east, s);
    const w = room.bullets[0];
    expect(w.radius).toBeGreaterThanOrEqual(7);
    expect(w.pierce).toBe(1);
    for (let i = 0; i < 60; i++) step(room, idle, s);
    expect(a.hp).toBeLessThan(20);
    expect(b.hp).toBeLessThan(20);
    expect(20 - a.hp).toBeLessThan(1);
  });
  it('shoves what it hits, even with no knock stat', () => {
    const room = quiet();
    const hit = still(room, 40);
    const x0 = hit.x;
    const s = stats({ shot: 'onda', fireDelay: 300 });
    step(room, east, s);
    for (let i = 0; i < 40; i++) step(room, idle, s);
    expect(hit.x - x0).toBeGreaterThan(WAVE_SHOVE);
  });
  it('wipes monster bullets it rolls over', () => {
    const room = quiet();
    const s = stats({ shot: 'onda', fireDelay: 300 });
    step(room, east, s);
    room.enemyBullets.push({ id: room.nextId++, x: room.player.x + 40, y: room.player.y, vx: -ENEMY_SHOT_SPEED, vy: 0, ttl: 100, radius: 3, damage: 1, pierce: 0, hits: [] });
    for (let i = 0; i < 30; i++) step(room, idle, s);
    expect(room.enemyBullets).toHaveLength(0);
    expect(room.player.hp).toBe(6);
  });
  it('wipes the rival\'s bullets in a duel, not its own', () => {
    const sim = createDuel([{ id: 'a', stats: stats({ shot: 'onda' }) }, { id: 'b', stats: stats({}) }], [], 3);
    sim.players[1].x = 200;
    sim.players[1].y = 20;
    stepDuel(sim, { a: east });
    sim.bullets.push({ id: 900, x: sim.players[0].x + 25, y: sim.players[0].y, vx: -100, vy: 0, ttl: 100, radius: 2, damage: 1, pierce: 0, hits: [], owner: 'b' });
    for (let i = 0; i < 20; i++) stepDuel(sim, { a: idle });
    expect(sim.bullets.some((b) => b.owner === 'b')).toBe(false);
    expect(sim.players[0].hp).toBe(6);
  });
  it('shatters a frozen monster like a blast', () => {
    const room = quiet();
    const hit = still(room, 40, 0, 20);
    hit.fx = { frozen: 200 };
    const s = stats({ shot: 'onda', fireDelay: 300 });
    step(room, east, s);
    for (let i = 0; i < 40; i++) step(room, idle, s);
    // A wave does 0.7: a normal hit takes 0.7, a shatter takes SHATTER times that.
    expect(20 - hit.hp).toBeCloseTo(0.7 * SHATTER);
  });
});
