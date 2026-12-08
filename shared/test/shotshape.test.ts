import { describe, it, expect } from 'vitest';
import {
  anglesOf, createRoom, createDuel, spawnEnemy, step, stepDuel, DEFAULT_STATS, ECHO_DAMAGE, ECHO_DELAY, POP_DAMAGE, ROOM_H, ROOM_W, SPREAD,
  type Input, type RoomState, type Stats,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const east: Input = { moveX: 0, moveY: 0, aimX: 1, aimY: 0 };
const stats = (s: Partial<Stats>): Stats => ({ ...DEFAULT_STATS, ...s });
const quiet = (): RoomState => {
  const room = createRoom(1, DEFAULT_STATS);
  room.enemies = [];
  return room;
};
const angles = (s: Partial<Stats>) => anglesOf(0, stats(s)).map((a) => Math.round(((a + 2 * Math.PI) % (2 * Math.PI)) * 1000) / 1000);

describe('shot directions', () => {
  it('a plain build fires one bullet along the aim; the spread stat is the old SPREAD', () => {
    expect(DEFAULT_STATS.spread).toBe(SPREAD);
    expect(angles({})).toEqual([0]);
    expect(anglesOf(0, stats({ shotCount: 3 }))).toEqual([-SPREAD, 0, SPREAD]);
  });
  it('a narrower or wider spread changes the fan', () => {
    expect(anglesOf(0, stats({ shotCount: 2, spread: 0.1 }))).toEqual([-0.05, 0.05]);
    expect(anglesOf(0, stats({ shotCount: 2, spread: 0.4 }))).toEqual([-0.2, 0.2]);
  });
  it('back adds a fan behind, side adds one bullet each side', () => {
    expect(anglesOf(0, stats({ back: 1 })).map((a) => Math.round(a * 100) / 100)).toEqual([0, 3.14]);
    const side = anglesOf(0, stats({ side: 1 })).map((a) => Math.round(a * 100) / 100);
    expect(side).toEqual([0, 1.57, -1.57]);
    expect(anglesOf(0, stats({ back: 1, side: 1, shotCount: 2 }))).toHaveLength(6);
  });
  it('the floor fires every direction', () => {
    const room = quiet();
    step(room, east, stats({ back: 1, side: 1 }));
    expect(room.bullets).toHaveLength(4);
  });
});

describe('echo', () => {
  it('repeats the shot ECHO_DELAY ticks later, from where the player stands', () => {
    const room = quiet();
    const s = stats({ echo: 1, fireDelay: 30 });
    step(room, east, s);
    expect(room.bullets).toHaveLength(1);
    for (let i = 0; i < ECHO_DELAY - 1; i++) step(room, idle, s);
    expect(room.bullets).toHaveLength(1);
    step(room, idle, s);
    expect(room.bullets).toHaveLength(2);
  });
  it('the repeat hits ECHO_DAMAGE as hard as the shot, crits included', () => {
    const room = quiet();
    const s = stats({ echo: 1, fireDelay: 30, damage: 2 });
    step(room, east, s);
    for (let i = 0; i < ECHO_DELAY; i++) step(room, idle, s);
    expect(room.bullets).toHaveLength(2);
    const [shot, repeat] = room.bullets;
    expect(shot.damage).toBeCloseTo(2);
    expect(repeat.damage).toBeCloseTo(2 * ECHO_DAMAGE);
    expect(ECHO_DAMAGE).toBeLessThan(1);
  });
  it('does nothing without the stat', () => {
    const room = quiet();
    const s = stats({ fireDelay: 30 });
    step(room, east, s);
    for (let i = 0; i < 12; i++) step(room, idle, s);
    expect(room.bullets).toHaveLength(1);
  });
});

describe('pop', () => {
  it('a bullet that ends bursts into four small ones', () => {
    const room = quiet();
    const s = stats({ pop: 1, range: 20, fireDelay: 100 });
    step(room, east, s);
    let max = 0;
    for (let i = 0; i < 12; i++) {
      step(room, idle, s);
      max = Math.max(max, room.bullets.length);
    }
    expect(max).toBe(4);
    expect(room.bullets.every((b) => b.shard && b.damage === s.damage * POP_DAMAGE) || room.bullets.length === 0).toBe(true);
  });
  it('a bullet that hits does not burst', () => {
    const room = quiet();
    spawnEnemy(room, 'orc', room.player.x + 20, room.player.y).timer = 1e9;
    const s = stats({ pop: 1, range: 100, fireDelay: 100 });
    step(room, east, s);
    let max = 0;
    for (let i = 0; i < 12; i++) {
      step(room, idle, s);
      max = Math.max(max, room.bullets.length);
    }
    expect(max).toBeLessThanOrEqual(1);
  });
});

describe('wobble', () => {
  it('bullets weave: they leave the straight line but stay near it', () => {
    const room = quiet();
    room.player.y = ROOM_H / 2;
    const s = stats({ wobble: 1, fireDelay: 100, range: 200 });
    step(room, east, s);
    let maxOff = 0;
    for (let i = 0; i < 25; i++) {
      step(room, idle, s);
      if (room.bullets[0]) maxOff = Math.max(maxOff, Math.abs(room.bullets[0].y - ROOM_H / 2));
    }
    expect(maxOff).toBeGreaterThan(2);
    expect(maxOff).toBeLessThan(30);
  });
});

describe('crit', () => {
  it('a share of the shots do double damage and say so', () => {
    const room = quiet();
    const s = stats({ crit: 0.5, fireDelay: 4, damage: 2 });
    let crits = 0, total = 0;
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      step(room, east, s);
      for (const b of room.bullets) if (!seen.has(b.id)) {
        seen.add(b.id);
        total++;
        if (b.crit) {
          crits++;
          expect(b.damage).toBe(4);
        } else expect(b.damage).toBe(2);
      }
    }
    expect(crits / total).toBeGreaterThan(0.35);
    expect(crits / total).toBeLessThan(0.65);
  });
  it('same seed, same crits (the room rng, never Math.random)', () => {
    const run = () => {
      const room = quiet();
      const out: boolean[] = [];
      for (let i = 0; i < 100; i++) {
        step(room, east, stats({ crit: 0.5, fireDelay: 4 }));
        for (const b of room.bullets) out.push(!!b.crit);
      }
      return out.join('');
    };
    expect(run()).toBe(run());
  });
  it('works in a duel with the duel rng', () => {
    const sim = createDuel([{ id: 'a', stats: stats({ crit: 1, fireDelay: 4 }) }, { id: 'b', stats: stats({}) }], [], 9);
    stepDuel(sim, { a: east });
    expect(sim.bullets[0].crit).toBe(true);
    expect(sim.bullets[0].damage).toBe(2);
  });
});

