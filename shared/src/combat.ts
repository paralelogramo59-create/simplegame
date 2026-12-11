import { ENEMY, TOTEM_REDUCE, isBoss } from './constants';
import { totemShielded } from './blocks';
import { RAIO_TICKS } from './shots';
import type { Enemy, Fx, RoomState, SimEvent, Stats } from './types';

/** The elements a hit can carry. Reactions happen where two of them meet on one body. */
export type Element = 'fire' | 'poison' | 'ice' | 'shock' | 'wet' | 'oil' | 'fear' | 'mark';
const ORDER: readonly Element[] = ['fire', 'poison', 'ice', 'shock', 'wet', 'oil', 'fear', 'mark'];

/** How a hit got there: a bullet, a beam, a blast, a circling body, an arc of shock. */
export type Via = 'bullet' | 'beam' | 'blast' | 'orbit' | 'arc';

export interface HitExtra {
  via?: Via;
  /** An element this shot carries whatever the build's own (rainbow, chaos, a bolt's shock). */
  el?: Element;
  crit?: boolean;
  /** Where a blast went off (to shove monsters away from it). */
  at?: { x: number; y: number };
}

export const BURN_TICKS = 75;
export const BURN_EVERY = 15;
export const BURN_DAMAGE = 0.5;
export const POISON_TICKS = 150;
export const POISON_EVERY = 20;
export const POISON_DAMAGE = 0.3;
export const POISON_MAX = 4;
export const ICE_TICKS = 90;
export const ICE_HITS = 3;
export const FREEZE_TICKS = 45;
/**
 * After a freeze ends (or is broken), a body cannot be frozen again for this long; and a body that is
 * still frozen is not frozen for longer. Without both, a wet, icy build landing a hit every second
 * would keep a duelist from ever shooting again.
 */
export const THAW_TICKS = 90;
export const SHOCK_TICKS = 24;
export const WET_TICKS = 150;
export const OIL_TICKS = 180;
export const MARK_TICKS = 150;
export const FEAR_TICKS = 90;
export const MARK_BONUS = 1.15;
/**
 * What the reactions do to the hit that sets them off (a body reacts once per REACT_COOLDOWN, so they are
 * the odd big hit, not a multiplier on everything): times the damage, or (smoke) added to it.
 */
export const SHORT_CIRCUIT = 1.8;
export const COMBUSTION = 1.3;
export const SHATTER = 1.6;
export const BULLSEYE = 1.3;
export const TOXIC_SMOKE = 0.5;
/** A body takes one reaction per REACT_COOLDOWN ticks. */
export const REACT_COOLDOWN = 18;
/** Shock arcs reach this far (px) and do this share of the hit; each further jump does 70% of the one before. */
export const ARC_RANGE = 48;
export const ARC_DAMAGE = 0.5;

/** Names of the reactions (also the names of the synergies that announce them). */
export const REACTION = {
  shortCircuit: 'Curto-Circuito',
  deepFreeze: 'Congelou Geral',
  combustion: 'Combustão',
  spark: 'Faísca',
  toxicSmoke: 'Fumaça Tóxica',
  hiss: 'Chuá',
  oilWater: 'Água e Óleo',
  thermalShock: 'Choque Térmico',
  shatter: 'Estilhaçou',
  bullseye: 'Na Mosca',
} as const;
/** The reactions that work against the player's own build. */
const BAD: readonly string[] = [REACTION.hiss, REACTION.oilWater, REACTION.thermalShock];

/** The elements this build's hits carry, plus the shot's own. */
export function elementsOf(stats: Stats, extra?: Element): Element[] {
  const out: Element[] = [];
  for (const e of ORDER) if (stats[e] > 0) out.push(e);
  if (extra && !out.includes(extra)) out.push(extra);
  return out;
}

const TIMED: (keyof Fx)[] = ['ice', 'shock', 'wet', 'oil', 'mark', 'fear', 'frozen', 'react', 'orb', 'thaw'];

