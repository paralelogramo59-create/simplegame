import { DT, PLAYER_RADIUS, ROOM_H, ROOM_W, TILE } from './constants';
import { createRng, rand } from './rng';
import { CHARGE_TICKS, GAS_RANGE, RAIO_RANGE } from './shots';
import { generateFloor } from './floor';
import type { DuelSim } from './duel';
import type { Input, ItemId } from './types';

/** How hard the computer plays: Fácil, Normal (the original) or Difícil. */
export type BotLevel = 'facil' | 'normal' | 'dificil';
export const BOT_LEVELS: readonly BotLevel[] = ['facil', 'normal', 'dificil'];

/**
 * Per level: ticks between seeing the rival somewhere and aiming there (reaction) and the
 * largest aiming error, in radians, either way. Normal is the bot as it always was.
 */
export const LEVEL_PARAMS: Record<BotLevel, { reaction: number; aimError: number }> = {
  facil: { reaction: 12, aimError: 0.35 },
  normal: { reaction: 6, aimError: 0.12 },
  // Difícil aims from the rival's position as of this tick; it watches DIFICIL_WATCH ticks of it to read its pace.
  dificil: { reaction: 0, aimError: 0.04 },
};
export const DIFICIL_WATCH = 10;

/** Fácil only fires in bursts: this many ticks aiming, then as many resting. */
export const FACIL_BURST = 20;
/** Difícil steps out of shots that will pass this close (px) within DODGE_TICKS. */
export const DODGE_MISS = 12;
export const DODGE_TICKS = 20;

export interface Bot {
  /** Seeded random state (advance with rand()). */
  rng: number;
  level: BotLevel;
  /** Which way it strafes around the rival: 1 or -1. */
  side: number;
  sideTimer: number;
  /** The rival's recent positions, oldest first. */
  seen: { x: number; y: number }[];
  /** Where it stood last tick, to notice it is stuck against a pillar. */
  last?: { x: number; y: number };
}

export function createBot(seed: number, level: BotLevel = 'normal'): Bot {
  return { rng: (seed >>> 0) || 1, level, side: 1, sideTimer: 30, seen: [] };
}

interface Point { x: number; y: number }

/**
 * Where to aim a shot of `speed` px per tick so it meets a target now at `target` moving
 * `velocity` px per tick, shot from `from`. The aim point is kept inside `bounds`; with no
 * solution (the target outruns the shot) it is the target's own position.
 */
export function interceptAim(from: Point, target: Point, velocity: Point, speed: number, bounds: { minX: number; maxX: number; minY: number; maxY: number }): Point {
  const clamp = (p: Point): Point => ({
    x: Math.min(bounds.maxX, Math.max(bounds.minX, p.x)),
    y: Math.min(bounds.maxY, Math.max(bounds.minY, p.y)),
  });
  const dx = target.x - from.x, dy = target.y - from.y;
  const a = velocity.x * velocity.x + velocity.y * velocity.y - speed * speed;
  const b = 2 * (dx * velocity.x + dy * velocity.y);
  const c = dx * dx + dy * dy;
  let t = -1;
  if (Math.abs(a) < 1e-9) {
    if (Math.abs(b) > 1e-9) t = -c / b;
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const root = Math.sqrt(disc);
      const t1 = (-b - root) / (2 * a), t2 = (-b + root) / (2 * a);
      t = [t1, t2].filter((x) => x > 0).sort((p, q) => p - q)[0] ?? -1;
    }
  }
  if (!(t > 0)) return clamp(target);
  return clamp({ x: target.x + velocity.x * t, y: target.y + velocity.y * t });
}

/** How far this shot kind reaches, in units of the shot range. */
function reachOf(shot: string): number {
  return shot === 'raio' ? RAIO_RANGE : shot === 'botijao' ? GAS_RANGE : 1;
}

/**
 * The computer opponent's controls for one tick: strafes around the rival (switching side
 * every 30–60 ticks, or at once when a pillar stops it), closes in when farther than 75% of
 * its range and backs off inside 40%, and fires at where the rival was `reaction` ticks
 * ago, off by up to the level's aim error. Fácil also fires only in bursts. Difícil aims
 * where the rival will be, keeps to the real reach of its shot and steps out of shots.
 */
