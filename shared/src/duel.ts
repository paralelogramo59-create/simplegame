import { prepareHit, tickFx, type HitExtra } from './combat';
import { DUEL_DOT_SCALE, DUEL_HIT_CAP, PLAYER_RADIUS } from './constants';
import { ORBIT_BODY, ORBIT_DAMAGE, ORBIT_REPEAT, orbitPoints } from './floorperks';
import { afterHurt, isMoving, speedOf, tickPlayer } from './perks';
import { applyMove, fireShots, hurt, landedHit, moveBullets, popShards, shardsOf, steerBullets, tickShield, tickVampire, tryRevive } from './sim';
import { explode, isBlast, steerBoomerangs, stepBeams, type Beam, type ShotWorld } from './shots';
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
      ...(p.stats.armor > 0 ? { armor: p.stats.armor } : {}),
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
    hit: (key, damage, repeat, extra) => {
      const target = sim.players.find((p) => p.id === key);
      // A lasting beam's later pulses hurt through the invulnerability of the first.
      if (target && repeat) target.invuln = 0;
      if (target) strikePlayer(sim, target, shooter, damage, extra ?? {});
    },
    home: shooter,
  };
}

/**
 * A hit on a duelist: the shooter's elements shape the damage (marks, reactions), the hit goes
 * through `hurt`, and only a hit that landed puts statuses on the target and counts for Vampiro.
 */
function strikePlayer(sim: DuelSim, target: DuelPlayer, shooter: DuelPlayer, damage: number, extra: HitExtra): boolean {
  const prepared = prepareHit(target, (target.fx ??= {}), damage, shooter.stats, extra, { duel: true });
  const landed = hurt(target, Math.min(prepared.damage, DUEL_HIT_CAP), target.stats, sim);
  if (landed) {
    prepared.commit();
    landedHit(shooter, shooter.stats);
  }
  return landed;
}

/**
 * Burn and poison cost a duelist health a whole half heart at a time, without a new invulnerability or a
 * thought for armor; a come-back from the dead still saves them from it.
 */
function dotHurt(p: DuelPlayer, damage: number): void {
  p.dot = (p.dot ?? 0) + damage;
  const whole = Math.floor(p.dot);
  if (whole <= 0) return;
  p.dot -= whole;
  p.hp = Math.max(0, p.hp - whole);
  tryRevive(p, p.stats);
}

/**
 * Circling bodies guard a duelist: they eat the rival's bullets that touch them and hurt a rival who
 * walks into them (with the owner's elements, at most once every ORBIT_REPEAT ticks).
 */
