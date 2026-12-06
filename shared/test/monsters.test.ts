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

describe('mud heap', () => {
  it('sinks, moves under the floor and pops up firing a ring of four', () => {
    const s = room(200);
    const e = add(s, 'mud', 60);
    expect(e.air).toBe(true);
    const x0 = e.x;
    run(s, idle, 40);
    expect(e.x).toBeGreaterThan(x0 + 10);
    expect(s.enemyBullets).toEqual([]);
    run(s, idle, 30);
    expect(e.air).toBe(false);
    expect(s.enemyBullets).toHaveLength(4);
  });

  it('a submerged mud heap cannot be hit and does not hurt', () => {
    const s = room(120);
    const e = add(s, 'mud', 140);
    s.player.hp = 6;
    run(s, aimRight, 20);
    expect(e.hp).toBe(ENEMY.mud.hp);
    s.player.x = e.x;
    s.player.y = e.y;
    run(s, idle, 5);
    expect(s.player.hp).toBe(6);
  });
});

describe('shaman', () => {
  it('warns, teleports to a free tile away from the player and fires a slow homing shot', () => {
    const s = room(120, [{ col: 9, row: 4, kind: 'rock' }]);
    const e = add(s, 'shaman', 200);
    let warned = false;
    for (let i = 0; i < 130 && s.enemyBullets.length === 0; i++) {
      step(s, idle, DEFAULT_STATS);
      if (e.phase === 1) warned = true;
    }
    expect(warned).toBe(true);
    expect(s.enemyBullets).toHaveLength(1);
    const b = s.enemyBullets[0];
    expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(45, 0);
    expect(b.homing).toBeGreaterThan(0);
    expect(Math.hypot(e.x - 120, e.y - 72)).toBeGreaterThanOrEqual(55);
    const inRock = e.x + 6 > 144 && e.x - 6 < 160 && e.y + 6 > 64 && e.y - 6 < 80;
    expect(inRock).toBe(false);
  });
});

describe('chort', () => {
  it('hops near the player and fires two shots after landing', () => {
    const s = room(120);
    const e = add(s, 'chort', 210);
    let airborne = false, landedAt = -1;
    const shots = new Set<number>();
    for (let i = 0; i < 140; i++) {
      step(s, idle, DEFAULT_STATS);
      if (e.air) airborne = true;
      else if (airborne && landedAt < 0) landedAt = i;
      for (const b of s.enemyBullets) shots.add(b.id);
    }
    expect(airborne).toBe(true);
    expect(landedAt).toBeGreaterThan(0);
    expect(Math.hypot(e.x - 120, e.y - 72)).toBeLessThan(60);
    expect(shots.size).toBeGreaterThanOrEqual(2);
  });
});

describe('wogol', () => {
  it('rushes along the row it shares with the player and rests after', () => {
    const s = room(200);
    const e = add(s, 'wogol', 60);
    const phases: number[] = [];
    for (let i = 0; i < 120; i++) {
      step(s, idle, DEFAULT_STATS);
      if (phases[phases.length - 1] !== e.phase) phases.push(e.phase);
    }
    // It sees the player at once: wind-up, rush, rest, and back to waiting.
    expect(phases.slice(0, 4)).toEqual([1, 2, 3, 0]);
    expect(e.x).toBeGreaterThan(120);
  });

  it('waits while the player is off its row and column', () => {
    const s = room(200);
    s.player.y = 120;
    const e = add(s, 'wogol', 60, 30);
    run(s, idle, 60);
    expect([e.x, e.y]).toEqual([60, 30]);
    expect(e.phase).toBe(0);
  });
});

describe('plague doctor', () => {
  it('throws a warned flask that leaves a burning puddle', () => {
    const s = room(120);
    add(s, 'doc', 210);
    let flask = false;
    for (let i = 0; i < 160 && !flask; i++) {
      step(s, idle, DEFAULT_STATS);
      flask = s.hazards.some((h) => h.kind === 'flask' && h.warn > 0);
    }
    expect(flask).toBe(true);
    run(s, idle, 60);
    expect(s.hazards.some((h) => h.kind === 'trail')).toBe(true);
  });
});
