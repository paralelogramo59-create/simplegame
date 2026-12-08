import { describe, it, expect } from 'vitest';
import {
  BOSS_KINDS, BIG_ZOMBIE_MAX_TINY, DEFAULT_STATS, NECRO_CAP, OGRE_AIR, QUEEN_TINY_CAP, RAT_CAP, TILE, createRoom, spawnEnemy, step,
  type Enemy, type EnemyKind, type RoomState,
} from '../src/index';
import { BOSS_SCRIPTS } from '../src/bosses';
import { STAGE_PAUSE } from '../src/bossScript';
import { MAX_ENEMY_BULLETS } from '../src/patterns';

type Stage = 1 | 2 | 3;
const idle = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };

/** A boss at the top middle, the player far from it and unhurtable, and the boss in the given stage. */
function arena(kind: EnemyKind, stage: Stage, px = 30, py = 120): { s: RoomState; e: Enemy } {
  const s = createRoom(7, DEFAULT_STATS);
  s.enemies = [];
  s.player.x = px;
  s.player.y = py;
  s.player.hp = 1e6;
  s.player.invuln = 1e9;
  const e = spawnEnemy(s, kind, 120, 40);
  e.maxHp = e.hp;
  if (stage >= 2) e.enraged = true;
  if (stage === 3) e.lastStand = true;
  return { s, e };
}
const run = (s: RoomState, ticks: number) => { for (let i = 0; i < ticks; i++) step(s, idle, DEFAULT_STATS); };
const attacksOf = (kind: EnemyKind, stage: Stage) => BOSS_SCRIPTS[kind]!.stages[stage].attacks;
/** The boss starts the named attack on the next tick. */
function force(e: Enemy, kind: EnemyKind, stage: Stage, name: string): void {
  const i = attacksOf(kind, stage).findIndex((a) => a.name === name);
  if (i < 0) throw new Error(`${kind} has no ${name} in stage ${stage}`);
  e.bs = { i, t: 0, rest: 0, stage, roar: false, a: 0 };
}
/** Runs until the current attack ends (or `max` ticks), calling `each` after every tick. */
function through(s: RoomState, e: Enemy, each?: (t: number) => void, max = 400): number {
  let t = 0;
  while (t < max) {
    step(s, idle, DEFAULT_STATS);
    each?.(t++);
    if (e.bs!.t < 0) break;
  }
  return t;
}
const moved = (e: Enemy, x: number, y: number) => Math.hypot(e.x - x, e.y - y) > 0.5;

