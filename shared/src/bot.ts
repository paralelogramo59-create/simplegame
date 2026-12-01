import { createRng, rand } from './rng';
import { CHARGE_TICKS } from './shots';
import { generateFloor } from './floor';
import type { DuelSim } from './duel';
import type { Input, ItemId } from './types';

/** Ticks between seeing the rival somewhere and aiming there (human-like reaction). */
export const BOT_REACTION = 6;
/** Largest aiming error, in radians, either way. */
export const BOT_AIM_ERROR = 0.12;

export interface Bot {
  /** Seeded random state (advance with rand()). */
  rng: number;
  /** Which way it strafes around the rival: 1 or -1. */
  side: number;
  sideTimer: number;
  /** The rival's recent positions, oldest first. */
  seen: { x: number; y: number }[];
  /** Where it stood last tick, to notice it is stuck against a pillar. */
  last?: { x: number; y: number };
}

export function createBot(seed: number): Bot {
  return { rng: (seed >>> 0) || 1, side: 1, sideTimer: 30, seen: [] };
}

/**
 * The computer opponent's controls for one tick: strafes around the rival (switching side
 * every 30–60 ticks, or at once when a pillar stops it), closes in when farther than 75% of
 * its range and backs off inside 40%, and fires at where the rival was BOT_REACTION ticks
 * ago, off by up to BOT_AIM_ERROR.
 */
export function botInput(bot: Bot, sim: DuelSim, selfId: string): Input {
  const me = sim.players.find((p) => p.id === selfId);
  const rival = sim.players.find((p) => p.id !== selfId);
  if (!me || !rival) return { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
  bot.seen.push({ x: rival.x, y: rival.y });
  if (bot.seen.length > BOT_REACTION + 1) bot.seen.shift();
  const stuck = bot.last !== undefined && Math.hypot(me.x - bot.last.x, me.y - bot.last.y) < 0.3;
  bot.last = { x: me.x, y: me.y };
  if (--bot.sideTimer <= 0 || stuck) {
    bot.side = rand(bot) < 0.5 ? -1 : 1;
    bot.sideTimer = 30 + Math.floor(rand(bot) * 30);
  }
  const dx = rival.x - me.x, dy = rival.y - me.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist, uy = dy / dist;
  const range = me.stats.range;
  const radial = dist > range * 0.75 ? 1 : dist < range * 0.4 ? -1 : 0;
  const mx = -uy * bot.side + ux * radial, my = ux * bot.side + uy * radial;
  const m = Math.hypot(mx, my) || 1;
  const target = bot.seen[0];
  const aim = Math.atan2(target.y - me.y, target.x - me.x) + (rand(bot) * 2 - 1) * BOT_AIM_ERROR;
  // Botijão: keep aiming while it charges; let go for a tick once it is full.
  if (me.stats.shot === 'botijao' && (me.charge ?? 0) >= CHARGE_TICKS) return { moveX: mx / m, moveY: my / m, aimX: 0, aimY: 0 };
  return { moveX: mx / m, moveY: my / m, aimX: Math.cos(aim), aimY: Math.sin(aim) };
}

/** A build of comparable strength: one item-room choice of that floor and, half the time, its boss item. */
export function botBuild(seed: number): ItemId[] {
  const rng = createRng(seed);
  const items = generateFloor(seed).items;
  const choice = items[rng() < 0.5 ? 0 : 1];
  return rng() < 0.5 ? [choice, items[2]] : [choice];
}
