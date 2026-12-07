import { ROOM_H, ROOM_W, TICK_RATE, TILE } from './constants';
import type { Element, HitExtra } from './combat';
import type { Bullet, Obstacle, Stats } from './types';

/**
 * What a shot is. A build shoots the kind of its newest shot item: plain bullets by default,
 * an instant laser, a short self-aiming bolt, exploding firecrackers, a slipper that comes
 * back, a gas beam charged by holding the aim, or ghost shots that fly through obstacles.
 */
export type ShotKind = 'bullet' | 'laser' | 'raio' | 'bomba' | 'bumerangue' | 'botijao' | 'lencol' | 'foguete' | 'onda';

/** A firecracker's blast: radius (px) and how long it shows (ticks). */
export const BLAST_RADIUS = 14;
export const BLAST_TICKS = 8;
/**
 * A rocket starts at ROCKET_START of the shot speed, speeds up by ROCKET_ACCEL (times the shot
 * speed, per second) to at most ROCKET_MAX of it, and blasts ROCKET_BLAST px around.
 */
export const ROCKET_BLAST = 22;
export const ROCKET_START = 0.5;
export const ROCKET_MAX = 1.5;
export const ROCKET_ACCEL = 1.6;
/** Ticks a rocket needs to cover `range` px: it speeds up from ROCKET_START to ROCKET_MAX of `shotSpeed`, so it is not range / speed. */
export function rocketTicks(range: number, shotSpeed: number): number {
  let v = shotSpeed * ROCKET_START;
  let dist = 0;
  let ticks = 0;
  while (dist < range && ticks < 600) {
    v = Math.min(shotSpeed * ROCKET_MAX, v + shotSpeed * ROCKET_ACCEL / TICK_RATE);
    dist += v / TICK_RATE;
    ticks++;
  }
  return ticks;
}
/** A sound wave is slow (WAVE_SPEED of the shot speed), wide, goes through monsters, shoves them and wipes bullets it meets. */
export const WAVE_SPEED = 0.6;
export const WAVE_DAMAGE = 0.7;
export const WAVE_RADIUS = 7;
export const WAVE_SHOVE = 2.5;
/** True for the shots that go off in a blast: firecrackers and rockets. */
export const isBlast = (b: Bullet): boolean => b.kind === 'bomba' || b.kind === 'foguete';
/** A returning slipper is caught this close to its owner (px). */
export const BOOMERANG_CATCH = 6;
/** A slipper turned back has this long (ticks) to get home. */
export const BOOMERANG_RETURN = 120;

/** Something a shot can hit: an enemy on the floor, the rival in a duel. */
export interface ShotTarget {
  key: number | string;
  x: number;
  y: number;
  r: number;
}

/** What a shot meets: what blocks it, what it can hit, how a hit lands, where a slipper goes home. */
export interface ShotWorld {
  /** Shot-blocking rectangles (rocks, crates, dart traps, chests; duel pillars). */
  blockers: Obstacle[];
  targets: ShotTarget[];
  /** `repeat`: a lasting beam hitting again (a duel player is hurt through invulnerability). `extra`: how it got there and what it carries (see combat.ts). */
  hit(key: number | string, damage: number, repeat?: boolean, extra?: HitExtra): void;
  /** A blast also breaks what it can break (floor rocks and crates). */
  blast?(x: number, y: number, r: number): void;
  home?: { x: number; y: number };
}

/**
 * A shot drawn as a line or a burst rather than a flying bullet: a laser, a bolt segment,
 * the gas beam, or a firecracker's blast (a circle at x1, y1 of diameter `width`). Lives
 * `ttl` ticks; `hits` keeps a gas beam from hitting the same target twice.
 */
export interface Beam {
  id: number;
  kind: 'laser' | 'raio' | 'botijao' | 'blast';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  ttl: number;
  damage: number;
  hits: (number | string)[];
  owner?: string;
  /** A critical hit's beam: its damage is already doubled. */
  crit?: boolean;
  /** A gas jet that blasts where it ends, with this damage (gas and fire or a spark). */
  boom?: number;
}

/** The blast at the end of a gas jet that met fire or a spark: how much of the jet's damage it does. */
export const GAS_BOOM = 0.8;
/** A laser with mirrors bounces off walls at most this many times. */
export const MIRROR_MAX = 2;

