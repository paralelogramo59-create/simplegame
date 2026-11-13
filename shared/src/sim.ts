import { DT, PLAYER_RADIUS, ROOM_H, ROOM_W, TILE } from './constants';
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
}
