import { describe, it, expect } from 'vitest';
import {
  BOSS_HP_SCALE, DEFAULT_STATS, DESCENT_BOSS_HP, DESCENT_TIER, DESCENT_FLOORS, DESCENT_HP, DESCENT_REST, ELITE_HP_SCALE, ENEMY, PHASE_HP, createDescentFloor, createFloor, createRoom,
  enterRoom, isBoss, spawnEnemy, step,
  type FloorState, type Phase,
} from '../src/index';

const bossOf = (f: FloorState) => {
  enterRoom(f, f.layout.bossId, 'down');
  return f.room.enemies.find((e) => isBoss(e.kind))!;
};
const firstNormal = (f: FloorState) => {
  const id = f.layout.rooms.find((r) => r.kind === 'normal' && r.spawns.length > 0)!.id;
  enterRoom(f, id, 'down');
  return f.room.enemies;
};

describe('how tough the monsters of a floor are', () => {
  it('a plain floor boss has the boss scale times its base health, and the bar knows its full health', () => {
    for (const phase of [1, 2, 3, 4] as Phase[]) {
      const boss = bossOf(createFloor(21, phase));
      expect(boss.hp).toBe(Math.round(ENEMY[boss.kind].hp * BOSS_HP_SCALE));
      expect(boss.maxHp).toBe(boss.hp);
    }
  });

  it('a descent gets tougher floor by floor: other monsters by the descent scale and the phase, bosses by their own scale', () => {
    for (const scale of [DESCENT_HP, DESCENT_BOSS_HP]) {
      expect(scale).toHaveLength(DESCENT_FLOORS);
      expect(scale[0]).toBe(1);
      scale.forEach((x, i) => { if (i > 0) expect(x).toBeGreaterThan(scale[i - 1]); });
    }
    // A boss fight lasts as long on the last floor as on the first (the build grows), so the bosses grow at least as fast as the rest.
    DESCENT_BOSS_HP.forEach((x, i) => expect(x).toBeGreaterThanOrEqual(DESCENT_HP[i]));
    for (let n = 1; n <= DESCENT_FLOORS; n++) {
      const f = createDescentFloor(33, n);
      const monsters = firstNormal(f);
      for (const e of monsters) {
        const base = Math.round(ENEMY[e.kind].hp * PHASE_HP[n as Phase] * DESCENT_HP[n - 1]);
        const expected = e.elite ? Math.round(base * (e.elite === 'swift' ? 1.4 : ELITE_HP_SCALE)) : base;
        expect(e.hp, `floor ${n} ${e.kind}`).toBe(expected);
      }
      const boss = bossOf(createDescentFloor(33, n));
      expect(boss.hp, `floor ${n} ${boss.kind}`).toBe(Math.round(ENEMY[boss.kind].hp * BOSS_HP_SCALE * DESCENT_BOSS_HP[n - 1]));
      expect(boss.maxHp).toBe(boss.hp);
    }
  });
});

describe('how fast the bosses of a floor come at you', () => {
  it('a descent gets quicker floor by floor, and a plain floor is the unhurried first', () => {
    expect(DESCENT_REST).toHaveLength(DESCENT_FLOORS);
    expect(DESCENT_REST[0]).toBe(1);
    DESCENT_REST.forEach((x, i) => { if (i > 0) expect(x).toBeLessThan(DESCENT_REST[i - 1]); });
    for (let n = 1; n <= DESCENT_FLOORS; n++) {
      const f = createDescentFloor(33, n);
      enterRoom(f, f.layout.bossId, 'down');
      expect(f.room.restScale, `floor ${n}`).toBe(DESCENT_REST[n - 1]);
    }
    const plain = createFloor(33, 2);
    enterRoom(plain, plain.layout.bossId, 'down');
    expect(plain.room.restScale ?? 1).toBe(1);
  });

  it('a boss that rests half as long starts more attacks in the same time', () => {
    const attacks = (scale: number | undefined): number => {
      const s = createRoom(7, DEFAULT_STATS);
      s.enemies = [];
      s.player.x = 30;
      s.player.y = 120;
      s.player.hp = 1e6;
      s.player.invuln = 1e9;
      if (scale !== undefined) s.restScale = scale;
      const e = spawnEnemy(s, 'ogre', 120, 40);
      e.hp = e.maxHp = 1e6;
      let starts = 0, was = -1;
      for (let t = 0; t < 1500; t++) {
        step(s, { moveX: 0, moveY: 0, aimX: 0, aimY: 0 }, DEFAULT_STATS);
        const now = e.bs?.t ?? -1;
        if (was < 0 && now >= 0) starts++;
        was = now;
      }
      return starts;
    };
    expect(attacks(0.5)).toBeGreaterThan(attacks(undefined));
    expect(attacks(1)).toBe(attacks(undefined));
  });
});

describe('how crowded the rooms of a floor are', () => {
  const crowd = (n: number): number => {
    let rooms = 0, monsters = 0;
    for (let seed = 1; seed <= 120; seed++) {
      for (const r of createDescentFloor(seed, n).layout.rooms) {
        if (r.kind !== 'normal') continue;
        rooms++;
        monsters += r.spawns.length;
      }
    }
    return monsters / rooms;
  };
  it('the deeper floors of a descent hold more monsters per room, the first two as many as a plain floor', () => {
    expect(DESCENT_TIER).toHaveLength(DESCENT_FLOORS);
    expect(DESCENT_TIER.slice(0, 2)).toEqual([0, 0]);
    expect(crowd(3)).toBeGreaterThan(crowd(1) + 0.4);
    expect(crowd(4)).toBeGreaterThan(crowd(2) + 0.4);
    let plain = 0, rooms = 0;
    for (let seed = 1; seed <= 120; seed++) for (const r of createFloor(seed, 1).layout.rooms) if (r.kind === 'normal') { rooms++; plain += r.spawns.length; }
    expect(Math.abs(crowd(1) - plain / rooms)).toBeLessThan(0.6);
  });
});