/** The statuses a body can show, most telling first (also the bit order of `statusMask`). */
export const STATUSES = ['frozen', 'burn', 'poison', 'shock', 'ice', 'mark', 'fear', 'oil', 'wet'] as const;
export type Status = (typeof STATUSES)[number];

/** The statuses on a body right now, most telling first. */
export function statusesOf(fx: Fx | undefined): Status[] {
  if (!fx) return [];
  return STATUSES.filter((s) => (fx[s] ?? 0) > 0);
}

/** The statuses as one number, a bit each in the order of STATUSES: all a duel sends of them. */
export function statusMask(fx: Fx | undefined): number {
  return STATUSES.reduce((mask, s, i) => ((fx?.[s] ?? 0) > 0 ? mask | (1 << i) : mask), 0);
}

/** The statuses a mask stands for, most telling first. */
export function statusesOfMask(mask: number): Status[] {
  return STATUSES.filter((_, i) => (mask & (1 << i)) !== 0);
}

export function hasStatus(fx: Fx | undefined): boolean {
  if (!fx) return false;
  return (fx.burn ?? 0) > 0 || (fx.poison ?? 0) > 0 || TIMED.some((k) => ((fx[k] as number | undefined) ?? 0) > 0);
}

export interface Prepared {
  /** Damage after marks, crits-on-mark and reactions. */
  damage: number;
  /** Puts the statuses on the body; the caller does this once the hit has really landed. */
  commit(): void;
}

/**
 * What a hit does to a body's statuses. The damage comes back adjusted (a mark, a reaction);
 * `commit` then applies the new statuses and shows a reaction's name. A body with no status
 * hit by a build with no element is untouched: same damage, nothing to commit.
 *
 * `boss`: bosses cannot be frozen or frightened. `duel`: no fear (it would move a body the
 * server does not own), and shock is for the caller to turn into something.
 */
