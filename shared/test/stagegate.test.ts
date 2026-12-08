import { describe, it, expect } from 'vitest';
import { DEFAULT_STATS, arcFrom, createRoom, spawnEnemy, step, strikeEnemy, type Enemy, type EnemyKind, type RoomState } from '../src/index';
import { STAGE_PAUSE } from '../src/bossScript';

const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };

/** A boss at full health that has begun its script, the player far away and unhurtable. */
function arena(kind: EnemyKind = 'ogre'): { s: RoomState; e: Enemy } {
  const s = createRoom(7, DEFAULT_STATS);
  s.enemies = [];
  s.player.x = 30;
  s.player.y = 120;
  s.player.hp = 1e6;
  s.player.invuln = 1e9;
  const e = spawnEnemy(s, kind, 120, 40);
  e.maxHp = e.hp;
  // It has been fighting a moment: its script is running.
  for (let i = 0; i < 5; i++) step(s, idle, DEFAULT_STATS);
  return { s, e };
}
const run = (s: RoomState, ticks: number) => { for (let i = 0; i < ticks; i++) step(s, idle, DEFAULT_STATS); };
const hit = (s: RoomState, e: Enemy, damage: number) => strikeEnemy(s, e, damage, DEFAULT_STATS, {});

describe('a boss cannot skip a stage', () => {
  it('a hit that would take it past half stops at half, and the second stage starts', () => {
    const { s, e } = arena();
    hit(s, e, e.maxHp! * 0.9);
    expect(e.hp).toBe(e.maxHp! / 2);
    run(s, 1);
    expect(e.enraged).toBe(true);
    expect(e.lastStand).toBeFalsy();
    expect(e.bs!.stage).toBe(2);
  });

  it('nothing hurts it while it gathers itself for the new stage, then the next line holds at a quarter', () => {
    const { s, e } = arena();
    hit(s, e, e.maxHp! * 0.9);
    run(s, 1);
    for (let t = 0; t < STAGE_PAUSE - 1; t++) {
      hit(s, e, 50);
      run(s, 1);
    }
    expect(e.hp, 'untouched through the roar').toBe(e.maxHp! / 2);
    run(s, 2);
    hit(s, e, e.maxHp! * 0.9);
    expect(e.hp).toBe(e.maxHp! / 4);
    run(s, 1);
    expect(e.lastStand).toBe(true);
    expect(e.bs!.stage).toBe(3);
  });

  it('nothing sticks to it while it gathers itself either: no burn, no mark, no reaction', () => {
    const { s, e } = arena();
    hit(s, e, e.maxHp! * 0.9);
    run(s, 1);
    expect(e.hold).toBeGreaterThan(0);
    const burning = { ...DEFAULT_STATS, fire: 1, mark: 1, wet: 1, shock: 1 };
    const dealt = strikeEnemy(s, e, 5, burning, {});
    expect(dealt).toBe(0);
    expect(e.fx?.burn ?? 0).toBe(0);
    expect(e.fx?.mark ?? 0).toBe(0);
    expect(e.fx?.react ?? 0).toBe(0);
    expect(e.hp).toBe(e.maxHp! / 2);
  });

  it('a shot that meets it during the pause is soaked up: no damage and no Vampiro count; after the pause it counts again', () => {
    const { s, e } = arena();
    hit(s, e, e.maxHp! * 0.9);
    run(s, 1);
    expect(e.hold).toBeGreaterThan(0);
    s.player.x = e.x;
    s.player.y = e.y + 50;
    const stats = { ...DEFAULT_STATS, vampire: 1, fireDelay: 4 };
    const up = { moveX: 0, moveY: 0, aimX: 0, aimY: -1 };
    for (let t = 0; t < 20; t++) step(s, up, stats);
    expect(e.hold, 'still gathering itself').toBeGreaterThan(0);
    expect(e.hp).toBe(e.maxHp! / 2);
    expect(s.player.hits ?? 0).toBe(0);
    run(s, STAGE_PAUSE);
    for (let t = 0; t < 30; t++) step(s, up, stats);
    expect(s.player.hits ?? 0).toBeGreaterThan(0);
    expect(e.hp).toBeLessThan(e.maxHp! / 2);
  });

  it('a rocket that goes off against it during the pause counts for nothing either', () => {
    const { s, e } = arena();
    hit(s, e, e.maxHp! * 0.9);
    run(s, 1);
    s.player.x = e.x;
    s.player.y = e.y + 40;
    const stats = { ...DEFAULT_STATS, shot: 'foguete' as const, vampire: 1, fireDelay: 100 };
    for (let t = 0; t < 30; t++) step(s, { moveX: 0, moveY: 0, aimX: 0, aimY: -1 }, stats);
    expect(e.hold, 'still gathering itself').toBeGreaterThan(0);
    expect(s.bullets, 'the rocket went off').toHaveLength(0);
    expect(e.hp).toBe(e.maxHp! / 2);
    expect(s.player.hits ?? 0).toBe(0);
  });

  it('a freeze does not let a boss skip its second stage: while the script cannot run, the line holds at half', () => {
    const { s, e } = arena();
    s.grace = 60; // monsters frozen: the script does not run until this is over
    hit(s, e, e.maxHp! * 0.9);
    expect(e.hp).toBe(e.maxHp! / 2);
    run(s, 1);
    expect(e.enraged).toBe(true);
    const taken = hit(s, e, e.maxHp! * 0.9);
    expect(taken, 'nothing taken past the line while frozen').toBe(0);
    expect(e.hp).toBe(e.maxHp! / 2);
    run(s, 65);
    expect(e.bs!.stage).toBe(2);
    expect(e.lastStand).toBeFalsy();
    expect(e.hold ?? 0).toBeGreaterThan(0);
  });

  it('a boss already below its second line when its script first runs starts stage 2 with the pause', () => {
    const s = createRoom(7, DEFAULT_STATS);
    s.enemies = [];
    s.player.x = 30;
    s.player.y = 120;
    s.player.hp = 1e6;
    s.player.invuln = 1e9;
    const e = spawnEnemy(s, 'ogre', 120, 40);
    e.maxHp = e.hp;
    e.hp = e.maxHp! * 0.4;
    run(s, 1);
    expect(e.bs!.stage).toBe(2);
    expect(e.hold ?? 0, 'the stage change pauses the boss').toBeGreaterThan(0);
  });

  it('the opening wait scales with the floor like the rests, so a deeper boss does not stand still longer at the start', () => {
    const at = (restScale: number) => {
      const s = createRoom(7, DEFAULT_STATS);
      s.enemies = [];
      s.restScale = restScale;
      s.player.x = 30;
      s.player.y = 120;
      s.player.hp = 1e6;
      s.player.invuln = 1e9;
      const e = spawnEnemy(s, 'ogre', 120, 40);
      step(s, idle, DEFAULT_STATS);
      return e.tele ?? 0;
    };
    expect(at(1)).toBeGreaterThan(0);
    expect(at(0.78)).toBeLessThanOrEqual(at(1));
  });

  it('after the third stage has had its pause it can die', () => {
    const { s, e } = arena();
    hit(s, e, e.maxHp!);
    run(s, STAGE_PAUSE + 2);
    hit(s, e, e.maxHp!);
    run(s, STAGE_PAUSE + 2);
    expect(e.bs!.stage).toBe(3);
    hit(s, e, e.maxHp!);
    expect(e.hp).toBeLessThanOrEqual(0);
    run(s, 1);
    expect(s.enemies).not.toContain(e);
  });

  it('burn and poison cannot push it past a line either', () => {
    const { s, e } = arena();
    e.hp = e.maxHp! / 2 + 0.2;
    e.fx = { burn: 600 };
    run(s, 30);
    expect(e.hp).toBe(e.maxHp! / 2);
    expect(e.enraged).toBe(true);
    const { s: s2, e: e2 } = arena();
    e2.hp = e2.maxHp! / 2 + 0.1;
    e2.fx = { poison: 600, poisonN: 4 };
    run(s2, 30);
    expect(e2.hp).toBe(e2.maxHp! / 2);
  });

  it('an ordinary monster is not held at any line', () => {
    const { s } = arena();
    const o = spawnEnemy(s, 'orc', 200, 100);
    hit(s, o, 100);
    expect(o.hp).toBeLessThan(0);
  });
});

describe('a boss gathering itself soaks up arcs as well', () => {
  it('an arc that reaches it stops there instead of jumping on to the next monster', () => {
    const s = createRoom(7, DEFAULT_STATS);
    s.enemies = [];
    const from = spawnEnemy(s, 'chaser', 100, 100);
    const boss = spawnEnemy(s, 'ogre', 110, 100);
    const far = spawnEnemy(s, 'chaser', 120, 100);
    boss.maxHp = boss.hp;
    boss.hold = STAGE_PAUSE;
    const farHp = far.hp;
    arcFrom(s, from, 4, { ...DEFAULT_STATS, shock: 1, chain: 1 });
    expect(s.beams.filter((b) => b.kind === 'raio')).toHaveLength(1);
    expect(far.hp).toBe(farHp);
  });
});
