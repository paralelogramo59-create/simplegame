import { DEFAULT_STATS, DOOR_POINT, PLAYER_RADIUS, ROOM_H, ROOM_W, TILE } from './constants';
import { DIRS, OPPOSITE, generateFloor } from './floor';
import { computeStats } from './items';
import { spawnEnemy, step } from './sim';
import type { Dir, FloorLayout, Input, ItemId, Pickup, Player, RoomState, Stats } from './types';

export const ENTER_GRACE = 15;
/** Half-width of a door opening, in px from the door's centre line. */
export const DOOR_REACH = 8;

export interface FloorState {
  layout: FloorLayout;
  roomId: number;
  /** The live room. Its player object carries over between rooms. */
  room: RoomState;
  items: ItemId[];
  stats: Stats;
  visited: boolean[];
  cleared: boolean[];
  /** Pickups left in each room when the player last left it. */
  saved: Omit<Pickup, 'id'>[][];
  finished: boolean;
}

export function createFloor(seed: number): FloorState {
  const layout = generateFloor(seed);
  const stats = computeStats(DEFAULT_STATS, []);
  const n = layout.rooms.length;
  const saved: FloorState['saved'] = layout.rooms.map(() => []);
  saved[layout.itemRoomId] = [{ kind: 'item', item: layout.items[0], x: ROOM_W / 2, y: ROOM_H / 2 }];
  const player: Player = { x: ROOM_W / 2, y: ROOM_H / 2, hp: stats.maxHp, fireCooldown: 0, invuln: 0 };
  const f: FloorState = {
    layout,
    roomId: layout.startId,
    room: undefined as unknown as RoomState,
    items: [],
    stats,
    visited: new Array(n).fill(false),
    cleared: new Array(n).fill(false),
    saved,
    finished: false,
  };
  f.room = buildRoom(f, layout.startId, player, 0);
  return f;
}

/** Leaves the current room (keeping its pickups) and enters another, arriving through `from`. */
export function enterRoom(f: FloorState, roomId: number, from: Dir | null): void {
  f.saved[f.roomId] = f.room.pickups.map(({ id: _id, ...rest }) => rest);
  const player = f.room.player;
  if (from) {
    player.x = DOOR_POINT[from].x;
    player.y = DOOR_POINT[from].y;
  }
  f.roomId = roomId;
  f.room = buildRoom(f, roomId, player, f.room.tick);
}

function buildRoom(f: FloorState, roomId: number, player: Player, tick: number): RoomState {
  const room: RoomState = {
    tick,
    player,
    enemies: [],
    bullets: [],
    enemyBullets: [],
    pickups: [],
    nextId: 1,
    cleared: false,
    grace: 0,
    rng: (f.layout.seed ^ Math.imul(roomId + 1, 0x9e3779b9)) >>> 0,
  };
  room.pickups = f.saved[roomId].map((p) => ({ ...p, id: room.nextId++ }));
  if (!f.cleared[roomId]) {
    for (const s of f.layout.rooms[roomId].spawns) spawnEnemy(room, s.kind, s.x, s.y);
  }
  room.cleared = room.enemies.length === 0;
  if (room.cleared) f.cleared[roomId] = true;
  else room.grace = ENTER_GRACE;
  f.visited[roomId] = true;
  return room;
}

export function stepFloor(f: FloorState, input: Input): void {
  const room = f.room;
  if (f.finished || room.player.hp <= 0) {
    room.tick++;
    return;
  }
  step(room, input, f.stats);
  if (room.cleared && !f.cleared[f.roomId]) f.cleared[f.roomId] = true;
  if (!f.cleared[f.roomId]) return;
  const doors = f.layout.rooms[f.roomId].doors;
  for (const dir of DIRS) {
    const next = doors[dir];
    if (next !== undefined && atDoor(room.player, dir)) {
      enterRoom(f, next, OPPOSITE[dir]);
      return;
    }
  }
}

/** True when the player is pressed against a wall inside the door's opening. */
function atDoor(p: Player, dir: Dir): boolean {
  const min = TILE + PLAYER_RADIUS;
  if (dir === 'up') return Math.abs(p.x - ROOM_W / 2) <= DOOR_REACH && p.y <= min;
  if (dir === 'down') return Math.abs(p.x - ROOM_W / 2) <= DOOR_REACH && p.y >= ROOM_H - min;
  if (dir === 'left') return Math.abs(p.y - ROOM_H / 2) <= DOOR_REACH && p.x <= min;
  return Math.abs(p.y - ROOM_H / 2) <= DOOR_REACH && p.x >= ROOM_W - min;
}
