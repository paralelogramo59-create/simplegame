import { BULLET_RADIUS, DT, PLAYER_RADIUS, ROOM_H, ROOM_W, TICK_RATE, TILE } from './constants';
import type { Input, RoomState, Stats } from './types';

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
  void seed;
  return {
    tick: 0,
    player: { x: ROOM_W / 2, y: ROOM_H / 2, hp: stats.maxHp, fireCooldown: 0, invuln: 0 },
    enemies: [],
    bullets: [],
    nextId: 1,
    cleared: true,
  };
}

export function step(state: RoomState, input: Input, stats: Stats): void {
  state.tick++;
  const p = state.player;

  const move = sanitise(input.moveX, input.moveY);
  p.x = clamp(p.x + move.x * stats.speed * DT, TILE + PLAYER_RADIUS, ROOM_W - TILE - PLAYER_RADIUS);
  p.y = clamp(p.y + move.y * stats.speed * DT, TILE + PLAYER_RADIUS, ROOM_H - TILE - PLAYER_RADIUS);

  fire(state, input, stats);
  moveBullets(state);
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