/** A firecracker goes off: every target in reach takes its damage once, breakables break, a blast shows (owned by its shooter in duels). */
export function explode(b: Bullet, world: ShotWorld, beams: Beam[], nextId: () => number, owner?: string): void {
  blastPoint(b.x, b.y, b.kind === 'foguete' ? ROCKET_BLAST : BLAST_RADIUS, b.damage, b.crit, world, beams, nextId, owner);
}

/** A blast at a point: every target in reach takes `damage` once, breakables break, and it shows. */
export function blastPoint(
  x: number, y: number, radius: number, damage: number, crit: boolean | undefined,
  world: ShotWorld, beams: Beam[], nextId: () => number, owner?: string,
): void {
  for (const t of world.targets) {
    if (Math.hypot(t.x - x, t.y - y) < radius + t.r) world.hit(t.key, damage, false, { via: 'blast', crit, at: { x, y } });
  }
  world.blast?.(x, y, radius);
  beams.push({
    id: nextId(), kind: 'blast', x1: x, y1: y, x2: x, y2: y, width: radius * 2, ttl: BLAST_TICKS, damage: 0, hits: [],
    ...(owner !== undefined ? { owner } : {}),
  });
}

/**
 * Returning slippers fly straight at their home at their own speed; caught within
 * BOOMERANG_CATCH, or gone when there is no home any more. Returns the slippers still flying.
 */
export function steerBoomerangs(bullets: Bullet[], homeOf: (b: Bullet) => { x: number; y: number } | undefined): Bullet[] {
  return bullets.filter((b) => {
    if (b.kind !== 'bumerangue' || !b.back) return true;
    const home = homeOf(b);
    if (!home) return false;
    const dx = home.x - b.x, dy = home.y - b.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= BOOMERANG_CATCH) return false;
    const speed = Math.hypot(b.vx, b.vy);
    b.vx = (dx / dist) * speed;
    b.vy = (dy / dist) * speed;
    return true;
  });
}

/** Laser: shown for LASER_TICKS, LASER_WIDTH px wide. */
export const LASER_TICKS = 6;
export const LASER_WIDTH = 2;
/** Bolt: reaches RAIO_RANGE of the shot range, locks on within RAIO_CONE either side of the aim, jumps RAIO_JUMPS times up to RAIO_JUMP px. */
export const RAIO_RANGE = 1;
export const RAIO_CONE = (50 * Math.PI) / 180;
export const RAIO_JUMP = 60;
export const RAIO_JUMPS = 3;
export const RAIO_TICKS = 6;
export const RAIO_WIDTH = 2;
/** Gas beam: CHARGE_TICKS of aiming to charge; lasts GAS_TICKS, GAS_WIDTH px wide, GAS_DAMAGE times the damage, GAS_RANGE times the range. */
export const CHARGE_TICKS = 30;
export const GAS_TICKS = 36;
/** The gas beam hurts everything on it every GAS_PULSE ticks while it lasts: GAS_TICKS / GAS_PULSE times. */
export const GAS_PULSE = 12;
export const GAS_WIDTH = 6;
export const GAS_DAMAGE = 1.25;
export const GAS_RANGE = 1.5;

/**
 * Where a ray from (x, y) at `angle` stops: after `length`, at the first blocker, or at the
 * room's inner walls, whichever comes first.
 */
export function rayEnd(x: number, y: number, angle: number, length: number, blockers: Obstacle[]): { x: number; y: number } {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  let t = length;
  // The walls: the ray leaves the inside box.
  if (dx > 0) t = Math.min(t, (ROOM_W - TILE - x) / dx);
  if (dx < 0) t = Math.min(t, (TILE - x) / dx);
  if (dy > 0) t = Math.min(t, (ROOM_H - TILE - y) / dy);
  if (dy < 0) t = Math.min(t, (TILE - y) / dy);
  for (const o of blockers) {
    const hit = entry(x, y, dx, dy, o);
    if (hit !== null && hit < t) t = hit;
  }
  t = Math.max(0, t);
  return { x: x + dx * t, y: y + dy * t };
}

