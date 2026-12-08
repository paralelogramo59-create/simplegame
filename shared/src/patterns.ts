/**
 * The bullet-hell toolbox: one function to fire a monster bullet with any of its tricks (speeding up,
 * curving, bouncing, bursting, hanging then flying at the player), and the shapes bosses build from it
 * (rings, fans, walls with holes, rain). Everything here is pure and deterministic.
 */
import { ENEMY_SHOT_RADIUS, ENEMY_SHOT_RANGE, PLAYER_RADIUS, ROOM_H, ROOM_W, TICK_RATE, TILE } from './constants';
import { moveBullets } from './sim';
import type { Bullet, BulletLook, Obstacle, RoomState } from './types';

/** The most monster bullets a room keeps: past this, new ones are dropped (the screen is full anyway). */
export const MAX_ENEMY_BULLETS = 360;

/** The hit circle of the shards a fused bullet bursts into. */
const SHARD_RADIUS = 2.5;

export interface ShotSpec {
  /** px per second. */
  speed: number;
  /** Hit radius (the usual monster bullet's unless said). */
  r?: number;
  look?: BulletLook;
  /** Speeds up by this many px/s each second until `vmax`. */
  accel?: number;
  vmax?: number;
  /** Turns at this many rad/s, flipping every `flip` ticks. */
  curve?: number;
  flip?: number;
  /** Wall bounces left. */
  bounces?: number;
  /** Turn rate toward the player, rad/s. */
  homing?: number;
  /** Bursts after `ticks` into `shards` bullets flying at `speed` (`arc` rad around its heading; all around if unset). */
  fuse?: { ticks: number; shards: number; speed: number; arc?: number };
  /** Hangs in place for this many ticks, then flies at the player. */
  hold?: number;
  /** How far it flies in px (the usual range unless said). */
  range?: number;
}

export interface Point {
  x: number;
  y: number;
}

export const aimOf = (from: Point, to: Point): number => Math.atan2(to.y - from.y, to.x - from.x);

/** A bullet never appears on top of the player: no one can dodge what is born inside them. */
const SPAWN_CLEARANCE = 4;

/**
 * How far from the room's edge (px) the bullets of a wall or of rain are born: inside the wall, so they come
 * out of it, and far enough that a player pressed against the wall cannot be inside one at its birth (and so
 * does not escape them by standing there).
 */
export const EDGE_SPAWN = 6;

/** Fires one monster bullet; null when the room already holds the most it keeps or the player stands where it would appear. */
export function shot(state: RoomState, from: Point, angle: number, spec: ShotSpec): Bullet | null {
  if (state.enemyBullets.length >= MAX_ENEMY_BULLETS) return null;
  const radius = spec.r ?? ENEMY_SHOT_RADIUS;
  if (Math.hypot(from.x - state.player.x, from.y - state.player.y) < radius + PLAYER_RADIUS + SPAWN_CLEARANCE) return null;
  const range = spec.range ?? ENEMY_SHOT_RANGE;
  const flying = spec.hold === undefined;
  const b: Bullet = {
    id: state.nextId++,
    x: from.x,
    y: from.y,
    vx: flying ? Math.cos(angle) * spec.speed : 0,
    vy: flying ? Math.sin(angle) * spec.speed : 0,
    ttl: Math.round((range / spec.speed) * TICK_RATE) + (spec.hold ?? 0),
    radius,
    damage: 1,
    pierce: 0,
    hits: [],
  };
  if (from.x < TILE + radius || from.x > ROOM_W - TILE - radius || from.y < TILE + radius || from.y > ROOM_H - TILE - radius) b.emerge = true;
  if (spec.look) b.look = spec.look;
  if (spec.accel && spec.vmax) { b.accel = spec.accel; b.vmax = spec.vmax; }
  if (spec.curve) { b.curve = spec.curve; if (spec.flip) b.flip = spec.flip; }
  if (spec.bounces) b.bounces = spec.bounces;
  if (spec.homing) b.homing = spec.homing;
  if (spec.fuse) {
    b.ttl = spec.fuse.ticks;
    b.fuse = { shards: spec.fuse.shards, speed: spec.fuse.speed, arc: spec.fuse.arc };
  }
  if (spec.hold !== undefined) b.hold = { t: spec.hold, speed: spec.speed };
  state.enemyBullets.push(b);
  return b;
}

