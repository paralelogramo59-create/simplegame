import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STATS, ORBIT_REPEAT, createDuel, orbitPoints, stepDuel,
  type DuelSim, type Input, type Stats,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const withOrbit = (n: number, extra: Partial<Stats> = {}): Stats => ({ ...DEFAULT_STATS, orbit: n, ...extra });
const duel = (a: Stats, b: Stats = DEFAULT_STATS): DuelSim => createDuel([{ id: 'a', stats: a }, { id: 'b', stats: b }]);
const player = (sim: DuelSim, id: string) => sim.players.find((p) => p.id === id)!;
const step = (sim: DuelSim, n = 1) => { for (let i = 0; i < n; i++) stepDuel(sim, { a: idle, b: idle }); };
/** Moves `id` onto the first circling body of `owner` as it will be on the next tick. */
const walkInto = (sim: DuelSim, id: string, owner: string) => {
  const o = player(sim, owner);
  const [point] = orbitPoints(sim.tick + 1, o, o.stats.orbit);
  Object.assign(player(sim, id), { x: point.x, y: point.y });
};

describe('circling bodies in a duel', () => {
  it('hurt a rival who walks into them', () => {
    const sim = duel(withOrbit(2));
    player(sim, 'b').x = player(sim, 'a').x + 60;
    walkInto(sim, 'b', 'a');
    step(sim);
    expect(player(sim, 'b').hp).toBeLessThan(player(sim, 'b').stats.maxHp);
  });

  it('hurt no one when the owner has none', () => {
    const sim = duel(withOrbit(0));
    Object.assign(player(sim, 'b'), { x: player(sim, 'a').x + 20, y: player(sim, 'a').y });
    step(sim, 10);
    expect(player(sim, 'b').hp).toBe(player(sim, 'b').stats.maxHp);
  });

  it('never hurt their owner, and a hit comes at most once every ORBIT_REPEAT ticks', () => {
    const sim = duel(withOrbit(3, { iframes: 0 }));
    // Park the rival inside the ring, where a body passes it again and again.
    Object.assign(player(sim, 'b'), { x: player(sim, 'a').x + 22, y: player(sim, 'a').y });
    const maxHp = player(sim, 'b').stats.maxHp;
    step(sim, ORBIT_REPEAT * 6);
    const taken = maxHp - player(sim, 'b').hp;
    expect(taken).toBeGreaterThan(0);
    expect(taken).toBeLessThanOrEqual(6 * 1.5);
    expect(player(sim, 'a').hp).toBe(player(sim, 'a').stats.maxHp);
  });

  it('eat the rival\'s bullets that touch them, and let the owner\'s through', () => {
    const sim = duel(withOrbit(1));
    const a = player(sim, 'a');
    const [point] = orbitPoints(sim.tick + 1, a, 1);
    const bullet = (owner: string) => ({ id: sim.nextId++, owner, x: point.x, y: point.y, vx: 0, vy: 0, ttl: 30, radius: 2, damage: 1, pierce: 0, hits: [] });
    sim.bullets.push(bullet('b'), bullet('a'));
    step(sim);
    expect(sim.bullets.map((b) => b.owner)).toEqual(['a']);
  });

  it('are gone with their owner', () => {
    const sim = duel(withOrbit(2));
    player(sim, 'a').hp = 0;
    walkInto(sim, 'b', 'a');
    const before = player(sim, 'b').hp;
    // A fallen owner ends the duel on this very tick; the rival still takes nothing from its bodies.
    step(sim);
    expect(player(sim, 'b').hp).toBe(before);
  });
});
