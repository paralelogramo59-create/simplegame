import { describe, it, expect } from 'vitest';
import { createRoom, step, createRng, DEFAULT_STATS } from '../src/index';

const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const aimRight = { ...idle, aimX: 1 };
const lone = (x: number, y: number, hp = 3) => {
  const s = createRoom(1, DEFAULT_STATS);
  s.enemies = [{ id: 99, kind: 'chaser', x, y, hp, vx: 0, vy: 0, timer: 0, phase: 0 }];
  return s;
};

describe('rng', () => {
  it('repeats for the same seed and differs for another', () => {
    const a = createRng(7), b = createRng(7), c = createRng(8);
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    expect([c(), c(), c()]).not.toEqual(xs);
    xs.forEach((x) => { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); });
  });
});

describe('room setup', () => {
  it('spawns four chasers away from the player, the same for the same seed', () => {
    const a = createRoom(5, DEFAULT_STATS), b = createRoom(5, DEFAULT_STATS), c = createRoom(6, DEFAULT_STATS);
    expect(a.enemies).toHaveLength(4);
    expect(a.enemies).toEqual(b.enemies);
    expect(a.enemies).not.toEqual(c.enemies);
    for (const e of a.enemies) {
      expect(Math.hypot(e.x - 120, e.y - 72)).toBeGreaterThanOrEqual(48);
      expect(e.hp).toBe(3);
    }
    expect(a.cleared).toBe(false);
  });
});

describe('combat', () => {
  it('moves a chaser toward the player at chaser speed', () => {
    const s = lone(200, 72);
    for (let i = 0; i < 30; i++) step(s, idle, DEFAULT_STATS);
    expect(s.enemies[0].x).toBeCloseTo(165, 3);
  });
  it('damages the enemy and consumes the bullet on a hit', () => {
    const s = lone(140, 72);
    for (let i = 0; i < 4; i++) step(s, i === 0 ? aimRight : idle, DEFAULT_STATS);
    expect(s.enemies[0].hp).toBe(2);
    expect(s.bullets).toHaveLength(0);
  });
  it('removes an enemy at zero health and clears the room', () => {
    const s = lone(140, 72, 1);
    for (let i = 0; i < 4; i++) step(s, i === 0 ? aimRight : idle, DEFAULT_STATS);
    expect(s.enemies).toHaveLength(0);
    expect(s.cleared).toBe(true);
  });
  it('hurts the player on contact, then grants invulnerability', () => {
    const s = lone(125, 72);
    step(s, idle, DEFAULT_STATS);
    expect(s.player.hp).toBe(5);
    for (let i = 0; i < 29; i++) step(s, idle, DEFAULT_STATS);
    expect(s.player.hp).toBe(5);
    step(s, idle, DEFAULT_STATS);
    step(s, idle, DEFAULT_STATS);
    expect(s.player.hp).toBe(4);
  });
  it('freezes the room when the player is dead', () => {
    const s = lone(125, 72);
    s.player.hp = 1;
    step(s, idle, DEFAULT_STATS);
    expect(s.player.hp).toBe(0);
    const before = s.enemies.map((e) => ({ ...e }));
    step(s, { ...idle, moveX: 1, aimX: 1 }, DEFAULT_STATS);
    expect(s.player.x).toBe(120);
    expect(s.enemies).toEqual(before);
    expect(s.bullets).toHaveLength(0);
  });
});
