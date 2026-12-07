import { INVULN_TICKS, PLAYER_RADIUS } from './constants';
import { applyMove, fireShots, hurt, landedHit, moveBullets, shardsOf, steerBullets, tickShield, tickVampire } from './sim';
import { explode, steerBoomerangs, stepBeams, type Beam, type ShotWorld } from './shots';
import type { Bullet, Input, Obstacle, Player, Stats } from './types';

/** Where each player starts: left and right of the arena's centre line. */
export const DUEL_SPAWN = [
  { x: 40, y: 72 },
  { x: 200, y: 72 },
] as const;

export interface DuelPlayer extends Player {
  id: string;
  stats: Stats;
}

export interface DuelBullet extends Bullet {
  owner: string;
}

export interface DuelSim {
  tick: number;
  players: DuelPlayer[];
  bullets: DuelBullet[];
  nextId: number;
  over: boolean;
  /** Id of the winner; null while running or on a draw. */
  winner: string | null;
  /** The arena's pillars. */
  obstacles: Obstacle[];
  /** Lasers, bolts, gas beams and blasts on screen, each with its shooter. */
  beams: (Beam & { owner: string })[];
  /** Seeded random state for chance in the duel (crits, dodges); advance with rand(). */
  rng: number;
}

export function createDuel(players: { id: string; stats: Stats }[], obstacles: Obstacle[] = [], seed = 1): DuelSim {
  return {
    tick: 0,
    players: players.map((p, i) => ({
      id: p.id,
      stats: p.stats,
      x: DUEL_SPAWN[i].x,
      y: DUEL_SPAWN[i].y,
      hp: p.stats.maxHp,
      fireCooldown: 0,
      invuln: 0,
      ...(p.stats.shield > 0 ? { shield: 1 } : {}),
    })),
    bullets: [],
    nextId: 1,
    over: false,
    winner: null,
    obstacles,
    beams: [],
    rng: (seed >>> 0) || 1,
  };
}

/**
 * What a duelist's shots meet: the pillars (which never break) and the other living
 * duelists; a hit goes through `hurt` and counts for the shooter's Vampiro.
 */
function worldFor(sim: DuelSim, shooter: DuelPlayer): ShotWorld {
  return {
    blockers: sim.obstacles,
    targets: sim.players.filter((p) => p.id !== shooter.id && p.hp > 0).map((p) => ({ key: p.id, x: p.x, y: p.y, r: PLAYER_RADIUS })),
    hit: (key, damage, repeat) => {
      const target = sim.players.find((p) => p.id === key);
      // A lasting beam's later pulses hurt through the invulnerability of the first.
      if (target && repeat) target.invuln = 0;
      if (target && hurt(target, damage, target.stats)) landedHit(shooter, shooter.stats);
    },
    home: shooter,
  };
}

/**
 * One fixed tick of a duel. Players with an input move and fire; bullets fly and
 * hurt anyone but their owner (respecting invulnerability); the duel ends on the
 * tick someone reaches 0 hp, as a draw if both do.
 */
export function stepDuel(sim: DuelSim, inputs: Record<string, Input | undefined>): void {
  sim.tick++;
  if (sim.over) return;

  for (const p of sim.players) {
    tickShield(p, p.stats);
    tickVampire(p);
  }
  for (const p of sim.players) {
    const input = inputs[p.id];
    if (p.hp <= 0 || !input) {
      if (p.fireCooldown > 0) p.fireCooldown--;
      continue;
    }
    applyMove(p, input, p.stats.speed, sim.obstacles);
    const shots: Bullet[] = [];
    fireShots(sim, p, input, p.stats, shots, sim.beams, worldFor(sim, p), p.id);
    for (const b of shots) sim.bullets.push({ ...b, owner: p.id });
  }

  const ownerOf = (b: Bullet) => sim.players.find((p) => p.id === (b as DuelBullet).owner);
  const nextId = () => sim.nextId++;
  steerBullets(sim.bullets, (b) => sim.players.filter((p) => p.id !== (b as DuelBullet).owner && p.hp > 0));
  // A slipper goes home to its shooter.
  sim.bullets = steerBoomerangs(sim.bullets, ownerOf) as DuelBullet[];
  sim.bullets = moveBullets(sim.bullets, sim.obstacles, undefined, (b) => {
    const shooter = ownerOf(b);
    if (b.kind === 'bomba' && shooter) explode(b, worldFor(sim, shooter), sim.beams, nextId, shooter.id);
  }) as DuelBullet[];
  for (const p of sim.players) if (p.invuln > 0) p.invuln--;
  const shards: DuelBullet[] = [];
  sim.bullets = sim.bullets.filter((b) => {
    const target = sim.players.find((p) =>
      p.id !== b.owner && p.hp > 0 && !b.hits.includes(p.id)
      && Math.hypot(p.x - b.x, p.y - b.y) < b.radius + PLAYER_RADIUS);
    if (!target) return true;
    const shooter = ownerOf(b);
    if (b.kind === 'bomba') {
      if (shooter) explode(b, worldFor(sim, shooter), sim.beams, nextId, shooter.id);
      return false;
    }
    const landed = hurt(target, b.damage, target.stats);
    if (landed && shooter) landedHit(shooter, shooter.stats);
    if (landed && shooter && shooter.stats.split > 0) shards.push(...shardsOf(b, nextId, target.id).map((s) => ({ ...s, owner: b.owner }) as DuelBullet));
    // A slipper flies on and can hit again on its way back.
    if (b.kind === 'bumerangue') {
      b.hits.push(target.id);
      return true;
    }
    return false;
  });
  sim.bullets.push(...shards);
  // Gas beams burn whoever walks into them, each with its own shooter's reach.
  sim.beams = sim.players.flatMap((p) =>
    stepBeams(sim.beams.filter((x) => x.owner === p.id), worldFor(sim, p)) as (Beam & { owner: string })[]);

  const down = sim.players.filter((p) => p.hp <= 0);
  if (down.length > 0) {
    sim.over = true;
    sim.winner = down.length === 1 ? sim.players.find((p) => p.hp > 0)?.id ?? null : null;
  }
}