export function prepareHit(
  at: { x: number; y: number }, fx: Fx, damage: number, stats: Stats, extra: HitExtra,
  opts: { boss?: boolean; duel?: boolean; events?: SimEvent[] } = {},
): Prepared {
  const els = elementsOf(stats, extra.el);
  if (els.length === 0 && !hasStatus(fx)) return { damage, commit: () => {} };

  let dmg = damage;
  let name: string | undefined;
  type Eff = () => void;
  let react: Eff | undefined;
  const ready = (fx.react ?? 0) <= 0;
  if ((fx.mark ?? 0) > 0) {
    dmg *= MARK_BONUS;
    if (extra.crit) {
      dmg *= BULLSEYE;
      // The damage is always there; its name shows at most once per cooldown, like any reaction.
      if (ready) {
        name = REACTION.bullseye;
        react = () => {};
      }
    }
  }
  const inc = new Set<Element>(els);
  const wet = (fx.wet ?? 0) > 0, oiled = (fx.oil ?? 0) > 0, burning = (fx.burn ?? 0) > 0;
  const iced = (fx.ice ?? 0) > 0, frozen = (fx.frozen ?? 0) > 0, poisoned = (fx.poison ?? 0) > 0;
  const wetIn = wet || inc.has('wet'), oilIn = oiled || inc.has('oil');
  /** Whether a freeze would take: not a boss, not already frozen, not just thawed. */
  const canFreeze = (): boolean => !opts.boss && (fx.frozen ?? 0) <= 0 && (fx.thaw ?? 0) <= 0;
  const freeze = (ticks: number): void => {
    if (canFreeze()) fx.frozen = ticks;
  };
  /** Breaks a freeze: the body is out of it, and cannot be frozen again for a while. */
  const unfreeze = (): void => {
    if ((fx.frozen ?? 0) > 0) fx.thaw = THAW_TICKS;
    fx.frozen = 0;
  };
  if (ready) {
    if (inc.has('shock') && wetIn) {
      name = REACTION.shortCircuit;
      dmg *= SHORT_CIRCUIT;
      react = () => { freeze(15); fx.wet = 0; inc.delete('wet'); };
    } else if (inc.has('ice') && wetIn && canFreeze()) {
      name = REACTION.deepFreeze;
      react = () => { freeze(FREEZE_TICKS + 15); fx.wet = 0; inc.delete('wet'); };
    } else if (inc.has('fire') && oilIn) {
      name = REACTION.combustion;
      dmg *= COMBUSTION;
      react = () => { fx.burn = BURN_TICKS * 2; fx.oil = 0; inc.delete('oil'); inc.delete('fire'); };
    } else if (inc.has('shock') && oilIn) {
      name = REACTION.spark;
      react = () => { fx.burn = Math.max(fx.burn ?? 0, BURN_TICKS); fx.oil = 0; inc.delete('oil'); };
    } else if ((inc.has('fire') && (poisoned || inc.has('poison'))) || (inc.has('poison') && burning)) {
      name = REACTION.toxicSmoke;
      dmg += TOXIC_SMOKE;
      react = () => { if (!opts.boss && !opts.duel) fx.fear = 45; };
    } else if (inc.has('fire') && wetIn || inc.has('wet') && burning) {
      name = REACTION.hiss;
      react = () => { fx.burn = 0; inc.delete('fire'); };
    } else if (inc.has('oil') && wetIn || inc.has('wet') && oilIn) {
      name = REACTION.oilWater;
      react = () => { fx.wet = 0; fx.oil = 0; inc.delete('wet'); inc.delete('oil'); };
    } else if (inc.has('fire') && (iced || frozen || inc.has('ice')) || inc.has('ice') && burning) {
      name = REACTION.thermalShock;
      react = () => { fx.burn = 0; fx.ice = 0; unfreeze(); inc.delete('fire'); inc.delete('ice'); };
    } else if (frozen && (extra.via === 'blast' || dmg >= 2.2)) {
      name = REACTION.shatter;
      dmg *= SHATTER;
      react = () => { unfreeze(); fx.ice = 0; };
    }
  }

  const commit = () => {
    react?.();
    for (const e of inc) {
      const level = e === extra.el && stats[e] === 0 ? 1 : stats[e];
      if (e === 'fire') fx.burn = Math.max(fx.burn ?? 0, BURN_TICKS + 30 * (level - 1));
      else if (e === 'poison') {
        fx.poison = POISON_TICKS + 30 * (level - 1);
        fx.poisonN = Math.min(POISON_MAX, (fx.poisonN ?? 0) + 1);
      } else if (e === 'ice') {
        fx.ice = ICE_TICKS + 30 * (level - 1);
        fx.iceHits = (fx.iceHits ?? 0) + 1;
        if (fx.iceHits >= ICE_HITS) {
          fx.iceHits = 0;
          freeze(FREEZE_TICKS);
        }
      } else if (e === 'shock') fx.shock = SHOCK_TICKS;
      else if (e === 'wet') fx.wet = WET_TICKS + 30 * (level - 1);
      else if (e === 'oil') fx.oil = OIL_TICKS + 30 * (level - 1);
      else if (e === 'mark') fx.mark = MARK_TICKS + 30 * (level - 1);
      else if (e === 'fear' && !opts.boss && !opts.duel) fx.fear = FEAR_TICKS + 30 * (level - 1);
    }
    if (react) fx.react = REACT_COOLDOWN;
    if (name && opts.events) opts.events.push({ t: 'react', name, x: at.x, y: at.y, good: !BAD.includes(name) });
  };
  return { damage: dmg, commit };
}

/**
 * One tick of a body's statuses: burn and poison hurt through `dot` (which must not touch
 * invulnerability), every timer counts down.
 */
