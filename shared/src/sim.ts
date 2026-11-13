import {
  SPREAD,
  CHASER_HP,
  CHASER_SPEED,
  CONTACT_DAMAGE,
  DT,
  ENEMY_COUNT,
  ENEMY_RADIUS,
  INVULN_TICKS,
  PLAYER_RADIUS,
  ROOM_H,
  ROOM_W,
  SPAWN_MIN_DISTANCE,
  TICK_RATE,
  TILE,
} from './constants';
import { createRng } from './rng';
import type { Bullet, Enemy, Input, RoomState, Stats } from './types';

/** Non-finite components become 0; vectors longer than 1 are scaled to length 1. */
function sanitise(x: number, y: number): { x: number; y: number } {
  const sx = Number.isFinite(x) ? x : 0;
  const sy = Number.isFinite(y) ? y : 0;
  const len = Math.hypot(sx, sy);
  return len > 1 ? { x: sx / len, y: sy / len } : { x: sx, y: sy };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function createRoom(seed: number, stats: Stats): RoomState {
  const rng = createRng(seed);
  const state: RoomState = {
    tick: 0,
    player: { x: ROOM_W / 2, y: ROOM_H / 2, hp: stats.maxHp, fireCooldown: 0, invuln: 0 },
    enemies: [],
    bullets: [],
    nextId: 1,
    cleared: false,
  };
  const minX = TILE + ENEMY_RADIUS, spanX = ROOM_W - 2 * minX;
  const minY = TILE + ENEMY_RADIUS, spanY = ROOM_H - 2 * minY;
  while (state.enemies.length < ENEMY_COUNT) {
    const x = minX + rng() * spanX;
    const y = minY + rng() * spanY;
    if (Math.hypot(x - state.player.x, y - state.player.y) < SPAWN_MIN_DISTANCE) continue;
    state.enemies.push({ id: state.nextId++, kind: 'chaser', x, y, hp: CHASER_HP, vx: 0, vy: 0, timer: 0, phase: 0 });
  }
  return state;
}

export function step(state: RoomState, input: Input, stats: Stats): void {
  state.tick++;
  const p = state.player;
  if (p.hp <= 0) return;

  const move = sanitise(input.moveX, input.moveY);
  p.x = clamp(p.x + move.x * stats.speed * DT, TILE + PLAYER_RADIUS, ROOM_W - TILE - PLAYER_RADIUS);
  p.y = clamp(p.y + move.y * stats.speed * DT, TILE + PLAYER_RADIUS, ROOM_H - TILE - PLAYER_RADIUS);

  fire(state, input, stats);
  state.bullets = moveBullets(state.bullets);
  hitEnemies(state);
  moveEnemies(state);
  touchPlayer(state);
  state.cleared = state.enemies.length === 0;
}

function fire(state: RoomState, input: Input, stats: Stats): void {
  const p = state.player;
  if (p.fireCooldown > 0) p.fireCooldown--;
  const aim = sanitise(input.aimX, input.aimY);
  const len = Math.hypot(aim.x, aim.y);
  if (len === 0 || p.fireCooldown > 0) return;
  const base = Math.atan2(aim.y, aim.x);
  const ttl = Math.round((stats.range / stats.shotSpeed) * TICK_RATE);
  for (let i = 0; i < stats.shotCount; i++) {
    const angle = base + (i - (stats.shotCount - 1) / 2) * SPREAD;
    state.bullets.push({
      id: state.nextId++,
      x: p.x,
      y: p.y,
      vx: Math.cos(angle) * stats.shotSpeed,
      vy: Math.sin(angle) * stats.shotSpeed,
      ttl,
      radius: stats.shotSize,
      damage: stats.damage,
      pierce: stats.pierce,
      hits: [],
    });
  }
  p.fireCooldown = stats.fireDelay;
}

/** Moves bullets; removes those out of range or touching a wall. */
function moveBullets(bullets: Bullet[]): Bullet[] {
  return bullets.filter((b) => {
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    b.ttl--;
    return b.ttl > 0
      && b.x >= TILE + b.radius && b.x <= ROOM_W - TILE - b.radius
      && b.y >= TILE + b.radius && b.y <= ROOM_H - TILE - b.radius;
  });
}

/**
 * A bullet hits the first enemy it overlaps. Without pierce it is consumed;
 * with pierce it keeps flying and never hits the same enemy twice.
 */
function hitEnemies(state: RoomState): void {
  state.bullets = state.bullets.filter((b) => {
    const target = state.enemies.find((e) =>
      !b.hits.includes(e.id) && Math.hypot(e.x - b.x, e.y - b.y) < b.radius + ENEMY_RADIUS);
    if (!target) return true;
    target.hp -= b.damage;
    if (b.pierce <= 0) return false;
    b.hits.push(target.id);
    return true;
  });
  state.enemies = state.enemies.filter((e) => e.hp > 0);
}

function touching(e: Enemy, state: RoomState): boolean {
  return Math.hypot(e.x - state.player.x, e.y - state.player.y) < ENEMY_RADIUS + PLAYER_RADIUS;
}

function moveEnemies(state: RoomState): void {
  const p = state.player;
  for (const e of state.enemies) {
    if (touching(e, state)) continue;
    const dx = p.x - e.x, dy = p.y - e.y;
    const dist = Math.hypot(dx, dy);
    const travel = Math.min(CHASER_SPEED * DT, dist);
    e.x += (dx / dist) * travel;
    e.y += (dy / dist) * travel;
  }
}

function touchPlayer(state: RoomState): void {
  const p = state.player;
  if (p.invuln > 0) p.invuln--;
  if (p.invuln > 0 || !state.enemies.some((e) => touching(e, state))) return;
  p.hp = Math.max(0, p.hp - CONTACT_DAMAGE);
  p.invuln = INVULN_TICKS;
}
