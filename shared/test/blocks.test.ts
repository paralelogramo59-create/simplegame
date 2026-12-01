import { describe, it, expect } from 'vitest';
import {
  createRoom, freeSpot, step, DEFAULT_STATS,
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
