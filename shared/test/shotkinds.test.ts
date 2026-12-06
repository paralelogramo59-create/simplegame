import { describe, it, expect } from 'vitest';
import {
  createRoom, spawnEnemy, step, DEFAULT_STATS, ENEMY, hurt, cooldownOf,
  type Block, type Input, type RoomState, type ShotKind, type Stats,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const aimRight: Input = { ...idle, aimX: 1 };
const statsFor = (shot: ShotKind, extra: Partial<Stats> = {}): Stats => ({ ...DEFAULT_STATS, shot, ...extra });

/** An empty room (player at the centre, tile 7,4) with these blocks. */
function room(blocks: Block[] = []): RoomState {
  const s = createRoom(1, DEFAULT_STATS);
  s.enemies = [];
  s.blocks = blocks.map((b) => ({ ...b }));
  return s;
}
/** A shooter that never shoots: a target that stays where it is put. */
function dummy(s: RoomState, x: number, y: number) {
  const e = spawnEnemy(s, 'shooter', x, y);
  e.timer = 1e9;
  return e;
}
/** Fires once (first tick aims), then waits `ticks`. */
function shootOnce(s: RoomState, stats: Stats, ticks: number, onTick?: () => void) {
  step(s, aimRight, stats);
  for (let i = 0; i < ticks; i++) {
    step(s, idle, stats);
    onTick?.();
  }
}

describe('firecracker', () => {
  it('a firecracker explodes on an enemy and hurts all enemies in reach once', () => {
    const s = room();
    const a = dummy(s, 150, 72), b = dummy(s, 150, 86), far = dummy(s, 200, 30);
    const stats = statsFor('bomba');
    let blasts = 0;
    shootOnce(s, stats, 20, () => { blasts = Math.max(blasts, s.beams.filter((x) => x.kind === 'blast').length); });
    expect(a.hp).toBe(ENEMY.shooter.hp - 1);
    expect(b.hp).toBe(ENEMY.shooter.hp - 1);
    expect(far.hp).toBe(ENEMY.shooter.hp);
    expect(blasts).toBe(1);
  });

  it('a firecracker explodes at a rock and breaks rocks and crates in reach, never traps or chests', () => {
    const s = room([
      { col: 9, row: 4, kind: 'rock' }, { col: 9, row: 3, kind: 'crate', hp: 3 },
      { col: 9, row: 5, kind: 'turret', dir: 'left' }, { col: 8, row: 5, kind: 'chest' },
    ]);
    s.trapsOff = true;
    shootOnce(s, statsFor('bomba'), 15);
    expect(s.blocks.map((b) => b.kind)).toEqual(['debris', 'debris', 'turret', 'chest']);
  });

  it('a firecracker never hurts the player', () => {
    const s = room([{ col: 8, row: 4, kind: 'rock' }]);
    shootOnce(s, statsFor('bomba'), 10);
    expect(s.player.hp).toBe(DEFAULT_STATS.maxHp);
    expect(s.blocks[0].kind).toBe('debris');
  });
});

describe('slipper', () => {
  it('a slipper flies out, comes back and is caught', () => {
    const s = room();
    let farthest = 0, cameBack = false;
    shootOnce(s, statsFor('bumerangue'), 120, () => {
      for (const b of s.bullets) {
        farthest = Math.max(farthest, b.x);
        if (b.vx < 0) cameBack = true;
      }
    });
    expect(farthest).toBeGreaterThan(Math.min(120 + DEFAULT_STATS.range - 10, 200));
    expect(cameBack).toBe(true);
    expect(s.bullets).toEqual([]);
  });

  it('a slipper hits the same enemy going and coming back', () => {
    const s = room();
    const e = dummy(s, 165, 72);
    shootOnce(s, statsFor('bumerangue'), 120);
    expect(e.hp).toBe(ENEMY.shooter.hp - 2);
  });

  it('a slipper that hits a rock on the way out still comes back', () => {
    const s = room([{ col: 9, row: 4, kind: 'rock' }]);
    let farthest = 0, cameBack = false;
    shootOnce(s, statsFor('bumerangue'), 120, () => {
      for (const b of s.bullets) {
        farthest = Math.max(farthest, b.x);
        if (b.vx < 0) cameBack = true;
      }
    });
    expect(farthest).toBeLessThan(146);
    expect(cameBack).toBe(true);
    expect(s.bullets).toEqual([]);
  });

  it('bounce and homing do not apply to slippers', () => {
    const s = room();
    step(s, aimRight, statsFor('bumerangue', { bounce: 1, homing: 1 }));
    expect(s.bullets[0].kind).toBe('bumerangue');
    expect(s.bullets[0].bounces).toBeUndefined();
    expect(s.bullets[0].homing).toBeUndefined();
  });
});

describe('ghost shot', () => {
  it('a ghost shot flies through rocks and crates and leaves crates whole', () => {
    const s = room([{ col: 9, row: 4, kind: 'rock' }, { col: 10, row: 4, kind: 'crate', hp: 3 }]);
    let farthest = 0;
    shootOnce(s, statsFor('lencol'), 18, () => { for (const b of s.bullets) farthest = Math.max(farthest, b.x); });
    expect(farthest).toBeGreaterThan(180);
    expect(s.blocks[1]).toEqual({ col: 10, row: 4, kind: 'crate', hp: 3 });
  });
});

describe('review leftovers', () => {
  it('a charge left from the gas beam is dropped when the shot item changes', () => {
    const s = createRoom(1, DEFAULT_STATS);
    s.enemies = [];
    s.player.charge = 20;
    step(s, { moveX: 0, moveY: 0, aimX: 1, aimY: 0 }, { ...DEFAULT_STATS, shot: 'laser' });
    expect(s.player.charge).toBe(0);
  });
});

describe('new items: shards, rage, tea, rare', () => {
  const stats = (extra: Partial<Stats>): Stats => ({ ...DEFAULT_STATS, ...extra });
  const aimRight: Input = { moveX: 0, moveY: 0, aimX: 1, aimY: 0 };
  const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };

  it('a landed shot splits into two weaker shards that do not split again', () => {
    const s = createRoom(1, DEFAULT_STATS);
    s.enemies = [];
    const e = spawnEnemy(s, 'shooter', 160, 72);
    e.hp = 100;
    const st = stats({ split: 1 });
    step(s, aimRight, st);
    let most = 0;
    for (let i = 0; i < 12; i++) {
      step(s, idle, st);
      most = Math.max(most, s.bullets.filter((b) => b.shard).length);
    }
    expect(most, 'two shards flew').toBe(2);
    expect(e.hp).toBeLessThan(100);
  });

  it('without the item nothing splits', () => {
    const s = createRoom(1, DEFAULT_STATS);
    s.enemies = [];
    spawnEnemy(s, 'shooter', 160, 72).hp = 100;
    step(s, aimRight, DEFAULT_STATS);
    for (let i = 0; i < 12; i++) step(s, idle, DEFAULT_STATS);
    expect(s.bullets.some((b) => b.shard)).toBe(false);
  });

  it('after being hurt, Casca de Cebola fires faster for a while and then stops', () => {
    const s = createRoom(1, DEFAULT_STATS);
    s.enemies = [];
    const st = stats({ rage: 1 });
    s.player.hp = 6;
    s.player.rage = 0;
    step(s, aimRight, st);
    const calm = s.player.fireCooldown;
    const hurtTo = (hp: number) => { s.player.hp = hp; };
    hurtTo(6);
    // the hit itself is applied by hurt(); mimic it through the sim API
    s.player.invuln = 0;
    hurt(s.player, 1, st);
    expect(cooldownOf(s.player, st)).toBe(st.fireDelay - 3);
    expect(calm).toBe(st.fireDelay);
    for (let i = 0; i < 160; i++) step(s, idle, st);
    expect(cooldownOf(s.player, st)).toBe(st.fireDelay);
  });
});