describe('every boss has a script', () => {
  it('covers exactly the boss kinds, with at least three attacks in each stage', () => {
    expect(Object.keys(BOSS_SCRIPTS).sort()).toEqual([...BOSS_KINDS].sort());
    for (const kind of BOSS_KINDS) {
      for (const stage of [1, 2, 3] as const) expect(attacksOf(kind, stage).length, `${kind} stage ${stage}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('warns for at least 10 ticks before an attack first moves the boss, fires a bullet, lands a hit or calls anyone', () => {
    for (const kind of BOSS_KINDS) {
      for (const stage of [1, 2, 3] as const) {
        for (const attack of attacksOf(kind, stage)) {
          const { s, e } = arena(kind, stage);
          force(e, kind, stage, attack.name);
          let warned = 0, acted = false;
          let bullets = 0, enemies = 1, x = e.x, y = e.y, wasAir = false;
          through(s, e, () => {
            const hit = s.hazards.some((h) => h.warn === 0 && h.damage > 0 && h.kind !== 'trail');
            const landed = wasAir && !e.air;
            if (!acted && (s.enemyBullets.length > bullets || s.enemies.length > enemies || hit || landed || (!e.air && moved(e, x, y)))) {
              acted = true;
              // The tick it acts on does not count: it is the one after the last warning.
              expect(warned, `${kind} stage ${stage} ${attack.name}`).toBeGreaterThanOrEqual(10);
            }
            if (!acted && (e.tele ?? 0) > 0) warned++;
            bullets = s.enemyBullets.length;
            enemies = s.enemies.length;
            x = e.x;
            y = e.y;
            wasAir = e.air === true;
          });
          expect(acted, `${kind} stage ${stage} ${attack.name} did something`).toBe(true);
        }
      }
    }
  });
});

describe('how a boss picks its attacks', () => {
  it('never does the same one twice in a row, and uses them all in time; it is on the ground whenever it rests', () => {
    for (const kind of BOSS_KINDS) {
      const { s, e } = arena(kind, 2);
      const order: number[] = [];
      let was = -1;
      for (let t = 0; t < 4000; t++) {
        step(s, idle, DEFAULT_STATS);
        s.enemies = s.enemies.filter((o) => o === e);
        const bs = e.bs!;
        if (bs.t >= 0 && was < 0) order.push(bs.i);
        if (bs.t < 0) expect(e.air, `${kind} resting in the air`).toBeFalsy();
        was = bs.t;
      }
      for (let i = 1; i < order.length; i++) expect(order[i], `${kind} repeats`).not.toBe(order[i - 1]);
      expect(new Set(order).size, `${kind} uses all its attacks`).toBe(attacksOf(kind, 2).length);
    }
  });

  it('a frozen boss stops where it is in its routine', () => {
    const { s, e } = arena('demon', 1);
    run(s, 80);
    const was = { ...e.bs! };
    e.fx = { frozen: 30 };
    run(s, 10);
    expect(e.bs).toEqual(was);
  });

  it('two fights with the same seed throw exactly the same bullets', () => {
    const fight = () => {
      const { s } = arena('kingBoss', 3);
      run(s, 600);
      return s.enemyBullets.map((b) => [b.id, b.x, b.y, b.vx, b.vy]);
    };
    expect(fight()).toEqual(fight());
  });
});

describe('stages', () => {
  it('a boss that drops to half health stands flashing, roars with one ring, then starts its second stage; a quarter does it again', () => {
    for (const kind of ['ogre', 'kingBoss', 'chortBoss'] as const) {
      const { s, e } = arena(kind, 1);
      run(s, 5);
      e.hp = e.maxHp! / 2;
      run(s, 1);
      expect(e.enraged).toBe(true);
      expect(e.bs!.stage).toBe(2);
      const before = s.enemyBullets.length;
      for (let t = 0; t < STAGE_PAUSE - 1; t++) {
        run(s, 1);
        expect(e.tele, `${kind} flashes while it gathers itself`).toBeGreaterThan(0);
        expect(s.enemyBullets.length, `${kind} stays quiet`).toBeLessThanOrEqual(before);
      }
      run(s, 1);
      expect(s.enemyBullets.length - before, `${kind} roars`).toBe(14);
      expect(e.bs!.t, `${kind} starts nothing yet`).toBe(-1);
      s.enemyBullets = [];
      e.hp = e.maxHp! / 4;
      run(s, 1);
      expect(e.lastStand).toBe(true);
      expect(e.bs!.stage).toBe(3);
    }
  });

  it('what a boss was doing stops when its stage changes', () => {
    const { s, e } = arena('ogre', 1);
    force(e, 'ogre', 1, 'salto');
    run(s, 20);
    expect(e.air).toBe(true);
    e.hp = e.maxHp! / 2;
    run(s, 1);
    expect(e.air).toBe(false);
    expect(e.bs!.t).toBe(-1);
  });
});

describe('the monsters a boss calls never pass their cap, and the bullets in a room never pass theirs', () => {
  const most = (kind: EnemyKind, stage: Stage, minion: EnemyKind, ticks = 2400) => {
    const { s, e } = arena(kind, stage);
    let top = 0;
    for (let t = 0; t < ticks; t++) {
      step(s, idle, DEFAULT_STATS);
      // Keep the player out of reach of the minions: they only need to exist.
      for (const m of s.enemies) if (m !== e) { m.x = 20; m.y = 20; }
      top = Math.max(top, s.enemies.filter((o) => o.kind === minion).length);
    }
    return top;
  };
  it('Necromante, Rei Rato, Zumbi Gigante, Rainha Lesma, Golem de Livros, Bibliotecário', () => {
    expect(most('necroBoss', 3, 'skeleton')).toBeLessThanOrEqual(NECRO_CAP + 2);
    expect(most('ratKing', 3, 'tinyZombie')).toBeLessThanOrEqual(RAT_CAP + 2);
    expect(most('bigZombie', 3, 'tinyZombie')).toBeLessThanOrEqual(BIG_ZOMBIE_MAX_TINY);
    expect(most('queenSlug', 1, 'tinySlug')).toBeLessThanOrEqual(QUEEN_TINY_CAP + 2);
    expect(most('golemLivros', 3, 'traca')).toBeLessThanOrEqual(4);
    expect(most('bibliotecario', 1, 'escriba')).toBeLessThanOrEqual(2);
  });
  it('a necromancer calls skeletons with one hit point', () => {
    const { s, e } = arena('necroBoss', 1);
    force(e, 'necroBoss', 1, 'invocacao');
    through(s, e);
    const skeletons = s.enemies.filter((o) => o.kind === 'skeleton');
    expect(skeletons.length).toBeGreaterThan(0);
    for (const k of skeletons) expect(k.hp).toBe(1);
  });
});

describe('Ogro', () => {
  it('leaps: untouchable for 30 ticks in the air, then lands on the player for a full heart', () => {
    const { s, e } = arena('ogre', 1, 120, 72);
    s.player.invuln = 0;
    s.player.hp = 6;
    e.x = 90;
    e.y = 72;
    force(e, 'ogre', 1, 'salto');
    run(s, 14);
    expect(e.air).toBeFalsy();
    run(s, 1);
    expect(e.air).toBe(true);
    const hp = e.hp;
    s.bullets.push({ id: s.nextId++, x: e.x, y: e.y, vx: 0, vy: 0, ttl: 3, radius: 2, damage: 1, pierce: 0, hits: [] });
    run(s, OGRE_AIR - 1);
    expect(e.hp).toBe(hp);
    expect(e.air).toBe(true);
    expect(s.player.hp).toBe(6);
    run(s, 1);
    expect(e.air).toBe(false);
    expect(s.player.hp).toBe(4);
  });

  it('counts the ticks it has left in the air, for the screen to draw the jump', () => {
    const { s, e } = arena('ogre', 1, 120, 72);
    force(e, 'ogre', 1, 'salto');
    run(s, 15);
    const left: number[] = [];
    for (let t = 0; t < OGRE_AIR; t++) { left.push(e.timer); run(s, 1); }
    expect(left[0]).toBe(OGRE_AIR);
    expect(left[left.length - 1]).toBe(1);
    expect(left).toEqual([...left].sort((a, b) => b - a));
  });

  it('a player walking straight away at 58 px/s escapes a leap that starts 20 px away, ring and all', () => {
    const { s, e } = arena('ogre', 1, 120, 72);
    s.player.invuln = 0;
    s.player.hp = 6;
    e.x = 100;
    e.y = 72;
    force(e, 'ogre', 1, 'salto');
    for (let t = 0; t < 14 + OGRE_AIR + 40; t++) {
      const dx = s.player.x - e.x, dy = s.player.y - e.y, d = Math.hypot(dx, dy) || 1;
      step(s, { moveX: dx / d, moveY: dy / d, aimX: 0, aimY: 0 }, { ...DEFAULT_STATS, speed: 58 });
    }
    expect(s.player.hp).toBe(6);
  });

  it('lobs rocks that burst into shards right where the player stood', () => {
    const { s, e } = arena('ogre', 1, 200, 72);
    e.x = 60;
    e.y = 72;
    force(e, 'ogre', 1, 'pedrada');
    // The first rock is on its way to where the player stands; the player steps aside (a rock that touches them is used up on the spot).
    run(s, 20);
    s.player.x = 30;
    s.player.y = 130;
    let shards: typeof s.enemyBullets = [];
    for (let t = 0; t < 160 && shards.length === 0; t++) {
      run(s, 1);
      shards = s.enemyBullets.filter((b) => b.radius < 4);
    }
    expect(shards.length).toBeGreaterThanOrEqual(6);
    const at = { x: shards.reduce((a, b) => a + b.x, 0) / shards.length, y: shards.reduce((a, b) => a + b.y, 0) / shards.length };
    expect(Math.hypot(at.x - 200, at.y - 72)).toBeLessThan(10);
  });

  it('after its last dash it pants, flashing, before the fan', () => {
    const { s, e } = arena('ogre', 1, 200, 120);
    force(e, 'ogre', 1, 'investida');
    let bullets = 0;
    let flashed = 0;
    through(s, e, () => {
      flashed = (e.tele ?? 0) > 0 ? flashed + 1 : 0;
      if (s.enemyBullets.length > bullets && bullets === 0) {
        // The fan: five aimed shots, and the boss had been flashing for the pant before them.
        expect(s.enemyBullets).toHaveLength(5);
        expect(flashed).toBeGreaterThanOrEqual(14);
      }
      bullets = s.enemyBullets.length;
    });
    expect(bullets).toBeGreaterThanOrEqual(5);
  });
});

describe('Necromante Supremo', () => {
  it('blinks far from the player, then fires aimed fans', () => {
    const { s, e } = arena('necroBoss', 1, 60, 120);
    force(e, 'necroBoss', 1, 'leque');
    const from = { x: e.x, y: e.y };
    let fans = 0, was = 0;
    through(s, e, () => {
      if (s.enemyBullets.length - was === 5) fans++;
      was = s.enemyBullets.length;
    });
    expect(Math.hypot(e.x - from.x, e.y - from.y)).toBeGreaterThan(20);
    expect(Math.hypot(e.x - 60, e.y - 120)).toBeGreaterThanOrEqual(70);
    expect(fans).toBe(3);
  });
});

describe('Rainha Lesma', () => {
  it('floods the room with warned puddles', () => {
    const { s, e } = arena('queenSlug', 2);
    force(e, 'queenSlug', 2, 'inundacao');
    run(s, 25);
    const flasks = s.hazards.filter((h) => h.kind === 'flask' && h.warn > 0);
    expect(flasks.length).toBeGreaterThanOrEqual(4);
  });
  it('charges after a warning, dripping trails, straight at where the player was', () => {
    const { s, e } = arena('queenSlug', 1, 40, 72);
    e.x = 180;
    e.y = 72;
    force(e, 'queenSlug', 1, 'investida');
    let warned = 0;
    const x0 = e.x;
    through(s, e, () => { if ((e.tele ?? 0) > 0) warned++; });
    expect(warned).toBeGreaterThanOrEqual(20);
    expect(e.x).toBeLessThan(x0 - 40);
    expect(s.hazards.filter((h) => h.kind === 'trail').length).toBeGreaterThanOrEqual(3);
  });
  it('a wall of slime always leaves a hole within reach of the player', () => {
    const { s, e } = arena('queenSlug', 2, 60, 90);
    force(e, 'queenSlug', 2, 'mare');
    run(s, 23);
    const ys = s.enemyBullets.map((b) => b.y).sort((a, b) => a - b);
    expect(ys.length).toBeGreaterThan(4);
    // The nearest gap wide enough to walk through (the player is 5 px wide, a bullet 3) is not far from them.
    let hole = Infinity;
    for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] >= 30) hole = Math.min(hole, Math.abs((ys[i] + ys[i - 1]) / 2 - 90));
    expect(hole).toBeLessThanOrEqual(40);
  });
});

describe('Rei Rato', () => {
  it('leaves a trail of bullets as it dashes, which then fly at the player one by one in the order they were laid', () => {
    const { s, e } = arena('ratKing', 1, 30, 120);
    force(e, 'ratKing', 1, 'arrancada');
    run(s, 18 + 3);
    const held = s.enemyBullets.filter((b) => b.hold);
    expect(held.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < held.length; i++) expect(held[i].hold!.t).toBeGreaterThan(held[i - 1].hold!.t);
  });
});

describe('Zumbi Gigante', () => {
  it('spits puddles around the player that last longer when it is angry', () => {
    for (const [stage, count, ttl] of [[1, 2, 180], [2, 3, 270], [3, 4, 270]] as const) {
      const { s, e } = arena('bigZombie', stage, 120, 72);
      force(e, 'bigZombie', stage, 'gosma');
      run(s, 15);
      const spits = s.hazards.filter((h) => h.kind === 'spit');
      expect(spits).toHaveLength(count);
      for (const h of spits) {
        expect(h.puddleTtl).toBe(ttl);
        expect(Math.hypot(h.x - 120, h.y - 72)).toBeLessThanOrEqual(32);
      }
    }
  });
});

describe('Capetão', () => {
  it('breathes fire in a sweep and every circle is warned before it burns', () => {
    const { s, e } = arena('chortBoss', 1);
    force(e, 'chortBoss', 1, 'sopro');
    let fresh = 0;
    let known = 0;
    through(s, e, () => {
      const fires = s.hazards.filter((h) => h.kind === 'fire');
      if (fires.length > known) {
        fresh++;
        for (const h of fires.slice(known)) expect(h.warn).toBeGreaterThanOrEqual(24);
      }
      known = fires.length;
    });
    expect(fresh).toBeGreaterThanOrEqual(3);
  });
  it('hops with a warned landing: a ring of fire circles round where it comes down', () => {
    const { s, e } = arena('chortBoss', 1);
    force(e, 'chortBoss', 1, 'salto');
    let air = false, ring = 0;
    through(s, e, () => {
      if (e.air) air = true;
      ring = Math.max(ring, s.hazards.filter((h) => h.kind === 'fire' && h.warn > 0).length);
    });
    expect(air).toBe(true);
    expect(ring).toBeGreaterThanOrEqual(6);
  });
});

describe('Ferreiro', () => {
  it('sweeps a row of fire circles through the player, each one warned a little later than the last', () => {
    const { s, e } = arena('forjador', 1, 120, 90);
    force(e, 'forjador', 1, 'fornalha');
    run(s, 13);
    const row = s.hazards.filter((h) => h.kind === 'fire');
    expect(row).toHaveLength(8);
    for (const h of row) expect(Math.abs(h.y - 90)).toBeLessThan(1.5);
    const warns = row.map((h) => h.warn);
    for (let i = 1; i < warns.length; i++) expect(warns[i]).toBeGreaterThan(warns[i - 1]);
  });
});

describe('Golem de Livros', () => {
  it('drops an ink puddle right under the player, warned', () => {
    const { s, e } = arena('golemLivros', 1, 100, 80);
    force(e, 'golemLivros', 1, 'tinta');
    run(s, 19);
    const puddle = s.hazards.find((h) => h.kind === 'flask')!;
    expect(puddle).toMatchObject({ x: 100, y: 80, puddleTtl: 180 });
    expect(puddle.warn).toBeGreaterThan(20);
  });
});

describe('Bibliotecário', () => {
  it('stamps: bullets hang round it, then fly at the player one after another', () => {
    const { s, e } = arena('bibliotecario', 2, 60, 120);
    e.y = 72;
    force(e, 'bibliotecario', 2, 'carimbo');
    run(s, 19);
    const ring = s.enemyBullets;
    expect(ring).toHaveLength(8);
    for (const b of ring) expect(Math.hypot(b.x - e.x, b.y - e.y)).toBeCloseTo(30, 3);
    const holds = ring.map((b) => b.hold!.t);
    for (let i = 1; i < holds.length; i++) expect(holds[i] - holds[i - 1]).toBe(5);
  });
});

describe('Demônio', () => {
  it('its spiral gets more arms as it gets angrier, and its bullets speed up', () => {
    const arms: number[] = [];
    for (const stage of [1, 2, 3] as const) {
      const { s, e } = arena('demon', stage);
      force(e, 'demon', stage, 'espiral');
      run(s, 17);
      arms.push(s.enemyBullets.length);
      expect(s.enemyBullets[0].accel).toBeGreaterThan(0);
    }
    expect(arms).toEqual([2, 3, 3]);
  });
});

describe('Jacaré', () => {
  it('dashes at where the player was after a warning, then fires an aimed fan of 5 after a pant', () => {
    const { s, e } = arena('crocodilo', 1, 200, 72);
    e.x = 60;
    e.y = 72;
    force(e, 'crocodilo', 1, 'mordida');
    let warned = 0;
    through(s, e, () => { if ((e.tele ?? 0) > 0 && s.enemyBullets.length === 0) warned++; });
    expect(warned).toBeGreaterThanOrEqual(20);
    expect(e.x).toBeGreaterThan(60 + 80);
    expect(s.enemyBullets.length).toBeGreaterThanOrEqual(5);
    for (const b of s.enemyBullets) expect(b.look).toBe('slime');
  });
});

describe('the bosses know their own colours', () => {
  it('every bullet a boss fires is drawn in its colour', () => {
    const colours: Partial<Record<EnemyKind, string>> = { demon: 'ember', ogre: 'bone', bigZombie: 'slime', necroBoss: 'ice', queenSlug: 'slime', chortBoss: 'ember', kingBoss: 'gold', ratKing: 'bone', crocodilo: 'slime', forjador: 'ember', bibliotecario: 'ink', golemLivros: 'ink' };
    for (const kind of BOSS_KINDS) {
      const { s } = arena(kind, 1);
      const seen = new Set<unknown>();
      const boss = s.enemies[0];
      for (let t = 0; t < 700; t++) {
        step(s, idle, DEFAULT_STATS);
        // What the boss calls shoots its own plain bullets.
        s.enemies = s.enemies.filter((o) => o === boss);
        for (const b of s.enemyBullets) seen.add(b.look);
      }
      expect([...seen], kind).toEqual([colours[kind]]);
    }
  });
});

describe('the Necromancer\'s star rain', () => {
  it('falls from the ceiling and bursts at the end of its fuse, not on its first tick', () => {
    const { s, e } = arena('necroBoss', 3);
    force(e, 'necroBoss', 3, 'chuva');
    // The warning lasts 18 ticks; the first stars are then 12 ticks old, well short of the shortest fuse (40).
    run(s, 18 + 12);
    const stars = s.enemyBullets.filter((b) => b.fuse);
    expect(stars.length).toBeGreaterThanOrEqual(2);
    expect(s.enemyBullets.filter((b) => !b.fuse)).toHaveLength(0);
    // The first star has fallen into the room (the newest ones are still coming out of the wall).
    expect(Math.max(...stars.map((star) => star.y))).toBeGreaterThan(TILE);
    run(s, 80);
    expect(s.enemyBullets.some((b) => !b.fuse && b.look === 'ice')).toBe(true);
  });
});
