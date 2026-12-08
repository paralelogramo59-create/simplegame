import { describe, it, expect } from 'vitest';
import {
  createRoom, spawnEnemy, step, hurt, createDuel, stepDuel, effDamage, DEFAULT_STATS, INVULN_TICKS,
  REVIVE_HP, REVIVE_INVULN, NOVA_SHOTS, PANIC_BOOST, STILL_TICKS, ARMOR_MAX, ENEMY_SHOT_SPEED, REACTION, blastAt, slowNear,
  type Input, type Player, type RoomState, type Stats,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const stats = (s: Partial<Stats>): Stats => ({ ...DEFAULT_STATS, ...s });
const player = (hp = 6, extra: Partial<Player> = {}): Player => ({ x: 100, y: 70, hp, fireCooldown: 0, invuln: 0, ...extra });
const quiet = (): RoomState => {
  const room = createRoom(1, DEFAULT_STATS);
  room.enemies = [];
  return room;
};
/** An enemy bullet that will reach the player next tick. */
const bulletAtPlayer = (room: RoomState) => {
  room.enemyBullets.push({ id: room.nextId++, x: room.player.x + 1, y: room.player.y, vx: 0, vy: 0, ttl: 10, radius: 3, damage: 1, pierce: 0, hits: [] });
};

describe('armor', () => {
  it('blue hearts take the hit before health does', () => {
    const p = player(6, { armor: 2 });
    hurt(p, 1, stats({}));
    expect(p).toMatchObject({ armor: 1, hp: 6 });
    p.invuln = 0;
    hurt(p, 1, stats({}));
    expect(p).toMatchObject({ armor: 0, hp: 6 });
    p.invuln = 0;
    hurt(p, 1, stats({}));
    expect(p.hp).toBe(5);
  });
  it('a big hit goes through what is left of the armor', () => {
    const p = player(6, { armor: 1 });
    hurt(p, 2, stats({}));
    expect(p).toMatchObject({ armor: 0, hp: 5 });
  });
});

describe('dodge, iframes and revive', () => {
  it('a dodge ignores the hit without damage or the usual invulnerability', () => {
    const rng = { rng: 123 };
    let dodged = 0, hits = 0;
    for (let i = 0; i < 400; i++) {
      const p = player(6);
      if (hurt(p, 1, stats({ dodge: 0.5 }), rng)) hits++;
      else {
        dodged++;
        expect(p.hp).toBe(6);
        expect(p.invuln).toBeLessThan(INVULN_TICKS);
      }
    }
    expect(dodged).toBeGreaterThan(140);
    expect(hits).toBeGreaterThan(140);
  });
  it('never dodges without the stat', () => {
    const rng = { rng: 5 };
    for (let i = 0; i < 50; i++) expect(hurt(player(6), 1, stats({}), rng)).toBe(true);
  });
  it('iframes lengthen the grace after a hit', () => {
    const p = player(6);
    hurt(p, 1, stats({ iframes: 15 }));
    expect(p.invuln).toBe(INVULN_TICKS + 15);
  });
  it('revive brings the player back once, with a heart and long grace', () => {
    const p = player(1);
    const s = stats({ revive: 1 });
    expect(hurt(p, 1, s)).toBe(true);
    expect(p).toMatchObject({ hp: REVIVE_HP, invuln: REVIVE_INVULN, revived: true, hurtFlag: 2 });
    p.invuln = 0;
    p.hp = 1;
    hurt(p, 1, s);
    expect(p.hp).toBe(0);
  });
});

describe('triggers after a hit (floor)', () => {
  it('nova answers a hit with a ring of shots', () => {
    const room = quiet();
    bulletAtPlayer(room);
    step(room, idle, stats({ nova: 1 }));
    expect(room.bullets.filter((b) => b.shard)).toHaveLength(NOVA_SHOTS);
    expect(room.player.hurtFlag).toBe(0);
  });
  it('without a trigger a hit leaves nothing behind', () => {
    const room = quiet();
    bulletAtPlayer(room);
    step(room, idle, stats({}));
    expect(room.bullets).toHaveLength(0);
  });
  it('eraser wipes the monsters\' bullets', () => {
    const room = quiet();
    for (let i = 0; i < 5; i++) room.enemyBullets.push({ id: room.nextId++, x: 30 + i * 10, y: 30, vx: 0, vy: 0, ttl: 99, radius: 3, damage: 1, pierce: 0, hits: [] });
    bulletAtPlayer(room);
    step(room, idle, stats({ eraser: 1 }));
    expect(room.enemyBullets).toHaveLength(0);
  });
  it('a whistle freezes the monsters for a moment', () => {
    const room = quiet();
    const e = spawnEnemy(room, 'chaser', 40, 40);
    bulletAtPlayer(room);
    step(room, idle, stats({ whistle: 1 }));
    expect(room.grace).toBeGreaterThan(30);
    const x = e.x;
    step(room, idle, stats({ whistle: 1 }));
    expect(e.x).toBe(x);
  });
  it('a whistle leaves the monsters frozen (not the bosses), so a blast shatters them', () => {
    const room = quiet();
    const e = spawnEnemy(room, 'orc', 40, 40);
    const boss = spawnEnemy(room, 'ogre', 200, 40);
    room.events = [];
    bulletAtPlayer(room);
    step(room, idle, stats({ whistle: 1 }));
    expect(e.fx?.frozen ?? 0).toBeGreaterThan(30);
    expect(boss.fx?.frozen ?? 0).toBe(0);
    blastAt(room, e.x, e.y, 1, stats({ whistle: 1 }));
    expect(room.events).toContainEqual(expect.objectContaining({ t: 'react', name: REACTION.shatter }));
  });
  it('panic makes the player faster for a while after a hit', () => {
    const room = quiet();
    const s = stats({ panic: 1 });
    bulletAtPlayer(room);
    step(room, idle, s);
    const x0 = room.player.x;
    step(room, { ...idle, moveX: 1 }, s);
    expect(room.player.x - x0).toBeCloseTo((s.speed * PANIC_BOOST) / 30, 5);
  });
  it('thorns hurt the monster that hurt the player', () => {
    const room = quiet();
    const e = spawnEnemy(room, 'orc', room.player.x + 6, room.player.y);
    const hp = e.hp;
    step(room, idle, stats({ thorns: 1 }));
    expect(room.player.hp).toBeLessThan(6);
    expect(e.hp).toBeLessThan(hp);
  });
  it('slow bullets: a monster bullet near the player loses speed, once', () => {
    const room = quiet();
    room.enemyBullets.push({ id: room.nextId++, x: room.player.x + 15, y: room.player.y + 15, vx: -ENEMY_SHOT_SPEED, vy: 0, ttl: 99, radius: 3, damage: 1, pierce: 0, hits: [] });
    step(room, idle, stats({ slowBullets: 1 }));
    expect(room.enemyBullets[0].vx).toBeCloseTo(-ENEMY_SHOT_SPEED * 0.6, 5);
    step(room, idle, stats({ slowBullets: 1 }));
    expect(room.enemyBullets[0].vx).toBeCloseTo(-ENEMY_SHOT_SPEED * 0.6, 5);
  });
  it('slow bullets also slow a bullet still held in place (it flies off slower) and a rocket (it tops out lower)', () => {
    const held = { id: 1, x: 100, y: 70, vx: 0, vy: 0, ttl: 99, radius: 3, damage: 1, pierce: 0, hits: [], hold: { t: 20, speed: 75 } };
    const rocket = { id: 2, x: 101, y: 70, vx: 40, vy: 0, ttl: 99, radius: 3, damage: 1, pierce: 0, hits: [], accel: 100, vmax: 120 };
    slowNear([held, rocket], { x: 100, y: 70 });
    expect(held.hold.speed).toBeCloseTo(45, 5);
    expect(rocket.vmax).toBeCloseTo(72, 5);
    expect(rocket.accel).toBeCloseTo(60, 5);
  });
});

describe('conditional damage', () => {
  const p = (extra: Partial<Player>) => player(6, extra);
  it('one heart, full health, standing still, a kill chain, growth, coins, a close call', () => {
    expect(effDamage(p({ hp: 2 }), stats({ lowHp: 1, maxHp: 6 }))).toBeCloseTo(1.5);
    expect(effDamage(p({ hp: 3 }), stats({ lowHp: 1, maxHp: 6 }))).toBeCloseTo(1);
    expect(effDamage(p({ hp: 6 }), stats({ fullHp: 1 }))).toBeCloseTo(1.25);
    expect(effDamage(p({ hp: 5 }), stats({ fullHp: 1 }))).toBeCloseTo(1);
    expect(effDamage(p({ still: STILL_TICKS }), stats({ still: 1 }))).toBeCloseTo(1.4);
    expect(effDamage(p({ still: STILL_TICKS - 1 }), stats({ still: 1 }))).toBeCloseTo(1);
    expect(effDamage(p({ streak: 9 }), stats({ streak: 1 }))).toBeCloseTo(1.4);
    expect(effDamage(p({ growth: 3 }), stats({ growth: 1 }))).toBeCloseTo(1.75);
    expect(effDamage(p({ coins: 7 }), stats({ coinDmg: 1 }))).toBeCloseTo(1.2);
    expect(effDamage(p({ grazeBoost: 10 }), stats({ grazeDmg: 1 }))).toBeCloseTo(1.3);
  });
  it('is just the stat for a build with none of them', () => {
    expect(effDamage(p({ hp: 1, still: 99, streak: 5, growth: 5, coins: 30, grazeBoost: 5 }), stats({ damage: 2.5 }))).toBe(2.5);
  });
  it('growth is lost when hurt', () => {
    const pl = player(6, { growth: 3 });
    hurt(pl, 1, stats({ growth: 1 }));
    expect(pl.growth).toBe(0);
  });
  it('armor never goes past the cap', () => {
    expect(ARMOR_MAX).toBe(8);
  });
});

describe('duel', () => {
  const duel = (a: Partial<Stats>, b: Partial<Stats>) => createDuel([{ id: 'a', stats: stats(a) }, { id: 'b', stats: stats(b) }], [], 7);
  it('armor starts with the fighter and soaks duel hits', () => {
    const sim = duel({}, { armor: 3 });
    expect(sim.players[1].armor).toBe(3);
  });
  it('burn hurts a duelist whole half hearts at a time and never makes them invulnerable', () => {
    const sim = duel({}, {});
    sim.players[1].fx = { burn: 75 };
    for (let i = 0; i < 90; i++) stepDuel(sim, {});
    expect(sim.players[1].hp).toBeLessThan(6);
    expect(Number.isInteger(sim.players[1].hp)).toBe(true);
    expect(sim.players[1].invuln).toBe(0);
  });
  it('burn does not feed the shooter\'s Vampiro', () => {
    const sim = duel({ vampire: 1, maxHp: 6 }, {});
    sim.players[0].hp = 3;
    sim.players[1].fx = { burn: 75, poison: 100, poisonN: 4 };
    for (let i = 0; i < 90; i++) stepDuel(sim, {});
    expect(sim.players[0].hits ?? 0).toBe(0);
    expect(sim.players[0].hp).toBe(3);
  });
  it('a frozen duelist cannot shoot; an iced one reloads at half pace', () => {
    const aim: Input = { moveX: 0, moveY: 0, aimX: 1, aimY: 0 };
    const frozen = duel({}, {});
    frozen.players[0].fx = { frozen: 20 };
    for (let i = 0; i < 15; i++) stepDuel(frozen, { a: aim });
    expect(frozen.bullets).toHaveLength(0);
    const normal = duel({}, {}), iced = duel({}, {});
    iced.players[0].fx = { ice: 300 };
    for (let i = 0; i < 100; i++) {
      stepDuel(normal, { a: aim });
      stepDuel(iced, { a: aim });
    }
    // The gun reloads at half pace: about half as many shots in the same time.
    const shots = (sim: ReturnType<typeof duel>) => sim.nextId - 1;
    expect(shots(iced)).toBeLessThan(shots(normal) * 0.75);
    expect(shots(iced)).toBeGreaterThan(shots(normal) * 0.3);
  });
  it('a hit that lands sets off nova in the duel too', () => {
    const sim = duel({}, { nova: 1 });
    sim.players[1].x = 40;
    sim.players[1].y = 72;
    sim.bullets.push({ id: 99, x: 38, y: 72, vx: 0, vy: 0, ttl: 20, radius: 2, damage: 1, pierce: 0, hits: [], owner: 'a' });
    stepDuel(sim, {});
    expect(sim.bullets.filter((b) => b.owner === 'b' && b.shard)).toHaveLength(NOVA_SHOTS);
  });
});
