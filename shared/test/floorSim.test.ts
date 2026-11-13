import { describe, it, expect } from 'vitest';
import {
  createFloor, stepFloor, DOOR_POINT, OPPOSITE, ENTER_GRACE,
  type Dir, type FloorState, type Input,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const PUSH: Record<Dir, Input> = {
  up: { ...idle, moveY: -1 }, down: { ...idle, moveY: 1 },
  left: { ...idle, moveX: -1 }, right: { ...idle, moveX: 1 },
};

/** Stands at a door of the current room and pushes into it until the room changes (or `ticks` pass). */
const walkThrough = (f: FloorState, dir: Dir, ticks = 6) => {
  const from = f.roomId;
  f.room.player.x = DOOR_POINT[dir].x;
  f.room.player.y = DOOR_POINT[dir].y;
  for (let i = 0; i < ticks && f.roomId === from; i++) stepFloor(f, PUSH[dir]);
};

/** A door of the start room that leads to a room with enemies. */
const doorToFight = (f: FloorState): [Dir, number] => {
  const start = f.layout.rooms[f.layout.startId];
  const found = (Object.entries(start.doors) as [Dir, number][])
    .find(([, id]) => f.layout.rooms[id].kind === 'normal');
  if (!found) throw new Error('test seed has no normal room next to the start');
  return found;
};

describe('createFloor', () => {
  it('starts in the start room, at the centre, with full health', () => {
    const f = createFloor(5);
    expect(f.roomId).toBe(f.layout.startId);
    expect(f.room.player).toMatchObject({ x: 120, y: 72, hp: 6 });
    expect(f.visited[f.layout.startId]).toBe(true);
    expect(f.cleared[f.layout.startId]).toBe(true);
    expect(f.room.enemies).toHaveLength(0);
    expect(f.items).toEqual([]);
  });
});

describe('doors', () => {
  it('lead to the neighbour and place the player at its opposite door', () => {
    const f = createFloor(5);
    const [dir, next] = doorToFight(f);
    walkThrough(f, dir);
    expect(f.roomId).toBe(next);
    expect(f.visited[next]).toBe(true);
    const p = f.room.player;
    expect([p.x, p.y]).toEqual([DOOR_POINT[OPPOSITE[dir]].x, DOOR_POINT[OPPOSITE[dir]].y]);
  });

  it('spawn the room enemies, lock behind the player and hold them for the grace period', () => {
    const f = createFloor(5);
    const [dir, next] = doorToFight(f);
    walkThrough(f, dir, 3);
    expect(f.roomId).toBe(next);
    expect(f.room.enemies).toHaveLength(f.layout.rooms[next].spawns.length);
    expect(f.room.grace).toBe(ENTER_GRACE);
    const p = f.room.player;
    f.room.enemies[0].x = p.x;
    f.room.enemies[0].y = p.y;
    for (let i = 0; i < ENTER_GRACE; i++) stepFloor(f, PUSH[OPPOSITE[dir]]);
    expect(f.room.player.hp).toBe(6);
    expect(f.roomId).toBe(next);
  });

  it('open again once the room is cleared, and the room stays cleared', () => {
    const f = createFloor(5);
    const [dir, next] = doorToFight(f);
    walkThrough(f, dir, 3);
    f.room.enemies = [];
    stepFloor(f, idle);
    expect(f.cleared[next]).toBe(true);
    walkThrough(f, OPPOSITE[dir]);
    expect(f.roomId).toBe(f.layout.startId);
    walkThrough(f, dir);
    expect(f.roomId).toBe(next);
    expect(f.room.enemies).toHaveLength(0);
    expect(f.room.cleared).toBe(true);
  });
});
