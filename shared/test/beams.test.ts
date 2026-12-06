import { describe, it, expect } from 'vitest';
import {
  CHARGE_TICKS, GAS_DAMAGE, DEFAULT_STATS, ENEMY,
  createFloor, createRoom, enterRoom, spawnEnemy, step,
  type Block, type Input, type RoomState, type ShotKind, type Stats,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const aimRight: Input = { ...idle, aimX: 1 };
const statsFor = (shot: ShotKind, extra: Partial<Stats> = {}): Stats => ({ ...DEFAULT_STATS, shot, ...extra });
const HP = ENEMY.shooter.hp;

function room(blocks: Block[] = []): RoomState {
  const s = createRoom(1, DEFAULT_STATS);
  s.enemies = [];
  s.blocks = blocks.map((b) => ({ ...b }));
  return s;
}
function dummy(s: RoomState, x: number, y: number) {
  const e = spawnEnemy(s, 'shooter', x, y);
  e.timer = 1e9;
  return e;
}
const run = (s: RoomState, input: Input, ticks: number, stats: Stats) => {
  for (let i = 0; i < ticks; i++) step(s, input, stats);
};

describe('laser', () => {
  it('a laser hits every enemy on its line once, at once', () => {
    const s = room();
    const a = dummy(s, 150, 72), b = dummy(s, 190, 72), off = dummy(s, 150, 100);
    const stats = statsFor('laser');
    step(s, aimRight, stats);
    expect([a.hp, b.hp, off.hp]).toEqual([HP - 1, HP - 1, HP]);
    expect(s.beams.filter((x) => x.kind === 'laser')).toHaveLength(1);
    run(s, idle, 10, stats);
    expect([a.hp, b.hp]).toEqual([HP - 1, HP - 1]);
  });

  it('a laser stops at a rock', () => {
    const s = room([{ col: 9, row: 4, kind: 'rock' }]);
    const behind = dummy(s, 190, 72);
    step(s, aimRight, statsFor('laser'));
    expect(behind.hp).toBe(HP);
    expect(s.beams[0].x2).toBeCloseTo(144, 0);
  });

  it('triple shot fans three lasers', () => {
    const s = room();
    step(s, aimRight, statsFor('laser', { shotCount: 3 }));
    expect(s.beams.filter((x) => x.kind === 'laser')).toHaveLength(3);
  });
});

describe('bolt', () => {
  it('a bolt locks onto the nearest enemy in its cone and jumps to two more nearby', () => {
    const s = room();
    const a = dummy(s, 150, 80), b = dummy(s, 170, 95), c = dummy(s, 185, 110), d = dummy(s, 230, 125);
    step(s, aimRight, statsFor('raio'));
    expect([a.hp, b.hp, c.hp, d.hp]).toEqual([HP - 1, HP - 1, HP - 1, HP]);
    expect(s.beams.filter((x) => x.kind === 'raio')).toHaveLength(3);
  });

  it('a bolt with nothing in its cone goes straight and hits nothing', () => {
    const s = room();
    const below = dummy(s, 120, 110);
    step(s, aimRight, statsFor('raio'));
    expect(below.hp).toBe(HP);
    expect(s.beams).toHaveLength(1);
    expect(s.beams[0].x2).toBeCloseTo(120 + 0.6 * DEFAULT_STATS.range, 0);
  });

  it('a bolt does not jump to an enemy behind a rock', () => {
    const s = room([8, 9, 10].map((col) => ({ col, row: 5, kind: 'rock' as const })));
    const first = dummy(s, 150, 72), behind = dummy(s, 150, 104);
    step(s, aimRight, statsFor('raio'));
    expect([first.hp, behind.hp]).toEqual([HP - 1, HP]);
  });

  it('a bolt does not lock onto an enemy behind a rock', () => {
    const s = room([{ col: 8, row: 4, kind: 'rock' }]);
    const behind = dummy(s, 160, 72);
    step(s, aimRight, statsFor('raio'));
    expect(behind.hp).toBe(HP);
    expect(s.beams[0].x2).toBeCloseTo(128, 0);
  });
});

describe('gas beam', () => {
  it('the gas beam needs a full charge and fires when the aim is let go', () => {
    const s = room();
    const e = dummy(s, 170, 72);
    const stats = statsFor('botijao');
    run(s, aimRight, CHARGE_TICKS, stats);
    expect(s.beams).toEqual([]);
    expect(s.player.charge).toBe(CHARGE_TICKS);
    step(s, idle, stats);
    expect(s.beams.filter((x) => x.kind === 'botijao')).toHaveLength(1);
    expect(e.hp).toBe(HP - GAS_DAMAGE);
    expect(s.player.charge).toBe(0);
  });

  it('letting go early fires nothing and resets the charge', () => {
    const s = room();
    const e = dummy(s, 170, 72);
    const stats = statsFor('botijao');
    run(s, aimRight, CHARGE_TICKS - 10, stats);
    step(s, idle, stats);
    expect(s.beams).toEqual([]);
    expect(s.player.charge).toBe(0);
    expect(e.hp).toBe(HP);
  });

  it('the gas beam hits an enemy that walks into it while it lasts, once', () => {
    const s = room();
    const e = dummy(s, 170, 110);
    const stats = statsFor('botijao');
    run(s, aimRight, CHARGE_TICKS, stats);
    step(s, idle, stats);
    expect(e.hp).toBe(HP);
    e.y = 72;
    run(s, idle, 5, stats);
    expect(e.hp).toBe(HP - GAS_DAMAGE);
  });

  it('entering a room drops the charge', () => {
    const f = createFloor(5);
    f.room.player.charge = 20;
    const next = Object.values(f.layout.rooms[f.layout.startId].doors)[0]!;
    enterRoom(f, next, null);
    expect(f.room.player.charge).toBe(0);
  });
});
