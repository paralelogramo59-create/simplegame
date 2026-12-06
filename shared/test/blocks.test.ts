import { describe, it, expect } from 'vitest';
import {
  createFloor, createRoom, enterRoom, flowField, freeSpot, spawnEnemy, step, walkObstacles,
  DEFAULT_STATS, DT, ENEMY, ROOM_COLS, ROOM_ROWS,
  type Block, type BlockKind, type Input, type RoomState,
} from '../src/index';

const idle: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
const right: Input = { ...idle, moveX: 1 };
const aimRight: Input = { ...idle, aimX: 1 };

/** An empty room (player at the centre, tile 7,4) with these blocks. */
function room(blocks: Block[]): RoomState {
  const s = createRoom(1, DEFAULT_STATS);
  s.enemies = [];
  s.blocks = blocks.map((b) => ({ ...b }));
  return s;
}
const at = (col: number, row: number, kind: BlockKind): Block => (kind === 'crate' ? { col, row, kind, hp: 3 } : { col, row, kind });
const run = (s: RoomState, input: Input, ticks: number, stats = DEFAULT_STATS) => {
  for (let i = 0; i < ticks; i++) step(s, input, stats);
};

describe('blocks and the player', () => {
  it('the player cannot walk into a rock, crate or pit, and slides along it', () => {
    for (const kind of ['rock', 'crate', 'pit'] as const) {
      const s = room([at(8, 4, kind)]);
      run(s, { ...idle, moveX: 1, moveY: 0.3 }, 15);
      expect(s.player.x, kind).toBeLessThanOrEqual(128 - 5);
      expect(s.player.y, kind).toBeGreaterThan(72);
    }
  });

  it('the player walks over spikes and debris', () => {
    for (const kind of ['spikes', 'debris'] as const) {
      const s = room([at(8, 4, kind)]);
      run(s, right, 30);
      expect(s.player.x, kind).toBeGreaterThan(140);
    }
  });

  it('spikes hurt 1 through invulnerability', () => {
    const s = room([at(7, 4, 'spikes')]);
    run(s, idle, 31);
    expect(s.player.hp).toBe(DEFAULT_STATS.maxHp - 2);
  });
});

describe('blocks and shots', () => {
  it('player shots stop at rocks and crates and fly over pits', () => {
    for (const kind of ['rock', 'crate', 'pit'] as const) {
      const s = room([at(9, 4, kind)]);
      let farthest = 0;
      for (let i = 0; i < 20; i++) {
        step(s, i === 0 ? aimRight : idle, DEFAULT_STATS);
        for (const b of s.bullets) farthest = Math.max(farthest, b.x);
      }
      if (kind === 'pit') expect(farthest, kind).toBeGreaterThan(160);
      else expect(farthest, kind).toBeLessThan(146);
    }
  });

  it('enemy shots stop at rocks and crates', () => {
    for (const kind of ['rock', 'crate'] as const) {
      const s = room([at(9, 4, kind)]);
      s.player.x = 200;
      s.enemyBullets.push({ id: 900, x: 100, y: 72, vx: 70, vy: 0, ttl: 90, radius: 3, damage: 1, pierce: 0, hits: [] });
      run(s, idle, 60);
      expect(s.enemyBullets, kind).toHaveLength(0);
      expect(s.player.hp, kind).toBe(DEFAULT_STATS.maxHp);
    }
  });

  it('three damage breaks a crate into debris; debris stops nothing', () => {
    const s = room([at(9, 4, 'crate')]);
    run(s, aimRight, 45);
    expect(s.blocks[0]).toEqual({ col: 9, row: 4, kind: 'debris' });
    let farthest = 0;
    for (let i = 0; i < 20; i++) {
      step(s, aimRight, DEFAULT_STATS);
      for (const b of s.bullets) farthest = Math.max(farthest, b.x);
    }
    expect(farthest).toBeGreaterThan(160);
  });

  it('a bouncing shot reflects off a crate and damages it', () => {
    const stats = { ...DEFAULT_STATS, bounce: 1 };
    const s = room([at(9, 4, 'crate')]);
    step(s, aimRight, stats);
    run(s, idle, 12, stats);
    expect(s.blocks[0].hp).toBe(2);
    expect(s.bullets).toHaveLength(1);
    expect(s.bullets[0].vx).toBeLessThan(0);
  });
});

describe('freeSpot', () => {
  it('freeSpot returns the centre when it is free, else the nearest free tile', () => {
    expect(freeSpot([], 120, 72)).toEqual({ x: 120, y: 72 });
    expect(freeSpot([at(7, 4, 'rock')], 120, 72)).toEqual({ x: 120, y: 56 });
    expect(freeSpot([at(7, 4, 'spikes'), at(7, 3, 'rock')], 120, 72)).toEqual({ x: 104, y: 72 });
  });
});

/** A ground enemy's body overlaps a tile that stops walking (same square test as moveBody). */
function insideBlock(s: RoomState, e: { x: number; y: number }, r: number): boolean {
  return walkObstacles(s.blocks).some((o) => e.x + r > o.x + 1e-6 && e.x - r < o.x + o.w - 1e-6 && e.y + r > o.y + 1e-6 && e.y - r < o.y + o.h - 1e-6);
}
const rockColumn = (col: number, rows: number[]) => rows.map((row) => at(col, row, 'rock'));

