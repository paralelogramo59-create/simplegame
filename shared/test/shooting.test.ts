import { describe, it, expect } from 'vitest';
import { createRoom, step, DEFAULT_STATS, DT } from '../src/index';

const aimRight = { moveX: 0, moveY: 0, aimX: 1, aimY: 0 };
const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };

describe('shooting', () => {
  it('does not fire without aim', () => {
    const s = createRoom(1, DEFAULT_STATS);
    step(s, idle, DEFAULT_STATS);
    expect(s.bullets).toHaveLength(0);
  });
  it('fires one bullet at shot speed in the aim direction', () => {
    const s = createRoom(1, DEFAULT_STATS);
    step(s, aimRight, DEFAULT_STATS);
    expect(s.bullets).toHaveLength(1);
    expect(s.bullets[0]).toMatchObject({ vx: 140, vy: 0, y: 72 });
    expect(s.bullets[0].x).toBeCloseTo(120 + 140 * DT, 3);
  });
  it('fires at the same speed whatever the aim stick length', () => {
    const s = createRoom(1, DEFAULT_STATS);
    step(s, { ...idle, aimX: 0.3, aimY: 0.4 }, DEFAULT_STATS);
    expect(Math.hypot(s.bullets[0].vx, s.bullets[0].vy)).toBeCloseTo(140, 3);
  });
  it('waits fireDelay ticks between shots', () => {
    const s = createRoom(1, DEFAULT_STATS);
    const before = s.nextId;
    for (let i = 0; i < 10; i++) step(s, aimRight, DEFAULT_STATS);
    expect(s.nextId).toBe(before + 1);
    step(s, aimRight, DEFAULT_STATS);
    expect(s.nextId).toBe(before + 2);
  });
  it('removes a bullet after its range', () => {
    const s = createRoom(1, DEFAULT_STATS);
    s.player.x = 30;
    step(s, aimRight, DEFAULT_STATS);
    for (let i = 0; i < 24; i++) step(s, idle, DEFAULT_STATS);
    expect(s.bullets).toHaveLength(1);
    for (let i = 0; i < 4; i++) step(s, idle, DEFAULT_STATS);
    expect(s.bullets).toHaveLength(0);
  });
  it('removes a bullet that reaches a wall', () => {
    const s = createRoom(1, DEFAULT_STATS);
    s.player.x = 215;
    step(s, aimRight, DEFAULT_STATS);
    expect(s.bullets).toHaveLength(1);
    for (let i = 0; i < 3; i++) step(s, idle, DEFAULT_STATS);
    expect(s.bullets).toHaveLength(0);
  });
});
