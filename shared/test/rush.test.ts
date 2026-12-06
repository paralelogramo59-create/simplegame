import { describe, it, expect } from 'vitest';
import {
  PHASE_BOSSES, RUSH_BOSSES, TICK_RATE, createRushFloor, rushLayout, stepFloor,
  type FloorState, type Input,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };

/** Moves the player onto the pickup and steps once. */
function take(f: FloorState, kind: 'item' | 'heart' | 'exit', index = 0) {
  const pick = f.room.pickups.filter((p) => p.kind === kind)[index];
  f.room.player.x = pick.x;
  f.room.player.y = pick.y;
  stepFloor(f, idle);
}
/** Walks through the item room's right door into the first boss room. */
function enterFirstBoss(f: FloorState) {
  take(f, 'item');
  f.room.player.x = 216;
  f.room.player.y = 72;
  for (let i = 0; i < 6 && f.roomId === 0; i++) stepFloor(f, { ...idle, moveX: 1 });
}

describe('the boss rush layout', () => {
  it('is the item room then the six bosses in phase order, each room in its phase', () => {
    const l = rushLayout(5);
    expect(RUSH_BOSSES).toEqual([...PHASE_BOSSES[1], ...PHASE_BOSSES[2], ...PHASE_BOSSES[3]]);
    expect(l.rooms).toHaveLength(7);
    expect(l.rooms[0].kind).toBe('item');
    expect(l.rooms.slice(1).map((r) => r.spawns.map((s) => s.kind))).toEqual(RUSH_BOSSES.map((k) => [k]));
    expect(l.rooms.slice(1).map((r) => r.phase)).toEqual([1, 1, 2, 2, 3, 3]);
    expect(l.rooms.slice(1).every((r) => r.kind === 'rush' && r.blocks.length === 0)).toBe(true);
    expect(new Set(l.items.slice(0, 12)).size).toBe(12);
  });
});

describe('a boss rush run', () => {
  it('starts with a choice of two items, then the first boss', () => {
    const f = createRushFloor(5);
    expect(f.room.pickups.filter((p) => p.kind === 'item')).toHaveLength(2);
    enterFirstBoss(f);
    expect(f.roomId).toBe(1);
    expect(f.room.enemies.map((e) => e.kind)).toEqual([RUSH_BOSSES[0]]);
  });

  it('a boss win drops a heart, two item choices and a ladder that stays shut until an item is taken', () => {
    const f = createRushFloor(5);
    enterFirstBoss(f);
    f.room.enemies = [];
    stepFloor(f, idle);
    const kinds = f.room.pickups.map((p) => p.kind).sort();
    expect(kinds).toEqual(['exit', 'heart', 'item', 'item']);
    f.room.player.hp = 2;
    take(f, 'exit');
    expect(f.roomId).toBe(1);
    take(f, 'item');
    expect(f.items).toHaveLength(2);
    take(f, 'heart');
    expect(f.room.player.hp).toBeGreaterThan(2);
    take(f, 'exit');
    expect(f.roomId).toBe(2);
    expect(f.finished).toBe(false);
    expect(f.room.enemies.map((e) => e.kind)).toEqual([RUSH_BOSSES[1]]);
    expect(f.room.player.hp).toBeGreaterThan(2);
  });

  it('the last boss ends the run through the ladder with no more rewards', () => {
    const f = createRushFloor(5);
    enterFirstBoss(f);
    for (let id = 1; id <= 5; id++) {
      f.room.enemies = [];
      stepFloor(f, idle);
      take(f, 'item');
      take(f, 'exit');
      expect(f.roomId).toBe(id + 1);
    }
    f.room.enemies = [];
    stepFloor(f, idle);
    expect(f.room.pickups.map((p) => p.kind)).toEqual(['heart', 'exit']);
    expect(f.finished).toBe(false);
    take(f, 'exit');
    expect(f.finished).toBe(true);
  });

  it('time keeps counting across rooms, so the run has one clock, and stops where the run ends', () => {
    const f = createRushFloor(5);
    enterFirstBoss(f);
    f.room.enemies = [];
    stepFloor(f, idle);
    const before = f.room.tick;
    take(f, 'item');
    take(f, 'exit');
    expect(f.roomId).toBe(2);
    expect(f.room.tick).toBeGreaterThan(before);
    for (let i = 0; i < TICK_RATE; i++) stepFloor(f, idle);
    for (let id = 2; id <= 6; id++) {
      f.room.enemies = [];
      stepFloor(f, idle);
      if (id < 6) take(f, 'item');
      take(f, 'exit');
    }
    expect(f.finished).toBe(true);
    const at = f.finishedAt!;
    for (let i = 0; i < 4; i++) stepFloor(f, idle);
    expect(f.finishedAt).toBe(at);
    expect(f.room.tick).toBeGreaterThan(at);
  });

  it('dying ends the run where it is', () => {
    const f = createRushFloor(5);
    enterFirstBoss(f);
    f.room.player.hp = 0;
    stepFloor(f, idle);
    expect(f.finished).toBe(false);
    expect(f.room.player.hp).toBe(0);
  });

  it('the door out of the item room stays shut until an item is taken', () => {
    const f = createRushFloor(5);
    // Holding right from the start reaches the door in about 1.4 s.
    for (let i = 0; i < 120; i++) stepFloor(f, { ...idle, moveX: 1 });
    expect(f.roomId).toBe(0);
    expect(f.items).toHaveLength(0);
  });

  it('there is no door back from a boss room', () => {
    const f = createRushFloor(5);
    enterFirstBoss(f);
    f.room.enemies = [];
    stepFloor(f, idle);
    for (const dir of ['left', 'right', 'up', 'down'] as const) {
      f.room.player.x = { left: 24, right: 216, up: 120, down: 120 }[dir];
      f.room.player.y = { left: 72, right: 72, up: 24, down: 120 }[dir];
      for (let i = 0; i < 6; i++) stepFloor(f, { ...idle, moveX: dir === 'left' ? -1 : dir === 'right' ? 1 : 0, moveY: dir === 'up' ? -1 : dir === 'down' ? 1 : 0 });
    }
    expect(f.roomId).toBe(1);
  });
});
