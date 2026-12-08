import { describe, expect, it } from 'vitest';
import {
  BURN_DAMAGE, BURN_EVERY, BURN_TICKS, DEFAULT_STATS, DUEL_DOT_SCALE, DUEL_HIT_CAP, FREEZE_TICKS, POISON_EVERY, REVIVE_HP, THAW_TICKS, createDuel, stepDuel,
  type DuelSim, type Input, type Stats,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const duel = (a: Partial<Stats>, b: Partial<Stats> = {}): DuelSim => {
  const sim = createDuel([{ id: 'a', stats: { ...DEFAULT_STATS, ...a } }, { id: 'b', stats: { ...DEFAULT_STATS, ...b } }]);
  sim.obstacles = [];
  sim.players[0].x = 100; sim.players[0].y = 72;
  sim.players[1].x = 150; sim.players[1].y = 72;
  return sim;
};
const player = (sim: DuelSim, id: string) => sim.players.find((p) => p.id === id)!;
const run = (sim: DuelSim, n: number, inputs: Record<string, Input> = {}) => { for (let i = 0; i < n && !sim.over; i++) stepDuel(sim, inputs); };
/** A bullet from `owner` right beside `target`, flying into it. */
const shoot = (sim: DuelSim, owner: string, target: string, damage: number) => {
  const t = player(sim, target);
  sim.bullets.push({ id: sim.nextId++, owner, x: t.x - 6, y: t.y, vx: 140, vy: 0, ttl: 10, radius: 2, damage, pierce: 0, hits: [] });
};

describe('freezing a duelist', () => {
  /** A wet, icy shooter point-blank against a rival with so much health that the duel runs the whole time. */
  const lock = (ticks: number) => {
    const sim = duel({ wet: 1, ice: 1, maxHp: 40 }, { maxHp: 40 });
    let first = -1, frozenTicks = 0, ticksSince = 0, rivalShots = 0;
    const seen = new Set<number>();
    for (let t = 0; t < ticks; t++) {
      stepDuel(sim, { a: { ...idle, aimX: 1 }, b: { ...idle, aimX: -1 } });
      const frozen = (player(sim, 'b').fx?.frozen ?? 0) > 0;
      if (frozen && first < 0) first = t;
      if (first >= 0) {
        ticksSince++;
        if (frozen) frozenTicks++;
      }
      for (const bullet of sim.bullets) if (bullet.owner === 'b' && !seen.has(bullet.id)) {
        seen.add(bullet.id);
        if (first >= 0) rivalShots++;
      }
    }
    return { first, frozenTicks, ticksSince, rivalShots, over: sim.over };
  };
  it('a wet, icy build that hits every second cannot keep the rival from shooting for good', () => {
    const run = lock(900);
    expect(run.over).toBe(false);
    expect(run.first).toBeGreaterThanOrEqual(0);
    // Frozen for FREEZE_TICKS + 15, then out of reach for THAW_TICKS: well under half the time (the lock was 100%).
    expect(run.frozenTicks / run.ticksSince).toBeLessThan((FREEZE_TICKS + 15) / (FREEZE_TICKS + 15 + THAW_TICKS) + 0.05);
    // And the frozen duelist gets shots off in between.
    expect(run.rivalShots).toBeGreaterThan(8);
  });
});

describe('one hit on a duelist', () => {
  it('never takes more than DUEL_HIT_CAP, however the reactions multiply it', () => {
    // Wet plus shock is a short circuit (x2.5): 3.2 would be 8, more than a whole starting health bar.
    const sim = duel({ damage: 3.2, wet: 1, shock: 1 });
    expect(player(sim, 'b').hp).toBe(DEFAULT_STATS.maxHp);
    shoot(sim, 'a', 'b', 3.2);
    run(sim, 1);
    expect(player(sim, 'b').hp).toBe(DEFAULT_STATS.maxHp - DUEL_HIT_CAP);
    expect(sim.over).toBe(false);
  });
  it('does not touch a hit that was already below the cap', () => {
    const sim = duel({});
    shoot(sim, 'a', 'b', 1);
    run(sim, 1);
    expect(player(sim, 'b').hp).toBe(DEFAULT_STATS.maxHp - 1);
  });
});

describe('burn in a duel', () => {
  it('hurts a duelist DUEL_DOT_SCALE of what it hurts a monster, a whole half heart at a time', () => {
    const sim = duel({}, { maxHp: 40 });
    const b = player(sim, 'b');
    b.hp = 40;
    b.fx = { burn: BURN_TICKS };
    run(sim, BURN_TICKS + 5);
    // One burn falls due every BURN_EVERY ticks of the BURN_TICKS it lasts.
    const owed = (BURN_TICKS / BURN_EVERY) * BURN_DAMAGE * DUEL_DOT_SCALE;
    expect(owed).toBeGreaterThan(1);
    expect(40 - b.hp).toBe(Math.floor(owed));
    expect(b.dot ?? 0).toBeCloseTo(owed - Math.floor(owed), 9);
  });
});

describe('burn and poison against a come-back from the dead', () => {
  it('a come-back wipes what was due on the same tick: no leftover poison hurts the revived duelist', () => {
    const sim = duel({}, { revive: 1 });
    const b = player(sim, 'b');
    b.hp = 1;
    // Burn and poison both fall due on the first tick; the burn (the first to be counted) kills, and the
    // poison, due on that same tick, would then hit the revived duelist.
    b.dot = 0.99;
    b.fx = { burn: BURN_EVERY, burnT: 1, poison: POISON_EVERY, poisonT: 1, poisonN: 4 };
    run(sim, 1);
    expect(b.revived).toBe(true);
    expect(b.hp).toBe(REVIVE_HP);
    expect(b.dot ?? 0).toBe(0);
  });
  it('a duelist who would burn to death comes back instead, clean of the burn', () => {
    const sim = duel({}, { revive: 1 });
    const b = player(sim, 'b');
    b.hp = 1;
    // Nearly a whole half heart of damage is already owed: the burn that falls due tips it over.
    b.dot = 0.99;
    b.fx = { burn: BURN_EVERY, burnT: 1, poison: 90, poisonN: 2 };
    run(sim, 1);
    expect(sim.over).toBe(false);
    expect(b.revived).toBe(true);
    expect(b.hp).toBe(REVIVE_HP);
    expect(b.fx).toBeUndefined();
    run(sim, 150);
    expect(sim.over).toBe(false);
    expect(b.hp).toBe(REVIVE_HP);
  });
  it('without a come-back the same burn is a knockout', () => {
    const sim = duel({}, {});
    const b = player(sim, 'b');
    b.hp = 1;
    b.dot = 0.99;
    b.fx = { burn: BURN_EVERY, burnT: 1 };
    run(sim, 1);
    expect(sim.over).toBe(true);
    expect(sim.winner).toBe('a');
  });
});

describe('a burst of speed after a hit', () => {
  it('is for the floor: in a duel the phone predicts its own movement, so the server never speeds anyone up', () => {
    const sim = duel({}, { panic: 1 });
    shoot(sim, 'a', 'b', 1);
    run(sim, 2);
    expect(player(sim, 'b').panic ?? 0).toBe(0);
  });
});
