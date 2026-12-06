import { describe, it, expect } from 'vitest';
import {
  createRoom, spawnEnemy, step, DEFAULT_STATS, ENEMY, DT,
  type Block, type Enemy, type EnemyKind, type Input, type RoomState, type ShotKind, type Stats,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const aimRight: Input = { ...idle, aimX: 1 };
const aimLeft: Input = { ...idle, aimX: -1 };
const statsFor = (shot: ShotKind): Stats => ({ ...DEFAULT_STATS, shot });

/** An empty room, the player (very healthy) at (px, 72). */
function room(px = 120, blocks: Block[] = []): RoomState {
  const s = createRoom(1, DEFAULT_STATS);
  s.enemies = [];
  s.blocks = blocks.map((b) => ({ ...b }));
  s.player.x = px;
  s.player.y = 72;
  s.player.hp = 1000;
  return s;
}
const add = (s: RoomState, kind: EnemyKind, x: number, y = 72): Enemy => spawnEnemy(s, kind, x, y);
const run = (s: RoomState, input: Input, ticks: number, stats: Stats = DEFAULT_STATS) => {
  for (let i = 0; i < ticks; i++) step(s, input, stats);
};

describe('slugs', () => {
  it('a slug leaves a trail that hurts, and the trail stays until the room is cleared', () => {
    const s = room(220);
    add(s, 'slug', 60);
    run(s, idle, 90);
    expect(s.hazards.filter((h) => h.kind === 'trail').length).toBeGreaterThanOrEqual(3);
    const t = s.hazards.find((h) => h.kind === 'trail')!;
    s.player.x = t.x;
    s.player.y = t.y;
    s.player.invuln = 0;
    const before = s.player.hp;
    run(s, idle, 2);
    expect(s.player.hp).toBeLessThan(before);
    s.enemies = [];
    run(s, idle, 1);
    expect(s.hazards).toEqual([]);
  });

  it('a tiny slug is fast and fragile', () => {
    const s = room(220);
    const e = add(s, 'tinySlug', 60);
    run(s, idle, 10);
    expect(e.x - 60).toBeCloseTo(ENEMY.tinySlug.speed * DT * 10, 0);
    expect(ENEMY.tinySlug.hp).toBe(1);
  });
});

describe('drowned zombie', () => {
  it('winds up when close, lunges, then rests; never ends inside a rock', () => {
    const s = room(120, [{ col: 10, row: 4, kind: 'rock' }]);
    const e = add(s, 'drowned', 100);
    s.player.x = 150;
    const phases: number[] = [];
    let maxStep = 0;
    for (let i = 0; i < 160; i++) {
      const x = e.x;
      step(s, idle, DEFAULT_STATS);
      maxStep = Math.max(maxStep, Math.abs(e.x - x));
      if (phases[phases.length - 1] !== e.phase) phases.push(e.phase);
      expect(e.x + ENEMY.drowned.radius).toBeLessThanOrEqual(160 + 1e-6);
    }
    expect(phases).toContain(1);
    expect(phases).toContain(2);
    expect(phases.indexOf(1)).toBeLessThan(phases.indexOf(2));
    expect(maxStep).toBeGreaterThan(3);
  });
});

describe('brute', () => {
  it('blocks bullets from the front and takes them from behind', () => {
    const front = room(120);
    const a = add(front, 'brute', 150);
    a.vx = -1;
    a.vy = 0;
    run(front, aimRight, 30);
    expect(a.hp).toBe(ENEMY.brute.hp);
    const behind = room(180);
    const b = add(behind, 'brute', 150);
    b.vx = -1;
    b.vy = 0;
    run(behind, aimLeft, 6);
    expect(b.hp).toBeLessThan(ENEMY.brute.hp);
  });

  it('still takes laser and blast damage from the front', () => {
    for (const shot of ['laser', 'bomba'] as const) {
      const s = room(120);
      const e = add(s, 'brute', 150);
      e.vx = -1;
      e.vy = 0;
      run(s, aimRight, 30, statsFor(shot));
      expect(e.hp, shot).toBeLessThan(ENEMY.brute.hp);
    }
  });

  it('turns slowly toward the player, so circling gets behind it', () => {
    const s = room(120);
    const e = add(s, 'brute', 150);
    e.vx = -1;
    e.vy = 0;
    s.player.x = 150;
    s.player.y = 110;
    run(s, idle, 3);
    expect(e.vx).toBeLessThan(-0.9);
    run(s, idle, 60);
    expect(e.vy).toBeGreaterThan(0.5);
  });
});
