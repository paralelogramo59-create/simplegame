import { describe, it, expect } from 'vitest';
import {
  applyMove, createDuel, stepDuel, DEFAULT_STATS, DUEL_SPAWN, INVULN_TICKS, TILE, PLAYER_RADIUS, ROOM_W,
  type DuelSim, type Input,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const duel = (): DuelSim => createDuel([{ id: 'a', stats: DEFAULT_STATS }, { id: 'b', stats: DEFAULT_STATS }]);
const ticks = (sim: DuelSim, n: number, inputs: Record<string, Input> = {}) => {
  for (let i = 0; i < n; i++) stepDuel(sim, inputs);
};
/** Puts a bullet from `owner` right next to `target`, moving into it. */
const shot = (sim: DuelSim, owner: string, target: string, damage = 1) => {
  const t = sim.players.find((p) => p.id === target)!;
  sim.bullets.push({ id: sim.nextId++, owner, x: t.x - 6, y: t.y, vx: 140, vy: 0, ttl: 10, radius: 2, damage, pierce: 0, hits: [] });
};
const player = (sim: DuelSim, id: string) => sim.players.find((p) => p.id === id)!;

describe('createDuel', () => {
  it('puts the players at the spawns with full health', () => {
    const sim = duel();
    expect(sim.players.map((p) => [p.id, p.x, p.y, p.hp])).toEqual([
      ['a', DUEL_SPAWN[0].x, DUEL_SPAWN[0].y, 6],
      ['b', DUEL_SPAWN[1].x, DUEL_SPAWN[1].y, 6],
    ]);
    expect(sim.over).toBe(false);
  });
});

describe('stepDuel', () => {
  it('moves only the player whose input it is', () => {
    const sim = duel();
    ticks(sim, 15, { a: { ...idle, moveY: 1 } });
    expect(player(sim, 'a').y).toBeCloseTo(DUEL_SPAWN[0].y + 35, 3);
    expect(player(sim, 'b')).toMatchObject({ x: DUEL_SPAWN[1].x, y: DUEL_SPAWN[1].y });
  });

  it('a shot that reaches the opponent costs its damage; invulnerability blocks the next', () => {
    const sim = duel();
    shot(sim, 'a', 'b');
    ticks(sim, 1);
    expect(player(sim, 'b').hp).toBe(5);
    expect(player(sim, 'b').invuln).toBe(INVULN_TICKS);
    shot(sim, 'a', 'b');
    ticks(sim, 1);
    expect(player(sim, 'b').hp).toBe(5);
    expect(sim.bullets).toHaveLength(0);
  });

  it('fired bullets carry their owner and never hit them', () => {
    const sim = duel();
    ticks(sim, 1, { a: { ...idle, aimX: 1 } });
    expect(sim.bullets).toHaveLength(1);
    expect(sim.bullets[0].owner).toBe('a');
    shot(sim, 'a', 'a');
    ticks(sim, 1);
    expect(player(sim, 'a').hp).toBe(6);
  });

  it('a fired shot travels to the opponent and hits', () => {
    const sim = duel();
    player(sim, 'a').x = 150;
    ticks(sim, 30, { a: { ...idle, aimX: 1 } });
    expect(player(sim, 'b').hp).toBeLessThan(6);
  });

  it('a knockout ends the duel with the other player as winner', () => {
    const sim = duel();
    player(sim, 'b').hp = 1;
    shot(sim, 'a', 'b');
    ticks(sim, 1);
    expect(sim.over).toBe(true);
    expect(sim.winner).toBe('a');
  });

  it('a double knockout on the same tick is a draw', () => {
    const sim = duel();
    player(sim, 'a').hp = 1;
    player(sim, 'b').hp = 1;
    shot(sim, 'a', 'b');
    shot(sim, 'b', 'a');
    ticks(sim, 1);
    expect(sim.over).toBe(true);
    expect(sim.winner).toBeNull();
  });

  it('nothing moves once the duel is over', () => {
    const sim = duel();
    sim.over = true;
    const tick = sim.tick;
    ticks(sim, 5, { a: { ...idle, moveX: 1, aimX: 1 } });
    expect(player(sim, 'a').x).toBe(DUEL_SPAWN[0].x);
    expect(sim.bullets).toHaveLength(0);
    expect(sim.tick).toBe(tick + 5);
  });
});

describe('applyMove', () => {
  it('ignores NaN and caps oversized input at full speed', () => {
    const p = { x: 120, y: 72 };
    applyMove(p, { moveX: NaN, moveY: Infinity, aimX: 0, aimY: 0 }, 70);
    expect(p).toEqual({ x: 120, y: 72 });
    for (let i = 0; i < 30; i++) applyMove(p, { moveX: 127, moveY: 0, aimX: 0, aimY: 0 }, 70);
    expect(p.x).toBeCloseTo(190, 3);
  });
  it('stops at the wall', () => {
    const p = { x: 210, y: 72 };
    for (let i = 0; i < 30; i++) applyMove(p, { moveX: 1, moveY: 0, aimX: 0, aimY: 0 }, 70);
    expect(p.x).toBe(ROOM_W - TILE - PLAYER_RADIUS);
  });
});