export function tickFx(fx: Fx | undefined, dot: (damage: number) => void): void {
  if (!fx) return;
  // Each has its own beat: a status renewed by every shot must not hurt once per shot.
  if ((fx.burn ?? 0) > 0) {
    const t = (fx.burnT || BURN_EVERY) - 1;
    fx.burnT = t;
    if (t === 0) dot(BURN_DAMAGE);
    --fx.burn!;
  } else if (fx.burnT) fx.burnT = 0;
  if ((fx.poison ?? 0) > 0) {
    const t = (fx.poisonT || POISON_EVERY) - 1;
    fx.poisonT = t;
    if (t === 0) dot(POISON_DAMAGE * (fx.poisonN ?? 1));
    if (--fx.poison! === 0) fx.poisonN = 0;
  } else if (fx.poisonT) fx.poisonT = 0;
  const wasFrozen = (fx.frozen ?? 0) > 0;
  for (const k of TIMED) if (((fx[k] as number | undefined) ?? 0) > 0) (fx[k] as number)--;
  if (wasFrozen && (fx.frozen ?? 0) <= 0) fx.thaw = THAW_TICKS;
}

/**
 * Takes health off a monster and returns how much it lost. A boss cannot skip a stage: whatever the blow, burn or
 * poison, it stops at the line of the stage its script has entered (half its health, then a quarter). The flags alone
 * do not move the line, because a freeze can stop the script from running while the flags are already set. While the
 * boss gathers itself for the new stage nothing hurts it.
 */
export function damageEnemy(e: Enemy, damage: number): number {
  if (!isBoss(e.kind)) {
    e.hp -= damage;
    return damage;
  }
  if ((e.hold ?? 0) > 0) return 0;
  const max = e.maxHp ?? ENEMY[e.kind].hp;
  const entered = e.bs?.stage ?? 1;
  const line = entered >= 3 ? -Infinity : entered === 2 ? max / 4 : max / 2;
  const before = e.hp;
  e.hp = Math.max(before - damage, Math.min(before, line));
  return before - e.hp;
}

/** A hit on a floor monster through the build's elements. Returns the damage dealt. */
export function strikeEnemy(state: RoomState, e: Enemy, damage: number, stats: Stats, extra: HitExtra): number {
  if ((e.hold ?? 0) > 0) return 0;
  const warded = !isBoss(e.kind) && totemShielded(state.blocks, e.x, e.y);
  const prepared = prepareHit(e, (e.fx ??= {}), warded ? damage * TOTEM_REDUCE : damage, stats, extra, { boss: isBoss(e.kind), events: state.events });
  const dealt = damageEnemy(e, prepared.damage);
  prepared.commit();
  if (extra.crit) state.events?.push({ t: 'crit', x: e.x, y: e.y });
  return dealt;
}

/**
 * Shock arcs: from a monster just hit, a bolt jumps to the nearest other one in reach (and on,
 * `chain` more times), each jump doing a smaller share. Arcs carry shock but never arc again.
 */
export function arcFrom(state: RoomState, from: Enemy, damage: number, stats: Stats): void {
  const struck = new Set<number>([from.id]);
  let at: Enemy = from;
  let dmg = damage * ARC_DAMAGE;
  for (let jump = 0; jump <= stats.chain; jump++) {
    let best: Enemy | undefined;
    let bestDist = ARC_RANGE;
    for (const e of state.enemies) {
      if (e.air || e.hp <= 0 || struck.has(e.id)) continue;
      const d = Math.hypot(e.x - at.x, e.y - at.y);
      if (d <= bestDist) {
        best = e;
        bestDist = d;
      }
    }
    if (!best) return;
    state.beams.push({ id: state.nextId++, kind: 'raio', x1: at.x, y1: at.y, x2: best.x, y2: best.y, width: 2, ttl: RAIO_TICKS, damage: 0, hits: [] });
    // A boss gathering itself soaks the arc up, as it soaks up a shot: the arc goes no further.
    if ((best.hold ?? 0) > 0) return;
    strikeEnemy(state, best, dmg, stats, { via: 'arc', el: 'shock' });
    struck.add(best.id);
    at = best;
    dmg *= 0.7;
  }
}