describe('Chá de Boldo and duel shards and rage', () => {
  it('Chá de Boldo heals half a heart when a room is cleared, up to max health', async () => {
    const { createFloor, stepFloor, enterRoom } = await import('../src/index');
    let healed = 0;
    for (let seed = 1; seed <= 20 && healed < 2; seed++) {
      const hpAfter = (tea: number) => {
        const g = createFloor(seed);
        enterRoom(g, id as number, null);
        g.stats = { ...g.stats, tea };
        g.room.player.hp = 2;
        g.room.enemies = [];
        stepFloor(g, idle);
        return g.room.player.hp;
      };
      const f = createFloor(seed);
      const start = f.layout.rooms[f.layout.startId];
      const id = Object.values(start.doors).find((d) => f.layout.rooms[d!].kind === 'normal');
      if (id === undefined) continue;
      expect(hpAfter(1)).toBe(hpAfter(0) + 1);
      healed++;
    }
    expect(healed).toBe(2);
  });
  it('rage speeds up a duel player after a hit', async () => {
    const { createDuel, stepDuel } = await import('../src/index');
    const sim = createDuel([{ id: 'a', stats: { ...DEFAULT_STATS, rage: 1 } }, { id: 'b', stats: DEFAULT_STATS }], []);
    const a = sim.players[0];
    a.invuln = 0;
    hurt(a, 1, a.stats);
    expect(a.rage).toBeGreaterThan(0);
    stepDuel(sim, { a: aimRight, b: idle });
    expect(a.fireCooldown).toBe(DEFAULT_STATS.fireDelay - 3);
  });
  it('a duel hit with Estilhaço launches two shards owned by the shooter', async () => {
    const { createDuel, stepDuel } = await import('../src/index');
    const sim = createDuel([{ id: 'a', stats: { ...DEFAULT_STATS, split: 1 } }, { id: 'b', stats: DEFAULT_STATS }], []);
    sim.players[0].x = 100; sim.players[1].x = 130; sim.players.forEach((p) => { p.y = 72; });
    stepDuel(sim, { a: aimRight, b: idle });
    let shards: { owner?: string }[] = [];
    for (let i = 0; i < 12 && shards.length === 0; i++) {
      stepDuel(sim, { a: idle, b: idle });
      shards = sim.bullets.filter((x) => x.shard);
    }
    expect(shards).toHaveLength(2);
    expect(shards.every((x) => x.owner === 'a')).toBe(true);
  });
});

describe('shards against a second enemy', () => {
  it('hit it for half damage and never split again', () => {
    const s = createRoom(1, DEFAULT_STATS);
    s.enemies = [];
    const first = spawnEnemy(s, 'shooter', 140, 72), second = spawnEnemy(s, 'shooter', 153, 57);
    first.hp = 100; second.hp = 100;
    const st: Stats = { ...DEFAULT_STATS, split: 1 };
    step(s, aimRight, st);
    let most = 0;
    for (let i = 0; i < 20; i++) { step(s, idle, st); most = Math.max(most, s.bullets.filter((b) => b.shard).length); }
    expect(most).toBe(2);
    expect(second.hp).toBe(99.5);
  });
});