/** `n` bullets evenly around, the first at `offset` rad. */
export function ring(state: RoomState, from: Point, n: number, offset: number, spec: ShotSpec): void {
  for (let i = 0; i < n; i++) shot(state, from, offset + (i * 2 * Math.PI) / n, spec);
}

/** `n` bullets `gap` rad apart, centred on `aim`. */
export function fan(state: RoomState, from: Point, aim: number, n: number, gap: number, spec: ShotSpec): void {
  for (let i = 0; i < n; i++) shot(state, from, aim + (i - (n - 1) / 2) * gap, spec);
}

/** Where a wall of bullets comes from: it crosses the room in this direction. */
export type WallDir = 'down' | 'up' | 'left' | 'right';

/**
 * A line of bullets across the whole room, `spacing` px apart, crossing it at `spec.speed`, with a hole
 * `holeW` px wide centred on each of `holes` (positions along the wall, in room px).
 */
export function wall(state: RoomState, dir: WallDir, holes: number[], holeW: number, spacing: number, spec: ShotSpec): void {
  const across = dir === 'down' || dir === 'up';
  const lo = TILE + spacing / 2, hi = (across ? ROOM_W : ROOM_H) - TILE;
  const angle = dir === 'down' ? Math.PI / 2 : dir === 'up' ? -Math.PI / 2 : dir === 'right' ? 0 : Math.PI;
  const crossing = across ? ROOM_H : ROOM_W;
  for (let at = lo; at < hi; at += spacing) {
    if (holes.some((h) => Math.abs(at - h) < holeW / 2)) continue;
    const from = across
      ? { x: at, y: dir === 'down' ? EDGE_SPAWN : ROOM_H - EDGE_SPAWN }
      : { x: dir === 'right' ? EDGE_SPAWN : ROOM_W - EDGE_SPAWN, y: at };
    shot(state, from, angle, { ...spec, range: spec.range ?? crossing });
  }
}

/** Bullets falling from the top of the room at each of the x positions. */
export function rain(state: RoomState, xs: number[], spec: ShotSpec): void {
  for (const x of xs) shot(state, { x, y: EDGE_SPAWN }, Math.PI / 2, { ...spec, range: spec.range ?? ROOM_H });
}

/**
 * One tick of the monsters' bullets: held ones count down and then fly at the player, the rest move
 * (walls and blocks stop or bounce them), and fused ones burst where they end.
 */
export function stepEnemyBullets(state: RoomState, rects: Obstacle[]): void {
  const p = state.player;
  for (const b of state.enemyBullets) {
    if (!b.hold || --b.hold.t > 0) continue;
    const angle = aimOf(b, p);
    b.vx = Math.cos(angle) * b.hold.speed;
    b.vy = Math.sin(angle) * b.hold.speed;
    b.hold = undefined;
  }
  const born: { b: Bullet }[] = [];
  state.enemyBullets = moveBullets(state.enemyBullets, rects, undefined, (b) => { if (b.fuse) born.push({ b }); });
  for (const { b } of born) {
    const f = b.fuse!;
    // Inside the walls even when it ended on one, or its shards would die at birth.
    const from = { x: Math.max(TILE + 3, Math.min(ROOM_W - TILE - 3, b.x)), y: Math.max(TILE + 3, Math.min(ROOM_H - TILE - 3, b.y)) };
    const heading = Math.atan2(b.vy, b.vx);
    for (let i = 0; i < f.shards; i++) {
      const angle = f.arc === undefined ? heading + (i * 2 * Math.PI) / f.shards : heading + (i - (f.shards - 1) / 2) * (f.arc / Math.max(1, f.shards - 1));
      shot(state, from, angle, { speed: f.speed, r: SHARD_RADIUS, look: b.look, range: 90 });
    }
  }
}
