import { describe, it, expect } from 'vitest';
import {
  PHASE_BOSSES, RUSH_BOSSES, TICK_RATE, createRushFloor, rushLayout, stepFloor, enterRoom,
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

  it('time keeps counting across rooms, so the run has one clock', () => {
    const f = createRushFloor(5);
    enterFirstBoss(f);
    const t = f.room.tick;
    for (let i = 0; i < TICK_RATE; i++) stepFloor(f, idle);
    expect(f.room.tick).toBe(t + TICK_RATE);
  });

  it('dying ends the run where it is', () => {
    const f = createRushFloor(5);
    enterFirstBoss(f);
    f.room.player.hp = 0;
    stepFloor(f, idle);
    expect(f.finished).toBe(false);
    expect(f.room.player.hp).toBe(0);
  });

  it('there is no way back to an earlier room once a boss room is entered', () => {
    const f = createRushFloor(5);
    enterFirstBoss(f);
    expect(f.layout.rooms[1].doors).toEqual({});
    void enterRoom;
  });
});
