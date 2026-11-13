import { describe, it, expect } from 'vitest';
import { createRoom, step, DEFAULT_STATS, TILE, PLAYER_RADIUS, ROOM_W } from '../src/index';

const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const run = (s: ReturnType<typeof createRoom>, input: typeof idle, ticks: number) => {
  for (let i = 0; i < ticks; i++) step(s, input, DEFAULT_STATS);
};

describe('player movement', () => {
  it('starts at the room centre with full health', () => {
    const s = createRoom(1, DEFAULT_STATS);
    expect(s.player).toMatchObject({ x: 120, y: 72, hp: 6 });
  });
  it('moves speed px per second', () => {
    const s = createRoom(1, DEFAULT_STATS);
    run(s, { ...idle, moveX: 1 }, 30);
    expect(s.player.x).toBeCloseTo(190, 3);
    expect(s.tick).toBe(30);
  });
  it('does not move faster on a diagonal', () => {
    const s = createRoom(1, DEFAULT_STATS);
    run(s, { ...idle, moveX: 1, moveY: 1 }, 15);
    expect(Math.hypot(s.player.x - 120, s.player.y - 72)).toBeCloseTo(35, 3);
  });
  it('keeps a partial stick push proportional', () => {
    const s = createRoom(1, DEFAULT_STATS);
    run(s, { ...idle, moveX: 0.5 }, 30);
    expect(s.player.x).toBeCloseTo(155, 3);
  });
  it('stops at the wall', () => {
    const s = createRoom(1, DEFAULT_STATS);
    run(s, { ...idle, moveX: 1 }, 300);
    expect(s.player.x).toBe(ROOM_W - TILE - PLAYER_RADIUS);
  });
  it('treats NaN and oversized input as safe values', () => {
    const s = createRoom(1, DEFAULT_STATS);
    run(s, { moveX: NaN, moveY: Infinity, aimX: 0, aimY: 0 }, 30);
    expect(s.player).toMatchObject({ x: 120, y: 72 });
    run(s, { ...idle, moveX: 50 }, 30);
    expect(s.player.x).toBeCloseTo(190, 3);
  });
});
