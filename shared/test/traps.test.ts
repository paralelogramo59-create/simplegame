import { describe, it, expect } from 'vitest';
import {
  CHALLENGE_LAYOUTS, DEFAULT_STATS, DOOR_POINT, ENTER_GRACE, STAT_CAPS, TURRET_PERIOD,
  challengeGrid, createRoom, parseGrid, step,
  type Block, type Dir, type Input, type RoomState,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };

/** An empty room (player at the centre, tile 7,4) with these blocks, at tick `tick`. */
function room(blocks: Block[], tick = 0): RoomState {
  const s = createRoom(1, DEFAULT_STATS);
  s.enemies = [];
  s.blocks = blocks.map((b) => ({ ...b }));
  s.tick = tick;
  return s;
}
const run = (s: RoomState, input: Input, ticks: number, stats = DEFAULT_STATS) => {
  for (let i = 0; i < ticks; i++) step(s, input, stats);
};

describe('traps', () => {
  it('rhythmic spikes hurt only while up', () => {
    const s = room([{ col: 7, row: 4, kind: 'spikes', phase: 0 }]);
    run(s, idle, 29);
    expect(s.player.hp).toBe(DEFAULT_STATS.maxHp);
    run(s, idle, 2);
    expect(s.player.hp).toBe(DEFAULT_STATS.maxHp - 1);
  });

  it('traps off: spikes never hurt and darts stop', () => {
    const s = room([{ col: 7, row: 4, kind: 'spikes', phase: 0 }, { col: 3, row: 4, kind: 'turret', dir: 'right' }]);
    s.trapsOff = true;
    run(s, idle, 120);
    expect(s.player.hp).toBe(DEFAULT_STATS.maxHp);
    expect(s.enemyBullets).toEqual([]);
  });

  it('a dart trap fires a dart in its direction that hurts and stops at a rock', () => {
    const open = room([{ col: 3, row: 4, kind: 'turret', dir: 'right' }]);
    for (let i = 0; i < TURRET_PERIOD + 30 && open.player.hp === DEFAULT_STATS.maxHp; i++) step(open, idle, DEFAULT_STATS);
    expect(open.player.hp).toBe(DEFAULT_STATS.maxHp - 1);
    const walled = room([{ col: 3, row: 4, kind: 'turret', dir: 'right' }, { col: 6, row: 4, kind: 'rock' }]);
    run(walled, idle, TURRET_PERIOD + 60);
    expect(walled.player.hp).toBe(DEFAULT_STATS.maxHp);
  });

  it('darts start outside the trap tile', () => {
    const s = room([{ col: 3, row: 4, kind: 'turret', dir: 'right' }]);
    for (let i = 0; i < TURRET_PERIOD && s.enemyBullets.length === 0; i++) step(s, idle, DEFAULT_STATS);
    expect(s.enemyBullets).toHaveLength(1);
    expect(s.enemyBullets[0].look).toBe('dart');
    expect(s.enemyBullets[0].x).toBeGreaterThan(4 * 16);
    expect(s.enemyBullets[0].vx).toBeGreaterThan(0);
    expect(s.enemyBullets[0].vy).toBe(0);
  });
});

const FAMILY = { down: ['down', 'up'], left: ['left', 'right'] } as const;
const variants = CHALLENGE_LAYOUTS.flatMap((l, i) => FAMILY[l.door].flatMap((door) =>
  [false, true].map((flip) => ({ label: `challenge ${i} ${door} ${flip}`, door: door as Dir, blocks: parseGrid(challengeGrid(i, door, flip)).blocks }))));
const INWARD: Record<Dir, Input> = {
  up: { ...idle, moveY: 1 }, down: { ...idle, moveY: -1 }, left: { ...idle, moveX: 1 }, right: { ...idle, moveX: -1 },
};

describe('entering a challenge room', () => {
  it('walking straight in at top speed for the entry grace costs no health, whatever the tick', () => {
    const fast = { ...DEFAULT_STATS, speed: STAT_CAPS.speed[1] };
    const hurt: string[] = [];
    for (const v of variants) {
      for (let start = 0; start < 60; start++) {
        const s = room(v.blocks, start);
        s.player.x = DOOR_POINT[v.door].x;
        s.player.y = DOOR_POINT[v.door].y;
        run(s, INWARD[v.door], ENTER_GRACE, fast);
        if (s.player.hp < DEFAULT_STATS.maxHp) hurt.push(`${v.label} tick ${start}`);
      }
    }
    expect(hurt.slice(0, 5)).toEqual([]);
  });

  it('standing at the door front is safe', () => {
    const hurt: string[] = [];
    for (const v of variants) {
      for (let start = 0; start < 60; start++) {
        const s = room(v.blocks, start);
        s.player.x = DOOR_POINT[v.door].x;
        s.player.y = DOOR_POINT[v.door].y;
        run(s, idle, 120);
        if (s.player.hp < DEFAULT_STATS.maxHp) hurt.push(`${v.label} tick ${start}`);
      }
    }
    expect(hurt.slice(0, 5)).toEqual([]);
    // Many rooms of 120 ticks each: more than the default five seconds when the other tests are running too.
  }, 30_000);
});
