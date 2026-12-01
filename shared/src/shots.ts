import type { Bullet, Obstacle } from './types';

/**
 * What a shot is. A build shoots the kind of its newest shot item: plain bullets by default,
 * an instant laser, a short self-aiming bolt, exploding firecrackers, a slipper that comes
 * back, a gas beam charged by holding the aim, or ghost shots that fly through obstacles.
 */
export type ShotKind = 'bullet' | 'laser' | 'raio' | 'bomba' | 'bumerangue' | 'botijao' | 'lencol';

/** A firecracker's blast: radius (px) and how long it shows (ticks). */
export const BLAST_RADIUS = 14;
export const BLAST_TICKS = 8;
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
  hit(key: number | string, damage: number): void;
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
}

/** A firecracker goes off: every target in reach takes its damage once, breakables break, a blast shows. */
export function explode(b: Bullet, world: ShotWorld, beams: Beam[], nextId: () => number): void {
  for (const t of world.targets) {
    if (Math.hypot(t.x - b.x, t.y - b.y) < BLAST_RADIUS + t.r) world.hit(t.key, b.damage);
  }
  world.blast?.(b.x, b.y, BLAST_RADIUS);
  beams.push({ id: nextId(), kind: 'blast', x1: b.x, y1: b.y, x2: b.x, y2: b.y, width: BLAST_RADIUS * 2, ttl: BLAST_TICKS, damage: 0, hits: [] });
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

/** Beams count down and go when spent. */
export function stepBeams(beams: Beam[]): Beam[] {
  return beams.filter((b) => --b.ttl > 0);
}
