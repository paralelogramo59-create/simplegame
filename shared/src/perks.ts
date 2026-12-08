import { BULLET_RADIUS, TICK_RATE } from './constants';
import type { Bullet, Player, Stats } from './types';

/** Conditional damage: "one heart" is this much health or less; standing still pays off after STILL_TICKS; a kill chain lasts STREAK_TICKS between kills. */
export const LOW_HP = 2;
export const STILL_TICKS = 30;
export const STREAK_TICKS = 90;
export const STREAK_MAX = 5;
/** The damage that grows with each cleared room, up to GROWTH_MAX rooms. */
export const GROWTH_MAX = 5;
export const GROWTH_STEP = 0.25;
/** Coins held turn into damage: this much per COIN_DMG_PER coins, at most COIN_DMG_MAX. */
export const COIN_DMG_STEP = 0.1;
export const COIN_DMG_PER = 3;
export const COIN_DMG_MAX = 1;
/** A close call gives this many ticks of extra damage. */
export const GRAZE_BOOST_TICKS = 90;
export const GRAZE_BOOST = 1.3;
/** Blue hearts: never more than this many half hearts. */
export const ARMOR_MAX = 8;
/** After a hit with Adrenalina-like panic: speed bonus and its length. */
export const PANIC_TICKS = 60;
export const PANIC_BOOST = 1.4;
/** The nova ring a hit sets off: bullets, speed (px/s), range (px) and share of the damage. */
export const NOVA_SHOTS = 8;
export const NOVA_SPEED = 130;
export const NOVA_RANGE = 70;
export const NOVA_DAMAGE = 0.8;
/** A whistle freezes the monsters this long (ticks). */
export const WHISTLE_TICKS = 45;
/** Enemy bullets this close (px) to a player with Câmera Lenta lose 40% of their speed once. */
export const SLOW_AURA = 28;
export const SLOW_FACTOR = 0.6;
/** Thorns hurt a touching monster for this much per point. */
export const THORNS_DAMAGE = 1;

/**
 * What a shot really hurts for: the stat, shifted by what the player is doing (one heart left,
 * full health, standing still, a kill chain, rooms cleared, coins held, a close call).
 */
export function effDamage(p: Player, stats: Stats): number {
  let d = stats.damage;
  if (stats.lowHp > 0 && p.hp <= LOW_HP) d *= 1.5;
  if (stats.fullHp > 0 && p.hp >= stats.maxHp) d *= 1.25;
  if (stats.still > 0 && (p.still ?? 0) >= STILL_TICKS) d *= 1.4;
  if (stats.streak > 0) d *= 1 + 0.08 * Math.min(STREAK_MAX, p.streak ?? 0);
  if (stats.growth > 0) d += GROWTH_STEP * (p.growth ?? 0);
  if (stats.coinDmg > 0) d += Math.min(COIN_DMG_MAX, COIN_DMG_STEP * Math.floor((p.coins ?? 0) / COIN_DMG_PER));
  if (stats.grazeDmg > 0 && (p.grazeBoost ?? 0) > 0) d *= GRAZE_BOOST;
  return d;
}

/** Counters that run every tick: time stood still, a burst of speed, a close call's boost, a kill chain's window. */
export function tickPlayer(p: Player, moving: boolean): void {
  p.still = moving ? 0 : (p.still ?? 0) + 1;
  if ((p.panic ?? 0) > 0) p.panic = p.panic! - 1;
  if ((p.grazeBoost ?? 0) > 0) p.grazeBoost = p.grazeBoost! - 1;
  if ((p.streakT ?? 0) > 0 && --p.streakT! === 0) p.streak = 0;
}

/** Walking speed: the stat, boosted for a while after a hit when the build has panic. */
export function speedOf(p: Player, stats: Stats): number {
  return (p.panic ?? 0) > 0 ? stats.speed * PANIC_BOOST : stats.speed;
}

/** What the simulation must be able to do for a hurt player's triggers (floor and duel differ). */
export interface HurtEffects {
  /** Adds player bullets. */
  bullets(list: Bullet[]): void;
  /** Wipes the monsters' / the rival's bullets. */
  eraseBullets(): void;
  /** Freezes the monsters (floor only). */
  freezeMonsters(ticks: number): void;
  nextId(): number;
  proc?(name: string): void;
  /** A duel: no burst of speed after a hit, since the phone predicts its own movement and the server must not move it. */
  duel?: boolean;
}

/** A ring of player bullets around `p`. */
export function ring(p: { x: number; y: number }, stats: Stats, damage: number, n: number, nextId: () => number): Bullet[] {
  const out: Bullet[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n;
    out.push({
      id: nextId(), x: p.x, y: p.y, vx: Math.cos(a) * NOVA_SPEED, vy: Math.sin(a) * NOVA_SPEED,
      ttl: Math.round((NOVA_RANGE / NOVA_SPEED) * TICK_RATE), radius: Math.max(BULLET_RADIUS, stats.shotSize * 0.9),
      damage, pierce: 0, hits: [], shard: true,
    });
  }
  return out;
}

/**
 * The answer to a hit that landed (or to coming back from the dead): the build's triggers go
 * off once, at the end of the tick.
 */
export function afterHurt(p: Player, stats: Stats, fx: HurtEffects): void {
  const flag = p.hurtFlag ?? 0;
  if (!flag) return;
  p.hurtFlag = 0;
  const revived = flag === 2;
  if (stats.nova > 0 || revived) {
    fx.bullets(ring(p, stats, Math.max(0.5, stats.damage * NOVA_DAMAGE), NOVA_SHOTS, fx.nextId));
    fx.proc?.(revived ? 'Benção!' : 'Nova!');
  }
  if (stats.eraser > 0 || revived) fx.eraseBullets();
  if (stats.whistle > 0 || revived) fx.freezeMonsters(WHISTLE_TICKS);
  if (stats.panic > 0 && !fx.duel) p.panic = PANIC_TICKS;
}

/** Câmera Lenta: a monster bullet that comes within SLOW_AURA of the player loses speed, once. */
export function slowNear(bullets: Bullet[], p: { x: number; y: number }): void {
  for (const b of bullets) {
    if (b.slowed || Math.hypot(b.x - p.x, b.y - p.y) > SLOW_AURA) continue;
    b.slowed = true;
    b.vx *= SLOW_FACTOR;
    b.vy *= SLOW_FACTOR;
    // A bullet still held in place flies off slower too, and a rocket tops out lower.
    if (b.hold) b.hold.speed *= SLOW_FACTOR;
    if (b.vmax) b.vmax *= SLOW_FACTOR;
    if (b.accel) b.accel *= SLOW_FACTOR;
  }
}

/** True when the move input asks for movement. */
export const isMoving = (moveX: number, moveY: number): boolean => Math.hypot(moveX, moveY) > 0.1;