/** Distance along the ray at which it enters the rectangle, or null if it never does (ahead of it). */
function entry(x: number, y: number, dx: number, dy: number, o: Obstacle): number | null {
  let t0 = 0, t1 = Infinity;
  for (const [p, d, lo, hi] of [[x, dx, o.x, o.x + o.w], [y, dy, o.y, o.y + o.h]]) {
    if (Math.abs(d) < 1e-12) {
      if (p <= lo || p >= hi) return null;
      continue;
    }
    const a = (lo - p) / d, b = (hi - p) / d;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
    if (t0 >= t1) return null;
  }
  return t0;
}

/** The target's circle comes within half the beam's width of its segment. */
export function segmentHits(t: ShotTarget, b: Beam): boolean {
  const vx = b.x2 - b.x1, vy = b.y2 - b.y1;
  const len2 = vx * vx + vy * vy;
  const k = len2 > 0 ? Math.max(0, Math.min(1, ((t.x - b.x1) * vx + (t.y - b.y1) * vy) / len2)) : 0;
  return Math.hypot(t.x - (b.x1 + vx * k), t.y - (b.y1 + vy * k)) <= t.r + b.width / 2;
}

/** How far this shot kind reaches, in units of the shot range. */
export function shotReach(shot: string): number {
  return shot === 'raio' ? RAIO_RANGE : shot === 'botijao' ? GAS_RANGE : 1;
}

/**
 * Where a shot aimed along (aimX, aimY) from `from` ends: at the end of its reach or at the
 * first wall or blocker before that. Null when nothing is aimed (the sights show it).
 */
export function aimEnd(
  from: { x: number; y: number }, aimX: number, aimY: number, stats: Pick<Stats, 'range' | 'shot'>, blockers: Obstacle[],
): { x: number; y: number } | null {
  if (!Number.isFinite(aimX) || !Number.isFinite(aimY) || (aimX === 0 && aimY === 0)) return null;
  // A ghost sheet goes through rocks and pillars; only the walls stop it.
  return rayEnd(from.x, from.y, Math.atan2(aimY, aimX), stats.range * shotReach(stats.shot), stats.shot === 'lencol' ? [] : blockers);
}

const angleGap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/**
 * One instant or lasting beam from `from` at `angle`. Laser: to the shot range, hits every
 * target on it now. Bolt: locks onto the nearest target in its cone with a clear line, then
 * jumps on to nearby ones (one beam per jump), or flies straight when nothing is in reach.
 * Gas: a thick beam that hits what is on it now and, while it lasts, whatever walks in.
 */