export function botInput(bot: Bot, sim: DuelSim, selfId: string): Input {
  const me = sim.players.find((p) => p.id === selfId);
  const rival = sim.players.find((p) => p.id !== selfId);
  if (!me || !rival) return { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
  const { reaction, aimError } = LEVEL_PARAMS[bot.level];
  const hard = bot.level === 'dificil';
  bot.seen.push({ x: rival.x, y: rival.y });
  if (bot.seen.length > (hard ? DIFICIL_WATCH : reaction + 1)) bot.seen.shift();
  const stuck = bot.last !== undefined && Math.hypot(me.x - bot.last.x, me.y - bot.last.y) < 0.3;
  bot.last = { x: me.x, y: me.y };
  if (--bot.sideTimer <= 0 || stuck) {
    bot.side = rand(bot) < 0.5 ? -1 : 1;
    // The hardest one changes side sooner and less regularly.
    bot.sideTimer = (hard ? 15 : 30) + Math.floor(rand(bot) * (hard ? 45 : 30));
  }
  const dx = rival.x - me.x, dy = rival.y - me.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist, uy = dy / dist;
  const range = me.stats.range * (hard ? reachOf(me.stats.shot) : 1);
  const radial = dist > range * 0.75 ? 1 : dist < range * 0.4 ? -1 : 0;
  let mx = -uy * bot.side + ux * radial, my = ux * bot.side + uy * radial;
  if (hard) {
    const away = dodge(sim, me, selfId);
    mx += away.x * 3;
    my += away.y * 3;
  }
  const m = Math.hypot(mx, my) || 1;
  const old = bot.seen[0];
  let aimAt: Point = old;
  if (hard) {
    // The rival's average pace over what it has watched (one tick of it is too jumpy against a
    // wiggling stick); aim where the shot and the rival will meet.
    const newest = bot.seen[bot.seen.length - 1];
    const span = Math.max(1, bot.seen.length - 1);
    const v = { x: (newest.x - bot.seen[0].x) / span, y: (newest.y - bot.seen[0].y) / span };
    const now = clampTo({ x: newest.x, y: newest.y });
    const beam = me.stats.shot === 'laser' || me.stats.shot === 'raio' || me.stats.shot === 'botijao';
    aimAt = beam ? now : interceptAim(me, now, v, me.stats.shotSpeed * DT, ARENA_BOUNDS);
  }
  const aim = Math.atan2(aimAt.y - me.y, aimAt.x - me.x) + (rand(bot) * 2 - 1) * aimError;
  const move = { moveX: mx / m, moveY: my / m };
  // Botijão: keep aiming while it charges; let go for a tick once it is full.
  if (me.stats.shot === 'botijao' && (me.charge ?? 0) >= CHARGE_TICKS) return { ...move, aimX: 0, aimY: 0 };
  // Fácil rests between bursts (the gas cylinder charges by holding, so it never pauses).
  if (bot.level === 'facil' && me.stats.shot !== 'botijao' && sim.tick % (2 * FACIL_BURST) >= FACIL_BURST) return { ...move, aimX: 0, aimY: 0 };
  return { ...move, aimX: Math.cos(aim), aimY: Math.sin(aim) };
}

const ARENA_BOUNDS = { minX: TILE + PLAYER_RADIUS, maxX: ROOM_W - TILE - PLAYER_RADIUS, minY: TILE + PLAYER_RADIUS, maxY: ROOM_H - TILE - PLAYER_RADIUS };
const clampTo = (p: Point): Point => ({
  x: Math.min(ARENA_BOUNDS.maxX, Math.max(ARENA_BOUNDS.minX, p.x)),
  y: Math.min(ARENA_BOUNDS.maxY, Math.max(ARENA_BOUNDS.minY, p.y)),
});

/**
 * A push away from the rival's shots that will pass within DODGE_MISS px in the next
 * DODGE_TICKS: sideways to each such shot, to the side the bot already stands on.
 */
function dodge(sim: DuelSim, me: Point, selfId: string): Point {
  let sx = 0, sy = 0;
  for (const b of sim.bullets) {
    if (b.owner === selfId) continue;
    const vx = b.vx * DT, vy = b.vy * DT;
    const speed2 = vx * vx + vy * vy;
    if (speed2 === 0) continue;
    const rx = b.x - me.x, ry = b.y - me.y;
    // A shot that is already moving away cannot hit.
    if (rx * vx + ry * vy >= 0) continue;
    const t = Math.min(DODGE_TICKS, -(rx * vx + ry * vy) / speed2);
    if (Math.hypot(rx + vx * t, ry + vy * t) >= DODGE_MISS) continue;
    const len = Math.sqrt(speed2);
    const px = -vy / len, py = vx / len;
    // Which side of the shot's line the bot is on (the side it should keep going to).
    const side = (me.x - b.x) * px + (me.y - b.y) * py >= 0 ? 1 : -1;
    sx += px * side;
    sy += py * side;
  }
  const l = Math.hypot(sx, sy);
  return l > 0 ? { x: sx / l, y: sy / l } : { x: 0, y: 0 };
}

/**
 * A build of comparable strength: one item-room choice of that floor and, each half the
 * time, its boss item and its challenge room item (up to 3, like a player's).
 */
export function botBuild(seed: number): ItemId[] {
  const rng = createRng(seed);
  const items = generateFloor(seed).items;
  const build = [items[rng() < 0.5 ? 0 : 1]];
  if (rng() < 0.5) build.push(items[2]);
  if (rng() < 0.5) build.push(items[3]);
  return build;
}