describe('rainbow and chaos', () => {
  it('rainbow cycles fire, ice, poison, shock shot by shot', () => {
    const room = quiet();
    const s = stats({ rainbow: 1, fireDelay: 4 });
    const els: (string | undefined)[] = [];
    const seen = new Set<number>();
    for (let i = 0; i < 60; i++) {
      step(room, east, s);
      for (const b of room.bullets) if (!seen.has(b.id)) { seen.add(b.id); els.push(b.el); }
    }
    expect(els.slice(0, 8)).toEqual(['ice', 'poison', 'shock', 'fire', 'ice', 'poison', 'shock', 'fire']);
  });
  it('chaos gives shots a mix of tricks', () => {
    const room = quiet();
    const s = stats({ chaosShot: 1, fireDelay: 4 });
    const kinds = new Set<string>();
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      step(room, east, s);
      for (const b of room.bullets) if (!seen.has(b.id)) {
        seen.add(b.id);
        kinds.add(b.el ?? (b.pierce ? 'pierce' : b.bounces ? 'bounce' : b.homing ? 'homing' : b.radius > s.shotSize ? 'big' : 'plain'));
      }
    }
    expect(kinds.size).toBeGreaterThanOrEqual(6);
    expect(kinds.has('plain')).toBe(false);
  });
});

describe('where the player aims', () => {
  it('spawns inside the room', () => {
    const room = quiet();
    step(room, east, stats({ side: 1, back: 1 }));
    for (const b of room.bullets) {
      expect(b.x).toBeGreaterThan(0);
      expect(b.x).toBeLessThan(ROOM_W);
    }
  });
});