describe('enemies and blocks', () => {
  it('flowField counts steps around a rock wall and marks blocked tiles Infinity', () => {
    const field = flowField(rockColumn(7, [1, 2, 3, 4, 5, 6]), { x: 168, y: 40 });
    const idx = (col: number, row: number) => row * ROOM_COLS + col;
    expect(field).toHaveLength(ROOM_COLS * ROOM_ROWS);
    expect(field[idx(10, 2)]).toBe(0);
    expect(field[idx(7, 3)]).toBe(Infinity);
    expect(field[idx(0, 0)]).toBe(Infinity);
    expect(field[idx(7, 7)]).toBe(8);
    expect(field[idx(4, 2)]).toBe(16);
  });

  it('a chaser reaches a player behind a wall of rocks with one gap', () => {
    const s = room(rockColumn(7, [1, 2, 3, 4, 5, 6]));
    spawnEnemy(s, 'chaser', 40, 40);
    s.player.x = 200;
    s.player.y = 40;
    for (let t = 0; t < 450 && s.player.hp === DEFAULT_STATS.maxHp; t++) {
      step(s, idle, DEFAULT_STATS);
      expect(insideBlock(s, s.enemies[0], ENEMY.chaser.radius), `tick ${t}`).toBe(false);
    }
    expect(s.player.hp).toBeLessThan(DEFAULT_STATS.maxHp);
  });

  it('a crowd pushed against rocks never ends a tick inside one', () => {
    const s = room([at(8, 4, 'rock'), at(9, 4, 'rock'), at(8, 5, 'rock'), at(9, 5, 'rock')]);
    s.player.hp = 1000;
    for (const [x, y] of [[200, 40], [200, 72], [200, 110], [180, 120], [210, 90], [170, 30]]) spawnEnemy(s, 'chaser', x, y);
    for (let t = 0; t < 200; t++) {
      step(s, idle, DEFAULT_STATS);
      for (const e of s.enemies) expect(insideBlock(s, e, ENEMY.chaser.radius), `tick ${t}`).toBe(false);
    }
  });

  it("a charger's dash stops at a rock", () => {
    const s = room(rockColumn(7, [1, 2, 3, 4, 5, 6, 7]));
    s.player.x = 200;
    const c = spawnEnemy(s, 'charger', 60, 72);
    let dashed = false;
    for (let t = 0; t < 120; t++) {
      step(s, idle, DEFAULT_STATS);
      if (c.phase === 2) dashed = true;
      expect(c.x).toBeLessThanOrEqual(112 - ENEMY.charger.radius + 1e-6);
    }
    expect(dashed).toBe(true);
  });

  it('a bat flies over rocks and pits', () => {
    const ring = [[6, 3], [7, 3], [8, 3], [6, 4], [8, 4], [6, 5], [7, 5], [8, 5]] as const;
    const s = room(ring.map(([col, row], i) => at(col, row, i % 2 ? 'pit' : 'rock')));
    s.player.x = 30;
    const bat = spawnEnemy(s, 'bat', 120, 72);
    run(s, idle, 30);
    expect(Math.hypot(bat.x - 120, bat.y - 72)).toBeGreaterThan(20);
  });

  it("rooms without blocks keep today's straight chase", () => {
    const s = room([]);
    s.player.x = 200;
    s.player.y = 100;
    const e = spawnEnemy(s, 'chaser', 40, 40);
    run(s, idle, 10);
    const d = Math.hypot(160, 60);
    expect(e.x).toBeCloseTo(40 + (160 / d) * ENEMY.chaser.speed * DT * 10, 6);
    expect(e.y).toBeCloseTo(40 + (60 / d) * ENEMY.chaser.speed * DT * 10, 6);
  });

  it('no walker ends inside a block across 30 floors of each phase', () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 90; seed++) {
      const f = createFloor(seed, ((seed % 3) + 1) as 1 | 2 | 3);
      for (const r of f.layout.rooms.filter((x) => x.kind === 'normal')) {
        const spot = freeSpot(f.blocks[r.id], 120, 72);
        f.room.player.x = spot.x;
        f.room.player.y = spot.y;
        enterRoom(f, r.id, null);
        f.room.player.hp = 1000;
        for (let t = 0; t < 300; t++) {
          step(f.room, idle, f.stats);
          for (const e of f.room.enemies) {
            if (e.kind !== 'bat' && !e.air && insideBlock(f.room, e, ENEMY[e.kind].radius)) bad.push(`seed ${seed} phase ${f.layout.phase} room ${r.id} tick ${t} ${e.kind}`);
          }
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  }, 40000);
});

describe('review fixes', () => {
  it('two walkers side by side both get through a one-tile gap', () => {
    const wall = [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13].map((col) => at(col, 4, 'rock'));
    const s = room(wall);
    s.player.x = 120;
    s.player.y = 112;
    s.player.hp = 1000;
    const a = spawnEnemy(s, 'chaser', 114, 40);
    const b = spawnEnemy(s, 'chaser', 126, 40);
    run(s, idle, 300);
    expect(a.y, 'left chaser').toBeGreaterThan(80);
    expect(b.y, 'right chaser').toBeGreaterThan(80);
  });
});
