import { describe, it, expect } from 'vitest';
import {
  CHARGE_TICKS, DEFAULT_STATS, GAS_DAMAGE, TILE,
  botInput, createBot, createDuel, stepDuel,
  type DuelSim, type Input, type Obstacle, type ShotKind,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const aimRight: Input = { ...idle, aimX: 1 };
/** Shooter `a` (with `shot`) at ax, rival `b` (no items) at bx, both on the middle row. */
function duel(shot: ShotKind, ax: number, bx: number, pillars: Obstacle[] = []): DuelSim {
  const sim = createDuel([{ id: 'a', stats: { ...DEFAULT_STATS, shot } }, { id: 'b', stats: DEFAULT_STATS }], pillars);
  sim.players[0].x = ax;
  sim.players[1].x = bx;
  sim.players.forEach((p) => { p.y = 72; });
  return sim;
}
const a = (sim: DuelSim) => sim.players[0];
const b = (sim: DuelSim) => sim.players[1];
const run = (sim: DuelSim, n: number, inputs: Record<string, Input | undefined>) => {
  for (let i = 0; i < n && !sim.over; i++) stepDuel(sim, inputs);
};
const pillar: Obstacle = { x: 8 * TILE, y: 3 * TILE, w: TILE, h: 3 * TILE };

describe('shot items in duels', () => {
  it('a laser hits the rival through open ground but not through a pillar', () => {
    const open = duel('laser', 100, 160);
    run(open, 1, { a: aimRight, b: idle });
    expect(b(open).hp).toBe(DEFAULT_STATS.maxHp - 1);
    const walled = duel('laser', 100, 160, [pillar]);
    run(walled, 1, { a: aimRight, b: idle });
    expect(b(walled).hp).toBe(DEFAULT_STATS.maxHp);
  });

  it('a firecracker hurts the rival but never its shooter and never breaks a pillar', () => {
    const sim = duel('bomba', 100, 126, [pillar]);
    let blast: { owner: string } | undefined;
    for (let i = 0; i < 10 && !sim.over; i++) {
      stepDuel(sim, { a: aimRight, b: idle });
      blast ??= sim.beams.find((x) => x.kind === 'blast');
    }
    expect(b(sim).hp).toBe(DEFAULT_STATS.maxHp - 1);
    expect(a(sim).hp).toBe(DEFAULT_STATS.maxHp);
    expect(sim.obstacles).toEqual([pillar]);
    expect(blast?.owner).toBe('a');
  });

  it('a ghost shot flies through a pillar', () => {
    const sim = duel('lencol', 100, 160, [pillar]);
    run(sim, 1, { a: aimRight, b: idle });
    run(sim, 20, { a: idle, b: idle });
    expect(b(sim).hp).toBe(DEFAULT_STATS.maxHp - 1);
  });

  it('a slipper comes back to its owner', () => {
    const sim = duel('bumerangue', 60, 200);
    b(sim).y = 30;
    let cameBack = false;
    run(sim, 1, { a: aimRight, b: idle });
    for (let i = 0; i < 120; i++) {
      stepDuel(sim, { a: idle, b: idle });
      if (sim.bullets.some((x) => x.vx < 0)) cameBack = true;
    }
    expect(cameBack).toBe(true);
    expect(sim.bullets).toEqual([]);
  });

  it('a slipper returns to its owner even when the owner sends no input', () => {
    const sim = duel('bumerangue', 60, 200);
    b(sim).y = 30;
    run(sim, 1, { a: aimRight, b: idle });
    run(sim, 120, { b: idle });
    expect(sim.bullets).toEqual([]);
  });

  it('the gas beam hurts the rival once per pulse', () => {
    const sim = duel('botijao', 100, 150);
    run(sim, CHARGE_TICKS, { a: aimRight, b: idle });
    expect(b(sim).hp).toBe(DEFAULT_STATS.maxHp);
    run(sim, 1, { a: idle, b: idle });
    expect(b(sim).hp).toBeCloseTo(DEFAULT_STATS.maxHp - GAS_DAMAGE, 9);
    // The next pulse comes 12 ticks after the first.
    run(sim, 20, { a: idle, b: idle });
    expect(b(sim).hp).toBeCloseTo(DEFAULT_STATS.maxHp - 2 * GAS_DAMAGE, 9);
  });

  it('the computer charges and fires the gas beam', () => {
    const sim = createDuel([{ id: 'bot', stats: { ...DEFAULT_STATS, shot: 'botijao' } }, { id: 'p', stats: { ...DEFAULT_STATS, maxHp: 99 } }]);
    const bot = createBot(7);
    let fired = false;
    for (let t = 0; t < 300 && !fired && !sim.over; t++) {
      stepDuel(sim, { bot: botInput(bot, sim, 'bot'), p: idle });
      if (sim.beams.some((x) => x.kind === 'botijao')) fired = true;
    }
    expect(fired).toBe(true);
  });
});

describe('gas pulses in a duel', () => {
  it('a rival who stays in the gas is hurt by every pulse, not only the first', () => {
    const sim = createDuel([{ id: 'a', stats: { ...DEFAULT_STATS, shot: 'botijao' } }, { id: 'b', stats: DEFAULT_STATS }], []);
    const [a, b] = sim.players;
    a.x = 60; a.y = 72; b.x = 110; b.y = 72;
    for (let t = 0; t < CHARGE_TICKS; t++) stepDuel(sim, { a: { moveX: 0, moveY: 0, aimX: 1, aimY: 0 }, b: undefined });
    stepDuel(sim, { a: { moveX: 0, moveY: 0, aimX: 0, aimY: 0 }, b: undefined });
    for (let t = 0; t < 40; t++) stepDuel(sim, { a: { moveX: 0, moveY: 0, aimX: 0, aimY: 0 }, b: undefined });
    expect(b.hp).toBeCloseTo(DEFAULT_STATS.maxHp - 3 * GAS_DAMAGE, 5);
  });
});
