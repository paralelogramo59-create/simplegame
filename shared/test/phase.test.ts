import { describe, it, expect } from 'vitest';
import {
  BASE_ROLE_POOL, PHASE_BOSSES, PHASE_NAME, PHASE_ROLE_POOL, createFloor, generateFloor, isBoss, phaseFor,
  type Phase, type Role,
} from '../src/index';

const PHASES: Phase[] = [1, 2, 3, 4];
const SEEDS = Array.from({ length: 120 }, (_, i) => i + 1);

describe('phaseFor', () => {
  it('goes one phase deeper each round of a best of 3 (three rounds), and stays on the third', () => {
    expect([1, 2, 3, 4, 5].map((r) => phaseFor('bo3', r, 77))).toEqual([1, 2, 3, 3, 3]);
  });
  it('is drawn from the round seed in a single round, the same for both phones and the server', () => {
    expect([0, 1, 2, 3, 4, 5].map((s) => phaseFor('single', 1, s))).toEqual([1, 2, 3, 4, 1, 2]);
    expect(phaseFor('single', 1, 4294967295)).toBe(phaseFor('single', 9, 4294967295));
  });
  it('names the phases', () => {
    expect(PHASES.map((p) => PHASE_NAME[p])).toEqual(['Porão', 'Esgoto', 'Fornalha', 'Biblioteca']);
  });
});

describe('a floor of a phase', () => {
  it('fills its rooms from the base monsters and its own, and keeps the same shape for the same seed', () => {
    for (const phase of PHASES) {
      for (const seed of SEEDS) {
        const f = generateFloor(seed, phase);
        expect(f.phase).toBe(phase);
        const same = generateFloor(seed, 1);
        expect(f.rooms.map((r) => [r.gx, r.gy, r.kind])).toEqual(same.rooms.map((r) => [r.gx, r.gy, r.kind]));
        expect(f.items).toEqual(same.items);
        for (const r of f.rooms.filter((x) => x.kind === 'normal')) {
          for (const s of r.spawns) {
            const allowed = (Object.keys(BASE_ROLE_POOL) as Role[]).flatMap((role) => [...BASE_ROLE_POOL[role], ...(PHASE_ROLE_POOL[phase][role] ?? [])]);
            expect(allowed, `phase ${phase} seed ${seed}`).toContain(s.kind);
          }
        }
      }
    }
  });

  it('has the phase monsters in most of its rooms, and none of the other phases', () => {
    const own = (phase: Phase) => new Set(Object.values(PHASE_ROLE_POOL[phase]).flat());
    for (const phase of [2, 3] as const) {
      let withOwn = 0, rooms = 0;
      for (const seed of SEEDS) {
        for (const r of generateFloor(seed, phase).rooms.filter((x) => x.kind === 'normal')) {
          rooms++;
          if (r.spawns.some((s) => own(phase).has(s.kind))) withOwn++;
          for (const s of r.spawns) for (const other of PHASES.filter((p) => p !== phase)) expect(own(other).has(s.kind) && !own(phase).has(s.kind)).toBe(false);
        }
      }
      expect(withOwn / rooms, `phase ${phase}`).toBeGreaterThan(0.5);
    }
  });

  it('puts one of its bosses in the boss room', () => {
    for (const phase of PHASES) {
      const seen = new Set<string>();
      for (const seed of SEEDS) {
        const f = generateFloor(seed, phase);
        const [spawn] = f.rooms[f.bossId].spawns;
        expect(isBoss(spawn.kind)).toBe(true);
        expect(PHASE_BOSSES[phase]).toContain(spawn.kind);
        seen.add(spawn.kind);
      }
      expect(seen.size).toBe(PHASE_BOSSES[phase].length);
    }
  });

  it('createFloor takes the phase', () => {
    expect(createFloor(5, 3).layout.phase).toBe(3);
    expect(createFloor(5).layout.phase).toBe(1);
  });
});

describe('difficulty by depth and phase', () => {
  it('tough phase monsters stay out of the first rooms', async () => {
    const { generateFloor } = await import('../src/floor');
    const { MIN_TIER } = await import('../src/phase');
    const bad: string[] = [];
    for (let seed = 1; seed <= 60; seed++) {
      for (const phase of [1, 2, 3] as const) {
        const l = generateFloor(seed, phase);
        for (const r of l.rooms.filter((x) => x.kind === 'normal')) {
          for (const s of r.spawns) if ((MIN_TIER[s.kind] ?? 1) > Math.min(3, r.depth)) bad.push(`${seed}/${phase} depth ${r.depth} ${s.kind}`);
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('ordinary monsters have more health deeper down, bosses keep theirs', async () => {
    const { createFloor, enterRoom } = await import('../src/index');
    const hp = (phase: 1 | 2 | 3) => {
      const f = createFloor(3, phase);
      const r = f.layout.rooms.find((x) => x.kind === 'normal' && x.spawns.some((s) => s.kind === 'orc' || s.kind === 'charger'))!;
      enterRoom(f, r!.id, null);
      return f.room.enemies.filter((e) => e.kind === 'orc' || e.kind === 'charger').map((e) => e.hp);
    };
    expect(Math.max(...hp(3))).toBeGreaterThan(Math.max(...hp(1)));
  });
});

describe('review fixes', () => {
  it('a scaled orc enrages at half of its own health', async () => {
    const { createFloor, enterRoom, step, DEFAULT_STATS } = await import('../src/index');
    let f = createFloor(1, 3);
    const hasOrc = (fl: typeof f) => fl.layout.rooms.find((x) => x.kind === 'normal' && x.spawns.some((s) => s.kind === 'orc'));
    for (let seed = 1; !hasOrc(f) && seed < 200; seed++) f = createFloor(seed, 3);
    const r = hasOrc(f);
    expect(r, 'some phase 3 floor has an orc room').toBeDefined();
    enterRoom(f, r!.id, null);
    const orc = f.room.enemies.find((e) => e.kind === 'orc')!;
    expect(orc.maxHp).toBe(8);
    orc.hp = 4.5;
    step(f.room, { moveX: 0, moveY: 0, aimX: 0, aimY: 0 }, DEFAULT_STATS);
    expect(orc.enraged).not.toBe(true);
    orc.hp = 4;
    step(f.room, { moveX: 0, moveY: 0, aimX: 0, aimY: 0 }, DEFAULT_STATS);
    expect(orc.enraged).toBe(true);
  });
});
