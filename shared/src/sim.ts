import {
  BULLET_RADIUS,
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
import type { Enemy, Input, RoomState, Stats } from './types';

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
    state.enemies.push({ id: state.nextId++, kind: 'chaser', x, y, hp: CHASER_HP });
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
  moveBullets(state);
  hitEnemies(state, stats);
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
  state.bullets.push({
    id: state.nextId++,
    x: p.x,
    y: p.y,
    vx: (aim.x / len) * stats.shotSpeed,
    vy: (aim.y / len) * stats.shotSpeed,
    ttl: Math.round((stats.range / stats.shotSpeed) * TICK_RATE),
  });
  p.fireCooldown = stats.fireDelay;
}

function moveBullets(state: RoomState): void {
  const minX = TILE + BULLET_RADIUS, maxX = ROOM_W - TILE - BULLET_RADIUS;
  const minY = TILE + BULLET_RADIUS, maxY = ROOM_H - TILE - BULLET_RADIUS;
  state.bullets = state.bullets.filter((b) => {
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    b.ttl--;
    return b.ttl > 0 && b.x >= minX && b.x <= maxX && b.y >= minY && b.y <= maxY;
  });
}

/** Each bullet hits at most one enemy and is consumed by the hit. */
function hitEnemies(state: RoomState, stats: Stats): void {
  const reach = BULLET_RADIUS + ENEMY_RADIUS;
  state.bullets = state.bullets.filter((b) => {
    const target = state.enemies.find((e) => Math.hypot(e.x - b.x, e.y - b.y) < reach);
    if (!target) return true;
    target.hp -= stats.damage;
    return false;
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
