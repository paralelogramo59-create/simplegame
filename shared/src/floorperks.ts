import { strikeEnemy } from './combat';
import { blastBlocks, freeSpot } from './blocks';
import { ENEMY, PLAYER_RADIUS } from './constants';
import { GRAZE_BOOST_TICKS } from './perks';
import { rand } from './rng';
import { BLAST_RADIUS, BLAST_TICKS, RAIO_TICKS } from './shots';
import type { Enemy, RoomState, Stats } from './types';

/** Fogos de Ano Novo: a dead monster blasts for this much of the damage stat. */
export const KILL_BOOM_DAMAGE = 1.5;
/** Bolo de Fubá: every this many kills, half a heart. */
export const KILL_HEAL_EVERY = 8;
/** Piñata: the chance a kill drops a coin. */
export const KILL_COIN_CHANCE = 0.25;
/** Each point of luck adds this to the chance a cleared room drops a heart or a coin, or a kill drops a coin. */
export const LUCK_STEP = 0.06;
/** Kill effects go round at most this many times: a blast that kills more monsters sets off their kill effects too. */
export const KILL_CHAIN_PASSES = 6;
/** Gripe: a dying monster passes its burn and poison to monsters this close (px). */
export const CONTAGION_RANGE = 40;
/** Circling bodies: how far from the player (px), how fast they go round (rad/tick), how big they are, what they do and how often they can hit the same monster. */
export const ORBIT_RADIUS = 20;
export const ORBIT_SPEED = 0.12;
export const ORBIT_BODY = 5;
export const ORBIT_DAMAGE = 0.6;
export const ORBIT_REPEAT = 15;
/** Close calls: a monster bullet passing within this many px of touching counts, and this many make half a heart. */
export const GRAZE_RANGE = 8;
export const GRAZE_HEAL_EVERY = 10;
/** A graze bolt reaches this far (px). */
export const GRAZE_BOLT_RANGE = 90;

const radiusOf = (e: Enemy) => ENEMY[e.kind].radius;

/** A blast at a point: every monster in reach takes `damage`, breakables break, and it shows. */
export function blastAt(state: RoomState, x: number, y: number, damage: number, stats: Stats): void {
  for (const e of state.enemies) {
    if (e.air || e.hp <= 0) continue;
    if (Math.hypot(e.x - x, e.y - y) < BLAST_RADIUS + radiusOf(e)) strikeEnemy(state, e, damage, stats, { via: 'blast' });
  }
  blastBlocks(state.blocks, x, y, BLAST_RADIUS);
  state.beams.push({ id: state.nextId++, kind: 'blast', x1: x, y1: y, x2: x, y2: y, width: BLAST_RADIUS * 2, ttl: BLAST_TICKS, damage: 0, hits: [] });
}

/** What a kill sets off: the kill chain, a heal now and then, a blast, spreading burn and poison, a coin. */
export function killEffects(state: RoomState, e: Enemy, stats: Stats): void {
  const p = state.player;
  state.events?.push({ t: 'kill', x: e.x, y: e.y });
  if (stats.streak > 0) {
    p.streak = (p.streak ?? 0) + 1;
    p.streakT = 90;
  }
  if (stats.killHeal > 0) {
    p.kills = (p.kills ?? 0) + 1;
    if (p.kills % KILL_HEAL_EVERY === 0) p.hp = Math.min(stats.maxHp, p.hp + 1);
  }
  if (stats.contagion > 0 && e.fx && ((e.fx.burn ?? 0) > 0 || (e.fx.poison ?? 0) > 0)) {
    for (const o of state.enemies) {
      if (o === e || o.hp <= 0 || o.air || Math.hypot(o.x - e.x, o.y - e.y) > CONTAGION_RANGE) continue;
      const fx = (o.fx ??= {});
      if ((e.fx.burn ?? 0) > 0) fx.burn = Math.max(fx.burn ?? 0, e.fx.burn!);
      if ((e.fx.poison ?? 0) > 0) {
        fx.poison = Math.max(fx.poison ?? 0, e.fx.poison!);
        fx.poisonN = Math.max(fx.poisonN ?? 0, e.fx.poisonN ?? 1);
      }
    }
  }
  if (stats.killBoom > 0) blastAt(state, e.x, e.y, stats.damage * KILL_BOOM_DAMAGE, stats);
  if (stats.killCoin > 0 && rand(state) < KILL_COIN_CHANCE + stats.luck * LUCK_STEP) {
    state.pickups.push({ id: state.nextId++, kind: 'coin', ...freeSpot(state.blocks, e.x, e.y) });
  }
}

/** Where the circling bodies are this tick. */
export function orbitPoints(tick: number, at: { x: number; y: number }, n: number): { x: number; y: number }[] {
  return Array.from({ length: Math.round(n) }, (_, i) => {
    const a = tick * ORBIT_SPEED + (i * 2 * Math.PI) / Math.round(n);
    return { x: at.x + Math.cos(a) * ORBIT_RADIUS, y: at.y + Math.sin(a) * ORBIT_RADIUS };
  });
}

/** Circling bodies guard the player: they eat monster bullets and hurt the monsters they touch, with the build's elements. */
export function orbitStep(state: RoomState, stats: Stats): void {
  if (stats.orbit <= 0) return;
  const points = orbitPoints(state.tick, state.player, stats.orbit);
  state.enemyBullets = state.enemyBullets.filter((b) => !points.some((o) => Math.hypot(b.x - o.x, b.y - o.y) < b.radius + ORBIT_BODY));
  for (const e of state.enemies) {
    if (e.air || e.hp <= 0) continue;
    const fx = (e.fx ??= {});
    if ((fx.orb ?? 0) > 0) continue;
    if (!points.some((o) => Math.hypot(e.x - o.x, e.y - o.y) < radiusOf(e) + ORBIT_BODY)) continue;
    strikeEnemy(state, e, Math.max(0.5, stats.damage * ORBIT_DAMAGE), stats, { via: 'orbit' });
    fx.orb = ORBIT_REPEAT;
  }
}

/** A close call with a monster bullet: heal now and then, a burst of damage, or a bolt at the nearest monster. */
export function grazed(state: RoomState, stats: Stats): void {
  const p = state.player;
  p.graze = (p.graze ?? 0) + 1;
  state.events?.push({ t: 'graze', x: p.x, y: p.y });
  if (stats.grazeHeal > 0 && p.graze % GRAZE_HEAL_EVERY === 0) p.hp = Math.min(stats.maxHp, p.hp + 1);
  if (stats.grazeDmg > 0) p.grazeBoost = GRAZE_BOOST_TICKS;
  if (stats.grazeShock > 0) {
    let best: Enemy | undefined;
    let bestDist = GRAZE_BOLT_RANGE;
    for (const e of state.enemies) {
      if (e.air || e.hp <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= bestDist) {
        best = e;
        bestDist = d;
      }
    }
    if (!best) return;
    state.beams.push({ id: state.nextId++, kind: 'raio', x1: p.x, y1: p.y, x2: best.x, y2: best.y, width: 2, ttl: RAIO_TICKS, damage: 0, hits: [] });
    strikeEnemy(state, best, Math.max(0.5, stats.damage), stats, { via: 'arc', el: 'shock' });
  }
}

/** Distance beyond contact at which a bullet counts as a close call. */
export const grazeReach = (radius: number): number => radius + PLAYER_RADIUS + GRAZE_RANGE;
