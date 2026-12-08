import { describe, it, expect } from 'vitest';
import { BOSS_KINDS, createRoom, spawnEnemy, step, DEFAULT_STATS, type EnemyKind, type RoomState } from '../src/index';
import { BOSS_SCRIPTS } from '../src/bosses';
import { dodge } from './dodger';

const SEEDS = [1, 2];
const TICKS = 1000;
/** The most hits the perfect dodger may take in a stage (over all the seeds): each hit is a half heart the best player alive could not avoid. */
const MOST_HITS = 6;

/**
 * Fights a boss in the given stage with a player that only dodges. Bosses that walk at the player would pin the bot against a
 * wall, which says nothing about their attacks, so here they stay where they stand between attacks.
 */
function fight(kind: EnemyKind, stage: 1 | 2 | 3, seed: number, bot: boolean): { hits: number; attacks: Set<string> } {
  const script = BOSS_SCRIPTS[kind]!;
  const walking = script.speed;
  script.speed = 0;
  try {
    const s: RoomState = createRoom(seed, DEFAULT_STATS);
    s.enemies = [];
    s.player.x = 120;
    s.player.y = 112;
    s.player.hp = 1e6;
    const boss = spawnEnemy(s, kind, 120, 40);
    boss.maxHp = boss.hp;
    if (stage >= 2) boss.enraged = true;
    if (stage === 3) boss.lastStand = true;
    const attacks = new Set<string>();
    let last = 0, hits = 0;
    for (let t = 0; t < TICKS; t++) {
      let input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
      if (bot) {
        const d = dodge(s, DEFAULT_STATS.speed, last);
        input = d.input;
        last = d.pick;
      }
      const before = s.player.taken ?? 0;
      step(s, input, DEFAULT_STATS);
      // The monsters a boss calls are not what is being tested.
      s.enemies = s.enemies.filter((e) => e === boss);
      hits += (s.player.taken ?? 0) - before;
      if (boss.bs && boss.bs.t >= 0) attacks.add(script.stages[stage].attacks[boss.bs.i].name);
    }
    return { hits, attacks };
  } finally {
    script.speed = walking;
  }
}

describe('the bosses are fair', () => {
  for (const kind of BOSS_KINDS) {
    it(`${kind}: a perfect dodger takes at most ${MOST_HITS} hits per stage`, () => {
      for (const stage of [1, 2, 3] as const) {
        let hits = 0;
        const seen = new Set<string>();
        for (const seed of SEEDS) {
          const r = fight(kind, stage, seed, true);
          hits += r.hits;
          r.attacks.forEach((a) => seen.add(a));
        }
        // It must really have been fighting, or the count proves nothing.
        expect(seen.size, `${kind} stage ${stage} attacks seen`).toBeGreaterThanOrEqual(2);
        expect(hits, `${kind} stage ${stage} hits (${[...seen].join(', ')})`).toBeLessThanOrEqual(MOST_HITS);
      }
    }, 60_000);
  }

  it('the same fights are brutal for a player who stands still (the dodger is what makes them fair)', () => {
    let still = 0;
    for (const kind of BOSS_KINDS) still += fight(kind, 2, 1, false).hits;
    expect(still).toBeGreaterThan(BOSS_KINDS.length * 4);
  });
});