export function fireBeam(
  kind: 'laser' | 'raio' | 'botijao',
  from: { x: number; y: number },
  angle: number,
  stats: Stats,
  world: ShotWorld,
  beams: Beam[],
  nextId: () => number,
  owner?: string,
  /** The damage this shot really does (conditions and crits already counted) and whether it is a crit. */
  shot: { damage?: number; crit?: boolean; el?: Element } = {},
): void {
  const base = shot.damage ?? stats.damage;
  const crit = shot.crit === true;
  const add = (b: Omit<Beam, 'id' | 'hits' | 'owner' | 'crit'>): Beam => {
    const beam: Beam = { ...b, id: nextId(), hits: [], ...(owner !== undefined ? { owner } : {}), ...(crit ? { crit } : {}) };
    beams.push(beam);
    return beam;
  };
  const strike = (beam: Beam) => {
    for (const t of world.targets) {
      if (beam.hits.includes(t.key) || !segmentHits(t, beam)) continue;
      beam.hits.push(t.key);
      world.hit(t.key, beam.damage, false, { via: 'beam', crit, el: shot.el });
    }
  };
  if (kind === 'laser' || kind === 'botijao') {
    const gas = kind === 'botijao';
    // Espelho: a laser meets a wall and carries on as far as its reach goes, at most as many times as it can bounce.
    const mirrors = !gas && stats.syn.includes('espelho') ? Math.min(MIRROR_MAX, stats.bounce) : 0;
    const boom = gas && (stats.syn.includes('vazamento') || stats.syn.includes('faiscaNoGas')) ? base * GAS_DAMAGE * GAS_BOOM : undefined;
    let at = { x: from.x, y: from.y }, heading = angle, left = gas ? stats.range * GAS_RANGE : stats.range;
    let hits: (number | string)[] = [];
    for (let leg = 0; leg <= mirrors && left > 0.5; leg++) {
      const end = rayEnd(at.x, at.y, heading, left, world.blockers);
      const beam = add({
        kind, x1: at.x, y1: at.y, x2: end.x, y2: end.y,
        width: gas ? GAS_WIDTH : LASER_WIDTH, ttl: gas ? GAS_TICKS : LASER_TICKS, damage: gas ? base * GAS_DAMAGE : base,
        ...(boom !== undefined ? { boom } : {}),
      });
      beam.hits = hits;
      strike(beam);
      hits = beam.hits;
      left -= Math.hypot(end.x - at.x, end.y - at.y);
      if (leg === mirrors) break;
      const wallX = Math.abs(end.x - TILE) < 0.01 || Math.abs(end.x - (ROOM_W - TILE)) < 0.01;
      const wallY = Math.abs(end.y - TILE) < 0.01 || Math.abs(end.y - (ROOM_H - TILE)) < 0.01;
      if (!wallX && !wallY) break;
      if (wallX) heading = Math.PI - heading;
      if (wallY) heading = -heading;
      at = end;
    }
    return;
  }
  const reach = stats.range * RAIO_RANGE;
  const clear = (a: { x: number; y: number }, t: ShotTarget) => {
    const d = Math.hypot(t.x - a.x, t.y - a.y);
    const end = rayEnd(a.x, a.y, Math.atan2(t.y - a.y, t.x - a.x), d, world.blockers);
    return Math.hypot(end.x - a.x, end.y - a.y) >= d - t.r;
  };
  const near = world.targets
    .filter((t) => Math.hypot(t.x - from.x, t.y - from.y) <= reach + t.r
      && angleGap(Math.atan2(t.y - from.y, t.x - from.x), angle) <= RAIO_CONE && clear(from, t))
    .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  if (near.length === 0) {
    const end = rayEnd(from.x, from.y, angle, reach, world.blockers);
    add({ kind, x1: from.x, y1: from.y, x2: end.x, y2: end.y, width: RAIO_WIDTH, ttl: RAIO_TICKS, damage: base });
    return;
  }
  const struck: (number | string)[] = [];
  let at: { x: number; y: number } = from;
  let target: ShotTarget | undefined = near[0];
  for (let jump = 0; target && jump <= RAIO_JUMPS + stats.chain; jump++) {
    add({ kind, x1: at.x, y1: at.y, x2: target.x, y2: target.y, width: RAIO_WIDTH, ttl: RAIO_TICKS, damage: base });
    struck.push(target.key);
    world.hit(target.key, base, false, { via: 'beam', el: shot.el ?? 'shock', crit });
    at = target;
    const here: ShotTarget = target;
    target = world.targets
      .filter((t) => !struck.includes(t.key) && Math.hypot(t.x - here.x, t.y - here.y) <= RAIO_JUMP && clear(here, t))
      .sort((a, b) => Math.hypot(a.x - here.x, a.y - here.y) - Math.hypot(b.x - here.x, b.y - here.y))[0];
  }
}

/** A gas beam hurts everything on it again every GAS_PULSE ticks; every beam counts down and goes when spent. */
export function stepBeams(beams: Beam[], world?: ShotWorld, nextId?: () => number): Beam[] {
  const blasts: Beam[] = [];
  const kept = beams.filter((b) => {
    if (b.kind === 'botijao' && world) {
      // A new pulse: whoever is still (or newly) on the beam is hit again.
      if (b.ttl < GAS_TICKS && b.ttl % GAS_PULSE === 0) b.hits = [];
      for (const t of world.targets) {
        if (b.hits.includes(t.key) || !segmentHits(t, b)) continue;
        b.hits.push(t.key);
        world.hit(t.key, b.damage, true, { via: 'beam', crit: b.crit });
      }
    }
    if (--b.ttl > 0) return true;
    // A gas jet that met fire or a spark goes off where it ends.
    if (b.boom !== undefined && world && nextId) blastPoint(b.x2, b.y2, BLAST_RADIUS, b.boom, b.crit, world, blasts, nextId, b.owner);
    return false;
  });
  return blasts.length > 0 ? [...kept, ...blasts] : kept;
}
