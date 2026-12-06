import type { EnemyKind, Role } from './types';

/** The four places: Porão (1), Esgoto (2), Fornalha (3), Biblioteca (4). */
export type Phase = 1 | 2 | 3 | 4;
export const PHASES: readonly Phase[] = [1, 2, 3, 4];
export const PHASE_NAME: Record<Phase, string> = { 1: 'Porão', 2: 'Esgoto', 3: 'Fornalha', 4: 'Biblioteca' };

/**
 * The phase of a round: a best of 3 goes one phase deeper each round (round 3 and the
 * tie-breakers stay on the last); a single round (and training, and the solo duel) draws it
 * from the round seed. Both phones and the server compute it from state they already share.
 */
export function phaseFor(mode: string, round: number, seed: number): Phase {
  if (mode === 'bo3') return Math.min(3, Math.max(1, Math.floor(round))) as Phase;
  return (((seed >>> 0) % 4) + 1) as Phase;
}

/** The monsters every phase has, by role: so each role always has fillers. */
export const BASE_ROLE_POOL: Record<Role, EnemyKind[]> = {
  walker: ['chaser', 'pumpkin'],
  shooter: ['shooter', 'skeleton'],
  flyer: ['bat'],
  heavy: ['orc', 'charger'],
  swarm: ['tinyZombie'],
};

/** What each phase adds: two out of three slots of a role that has some draw from these. */
export const PHASE_ROLE_POOL: Record<Phase, Partial<Record<Role, EnemyKind[]>>> = {
  1: { shooter: ['shaman'], heavy: ['brute'] },
  2: { walker: ['slug', 'drowned'], shooter: ['mud'], swarm: ['tinySlug'] },
  3: { shooter: ['doc'], flyer: ['chort'], heavy: ['wogol'] },
  4: { shooter: ['escriba'], swarm: ['traca'] },
};

/** The bosses that can guard a phase's last room (one is drawn by the floor's seed). */
export const PHASE_BOSSES: Record<Phase, EnemyKind[]> = {
  1: ['ogre', 'necroBoss', 'ratKing'],
  2: ['bigZombie', 'queenSlug', 'crocodilo'],
  3: ['demon', 'chortBoss', 'forjador'],
  4: ['bibliotecario', 'golemLivros'],
};

/** The first room tier (depth, capped at 3) a tough phase monster may appear in: the first rooms stay gentle. */
export const MIN_TIER: Partial<Record<EnemyKind, number>> = { brute: 2, wogol: 2, doc: 2, chort: 2, drowned: 2, escriba: 2 };

/** Health of a phase's ordinary monsters, times this (bosses keep theirs): the deeper the place, the tougher. */
export const PHASE_HP: Record<Phase, number> = { 1: 1, 2: 1.15, 3: 1.3, 4: 1.45 };
