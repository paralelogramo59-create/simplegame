import type { EnemyKind, Stats } from './types';

export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;

export const TILE = 16;
export const ROOM_COLS = 15;
export const ROOM_ROWS = 9;
export const ROOM_W = ROOM_COLS * TILE;
export const ROOM_H = ROOM_ROWS * TILE;

export const PLAYER_RADIUS = 5;
export const BULLET_RADIUS = 2;
/** Radians between bullets of one multi-shot. */
export const SPREAD = 0.2;
export const ENEMY_RADIUS = 6;

export const CHASER_SPEED = 35;
export const CHASER_HP = 3;
export const ENEMY_COUNT = 4;
export const CONTACT_DAMAGE = 1;
export const INVULN_TICKS = 30;
export const SPAWN_MIN_DISTANCE = 48;

/** Per-kind hit points, body radius (px) and speed (px/s). */
export const ENEMY: Record<EnemyKind, { hp: number; radius: number; speed: number }> = {
  chaser: { hp: 3, radius: 6, speed: 35 },
  bat: { hp: 2, radius: 5, speed: 55 },
  shooter: { hp: 4, radius: 6, speed: 0 },
  charger: { hp: 5, radius: 6, speed: 150 },
  boss: { hp: 40, radius: 12, speed: 22 },
};

export const BAT_TURN_TICKS = 30;
export const SHOOTER_DELAY = 60;
export const ENEMY_SHOT_SPEED = 70;
export const ENEMY_SHOT_RANGE = 180;
export const ENEMY_SHOT_RADIUS = 3;
export const CHARGER_REST = 40;
export const CHARGER_WINDUP = 18;
export const CHARGER_DASH = 14;
export const BOSS_BURST = 75;
export const BOSS_SHOTS = 8;
export const BOSS_SHOT_SPEED = 60;

/** speed and shotSpeed in px/s, fireDelay in ticks, range in px. */
export const DEFAULT_STATS: Stats = {
  maxHp: 6,
  speed: 70,
  damage: 1,
  fireDelay: 10,
  shotSpeed: 140,
  range: 90,
  shotCount: 1,
  pierce: 0,
  shotSize: 2,
};
