import type { Stats } from './types';

export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;

export const TILE = 16;
export const ROOM_COLS = 15;
export const ROOM_ROWS = 9;
export const ROOM_W = ROOM_COLS * TILE;
export const ROOM_H = ROOM_ROWS * TILE;

export const PLAYER_RADIUS = 5;
export const BULLET_RADIUS = 2;

/** speed and shotSpeed in px/s, fireDelay in ticks, range in px. */
export const DEFAULT_STATS: Stats = {
  maxHp: 6,
  speed: 70,
  damage: 1,
  fireDelay: 10,
  shotSpeed: 140,
  range: 90,
};
