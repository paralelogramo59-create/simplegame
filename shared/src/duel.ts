import { INVULN_TICKS, PLAYER_RADIUS } from './constants';
import { applyMove, fireShots, hurt, landedHit, moveBullets, steerBullets, tickShield, tickVampire } from './sim';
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
}

export function createDuel(players: { id: string; stats: Stats }[], obstacles: Obstacle[] = []): DuelSim {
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
    fireShots(sim, p, input, p.stats, shots);
    for (const b of shots) sim.bullets.push({ ...b, owner: p.id });
  }

  steerBullets(sim.bullets, (b) => sim.players.filter((p) => p.id !== (b as DuelBullet).owner && p.hp > 0));
  sim.bullets = moveBullets(sim.bullets, sim.obstacles) as DuelBullet[];
  for (const p of sim.players) if (p.invuln > 0) p.invuln--;
  sim.bullets = sim.bullets.filter((b) => {
    const target = sim.players.find((p) =>
      p.id !== b.owner && p.hp > 0 && Math.hypot(p.x - b.x, p.y - b.y) < b.radius + PLAYER_RADIUS);
    if (!target) return true;
    if (hurt(target, b.damage, target.stats)) {
      const shooter = sim.players.find((p) => p.id === b.owner);
      if (shooter) landedHit(shooter, shooter.stats);
    }
    return false;
  });

  const down = sim.players.filter((p) => p.hp <= 0);
  if (down.length > 0) {
    sim.over = true;
    sim.winner = down.length === 1 ? sim.players.find((p) => p.hp > 0)?.id ?? null : null;
  }
}