function orbitStep(sim: DuelSim): void {
  for (const owner of sim.players) {
    if (owner.hp <= 0 || owner.stats.orbit <= 0) continue;
    const points = orbitPoints(sim.tick, owner, owner.stats.orbit);
    sim.bullets = sim.bullets.filter((b) => b.owner === owner.id || !points.some((o) => Math.hypot(b.x - o.x, b.y - o.y) < b.radius + ORBIT_BODY));
    for (const target of sim.players) {
      if (target.id === owner.id || target.hp <= 0) continue;
      const fx = (target.fx ??= {});
      if ((fx.orb ?? 0) > 0) continue;
      if (!points.some((o) => Math.hypot(target.x - o.x, target.y - o.y) < PLAYER_RADIUS + ORBIT_BODY)) continue;
      strikePlayer(sim, target, owner, Math.max(0.5, owner.stats.damage * ORBIT_DAMAGE), { via: 'orbit' });
      fx.orb = ORBIT_REPEAT;
    }
  }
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
    const input = inputs[p.id];
    tickPlayer(p, input ? isMoving(input.moveX, input.moveY) : false);
    if (p.fx) {
      const fx = p.fx;
      // A come-back from the dead (in dotHurt) wipes the statuses: what was due on that tick is gone with them.
      tickFx(fx, (d) => { if (p.fx === fx) dotHurt(p, d * DUEL_DOT_SCALE); });
      // Frozen: cannot shoot. Slowed by ice: the gun reloads at half pace (movement is never touched: the phone predicts it).
      if (fx && (fx.frozen ?? 0) > 0) p.fireCooldown = Math.max(p.fireCooldown, 2);
      else if (fx && (fx.ice ?? 0) > 0 && sim.tick % 2 === 0 && p.fireCooldown > 0) p.fireCooldown++;
    }
  }
  for (const p of sim.players) {
    const input = inputs[p.id];
    if (p.hp <= 0 || !input) {
      if (p.fireCooldown > 0) p.fireCooldown--;
      continue;
    }
    applyMove(p, input, speedOf(p, p.stats), sim.obstacles);
    const shots: Bullet[] = [];
    fireShots(sim, p, input, p.stats, shots, sim.beams, worldFor(sim, p), p.id);
    for (const b of shots) sim.bullets.push({ ...b, owner: p.id });
  }

  const ownerOf = (b: Bullet) => sim.players.find((p) => p.id === (b as DuelBullet).owner);
  const nextId = () => sim.nextId++;
  steerBullets(sim.bullets, (b) => sim.players.filter((p) => p.id !== (b as DuelBullet).owner && p.hp > 0));
  // A slipper goes home to its shooter.
  sim.bullets = steerBoomerangs(sim.bullets, ownerOf) as DuelBullet[];
  const popped: DuelBullet[] = [];
  sim.bullets = moveBullets(sim.bullets, sim.obstacles, undefined, (b) => {
    const shooter = ownerOf(b);
    if (isBlast(b) && shooter) explode(b, worldFor(sim, shooter), sim.beams, nextId, shooter.id);
    else if (b.pop) popped.push(...popShards(b, nextId).map((s) => ({ ...s, owner: (b as DuelBullet).owner }) as DuelBullet));
  }) as DuelBullet[];
  sim.bullets.push(...popped);
  // Sound waves wipe the rival's bullets they roll over (other waves pass through).
  const waves = sim.bullets.filter((b) => b.kind === 'onda');
  if (waves.length > 0) {
    sim.bullets = sim.bullets.filter((b) => b.kind === 'onda' || !waves.some((w) => w.owner !== b.owner && Math.hypot(b.x - w.x, b.y - w.y) < w.radius + b.radius));
  }
  orbitStep(sim);
  for (const p of sim.players) if (p.invuln > 0) p.invuln--;
  const shards: DuelBullet[] = [];
  sim.bullets = sim.bullets.filter((b) => {
    const target = sim.players.find((p) =>
      p.id !== b.owner && p.hp > 0 && !b.hits.includes(p.id)
      && Math.hypot(p.x - b.x, p.y - b.y) < b.radius + PLAYER_RADIUS);
    if (!target) return true;
    const shooter = ownerOf(b);
    if (isBlast(b)) {
      if (shooter) explode(b, worldFor(sim, shooter), sim.beams, nextId, shooter.id);
      return false;
    }
    const landed = shooter ? strikePlayer(sim, target, shooter, b.damage, { via: b.kind === 'onda' ? 'blast' : 'bullet', el: b.el, crit: b.crit }) : hurt(target, b.damage, target.stats, sim);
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
    stepBeams(sim.beams.filter((x) => x.owner === p.id), worldFor(sim, p), nextId) as (Beam & { owner: string })[]);

  // A hit that landed sets off its victim's triggers (a ring of shots, wiped bullets, a come-back).
  for (const p of sim.players) {
    if (!p.hurtFlag) continue;
    afterHurt(p, p.stats, {
      bullets: (list) => { for (const b of list) sim.bullets.push({ ...b, owner: p.id }); },
      eraseBullets: () => { sim.bullets = sim.bullets.filter((b) => b.owner === p.id); },
      freezeMonsters: () => {},
      duel: true,
      nextId: () => sim.nextId++,
    });
  }

  const down = sim.players.filter((p) => p.hp <= 0);
  if (down.length > 0) {
    sim.over = true;
    sim.winner = down.length === 1 ? sim.players.find((p) => p.hp > 0)?.id ?? null : null;
  }
}
