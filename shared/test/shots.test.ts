import { describe, it, expect } from 'vitest';
import { createRoom, step, DEFAULT_STATS, type Stats } from '../src/index';

const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const aimRight = { ...idle, aimX: 1 };
const withStats = (over: Partial<Stats>): Stats => ({ ...DEFAULT_STATS, ...over });
const chaser = (id: number, x: number, y: number) => ({ id, kind: 'chaser' as const, x, y, hp: 3, vx: 0, vy: 0, timer: 0, phase: 0 });
const fireThen = (s: ReturnType<typeof createRoom>, stats: Stats, ticks: number) => {
  step(s, aimRight, stats);
  for (let i = 1; i < ticks; i++) step(s, idle, stats);
};

describe('multi-shot', () => {
  it('fans shotCount bullets 0.2 rad apart at shot speed', () => {
    const stats = withStats({ shotCount: 3 });
    const s = createRoom(1, stats);
    s.enemies = [];
    step(s, aimRight, stats);
    expect(s.bullets).toHaveLength(3);
    const angles = s.bullets.map((b) => Math.atan2(b.vy, b.vx)).sort((a, b) => a - b);
    expect(angles[0]).toBeCloseTo(-0.2, 5);
    expect(angles[1]).toBeCloseTo(0, 5);
    expect(angles[2]).toBeCloseTo(0.2, 5);
    s.bullets.forEach((b) => expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(140, 3));
  });
  it('gives each bullet the stats at fire time', () => {
    const stats = withStats({ damage: 2.5, shotSize: 4, pierce: 1 });
    const s = createRoom(1, stats);
    s.enemies = [];
    step(s, aimRight, stats);
    expect(s.bullets[0]).toMatchObject({ damage: 2.5, radius: 4, pierce: 1, hits: [] });
  });
});

describe('pierce', () => {
  it('passes through enemies and damages each once', () => {
    const stats = withStats({ pierce: 1 });
    const s = createRoom(1, stats);
    s.enemies = [chaser(90, 140, 72), chaser(91, 160, 72)];
    fireThen(s, stats, 10);
    expect(s.enemies.map((e) => e.hp)).toEqual([2, 2]);
  });
  it('stops at the first enemy without pierce', () => {
    const s = createRoom(1, DEFAULT_STATS);
    s.enemies = [chaser(90, 140, 72), chaser(91, 160, 72)];
    fireThen(s, DEFAULT_STATS, 10);
    expect(s.enemies.map((e) => e.hp)).toEqual([2, 3]);
  });
});

describe('shot size', () => {
  it('a bigger bullet hits an enemy a small one passes by', () => {
    const small = createRoom(1, DEFAULT_STATS);
    small.enemies = [chaser(90, 130, 82)];
    fireThen(small, DEFAULT_STATS, 4);
    expect(small.enemies[0].hp).toBe(3);

    const bigStats = withStats({ shotSize: 5 });
    const big = createRoom(1, bigStats);
    big.enemies = [chaser(90, 130, 82)];
    fireThen(big, bigStats, 4);
    expect(big.enemies[0].hp).toBe(2);
  });
});
